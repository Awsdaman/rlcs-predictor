// GET /api/sync-results — saves start times and finished scores.
//
// Called every 5 minutes by Supabase (supabase/schedule-score-sync.sql) and by
// the "Fetch scores now" button in Admin → Results.
//   ?now=1  check even when every match already has a result (the button)
//   ?dry=1  report what would be saved without saving it
//
// Start times come from Liquipedia and go into app_settings (see MATCH_TIMES_KEY).
// A match that hasn't started follows every change, so a delay reopens picks; once
// it has started, its start can only be in the past, so picks stay locked.
//
// A score is saved only when Liquipedia and blast.tv both say the match is
// finished, both give the same teams and score, and the score adds up. A stored
// result is never overwritten.
import { DEFAULT_KICKOFF, MATCH_TIMES_KEY, parseMatchTimes, applyMatchTimes, resolveBracket, isTBDTeam, maxWins } from "../src/tournament.js";
import { fetchLiquipedia, fetchBlast } from "./_sources.js";

const EVENT_FROM = Date.parse("2026-12-09T00:00:00Z"), EVENT_TO = Date.parse("2026-12-15T00:00:00Z");   // dates outside are typos
const SOURCE_CACHE_MS = 45_000;   // repeated presses don't hammer either site

// Trimmed: the values stored in Vercel carry trailing whitespace.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY?.trim();

async function db(path, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Supabase returned HTTP ${res.status}`);
  return res.json();
}

let cached = null;
async function getSources() {
  if (cached && Date.now() - cached.at < SOURCE_CACHE_MS) return cached.data;
  const errors = [];
  const [liquipedia, blast] = await Promise.all([
    fetchLiquipedia().catch(e => { errors.push(`Couldn't read Liquipedia (${e.message})`); return {}; }),
    fetchBlast().catch(e => { errors.push(`Couldn't read blast.tv (${e.message})`); return {}; }),
  ]);
  const data = { liquipedia, blast, errors };
  if (!errors.length) cached = { at: Date.now(), data };
  return data;
}

// One source's view of a match, in the app's team order: { score1, score2 } or { problem }.
export function readScore(match, entry, source) {
  if (!entry) return { problem: `${source} doesn't list this match` };
  if (!entry.finished) return { pending: true, problem: `${source} hasn't marked it finished` };
  const [a, b] = entry.sides;
  const flipped = a.team === match.team2 && b.team === match.team1;
  if (!flipped && !(a.team === match.team1 && b.team === match.team2)) return { problem: `${source} shows different teams` };
  const need = maxWins(match);
  if (a.score === null || b.score === null || Math.max(a.score, b.score) !== need || Math.min(a.score, b.score) >= need) {
    return { problem: `${source}'s score isn't a valid Bo${match.bo} result` };
  }
  const won = (i) => entry.maps.filter(m => m[i] > m[1 - i]).length;
  if (won(0) > a.score || won(1) > b.score) return { problem: `${source}'s game scores contradict its series score` };
  // blast.tv sometimes leaves a finished game at 0–0, so a game without a winner
  // counts as missing: it doesn't contradict the series score, but can't prove it.
  const complete = won(0) === a.score && won(1) === b.score;
  return flipped ? { score1: b.score, score2: a.score, complete } : { score1: a.score, score2: b.score, complete };
}

export function checkMatch(match, { liquipedia, blast }) {
  const l = readScore(match, liquipedia[match.id], "Liquipedia");
  const b = readScore(match, blast[match.id], "blast.tv");
  if (l.pending && b.pending) return { pending: true };
  if (l.problem || b.problem) return { problem: [l.problem, b.problem].filter(Boolean).join("; ") };
  if (l.score1 !== b.score1 || l.score2 !== b.score2) {
    return { problem: `Liquipedia says ${l.score1}–${l.score2}, blast.tv says ${b.score1}–${b.score2}` };
  }
  if (!l.complete && !b.complete) return { problem: "neither site has every game's score yet" };
  return { score1: l.score1, score2: l.score2 };
}

// The stored time entry a match should have, or null to leave it as it is.
// `match` carries the time in force now; `stored` is its current entry, if any.
export function nextTime(match, stored, l, b, now) {
  const current = Date.parse(match.startTime);
  const listed  = l?.date && Date.parse(l.date.start) >= EVENT_FROM && Date.parse(l.date.start) < EVENT_TO ? l.date : null;
  const started = Boolean(stored?.started || b?.startedAt || b?.finished || l?.finished || l?.maps.length);
  let start = match.startTime, tbd = Boolean(match.timeTbd);

  if (started) {
    tbd = false;
    if (listed?.timed && Date.parse(listed.start) <= now) start = listed.start;
    else if (match.timeTbd || current > now) start = new Date(Math.min(now, Date.parse(b?.startedAt) || now)).toISOString();
  } else if (listed?.timed) {
    start = listed.start; tbd = false;
  } else if (listed && tbd) {
    start = listed.start;
  }
  const same = Date.parse(start) === current && tbd === Boolean(match.timeTbd) && started === Boolean(stored?.started);
  return same ? null : { start, tbd, started };
}

export async function syncResults({ now = false, dry = false } = {}) {
  const [rows, overrideRows, timeRows] = await Promise.all([
    db("results?select=*"), db("bracket_teams?select=*"), db(`app_settings?select=value&key=eq.${MATCH_TIMES_KEY}`),
  ]);
  const results   = Object.fromEntries(rows.map(r => [r.match_id, r]));
  const overrides = Object.fromEntries(overrideRows.map(r => [r.match_id, r]));

  if (!now && DEFAULT_KICKOFF.every(m => results[m.id])) return { checked: false, times: [], saved: [], held: [], differs: [] };

  const sources = await getSources();

  // Times first: they don't depend on both sites being readable.
  const matchTimes = parseMatchTimes(timeRows[0]?.value);
  const times = [];
  for (const m of applyMatchTimes(DEFAULT_KICKOFF, matchTimes)) {
    if (results[m.id]) continue;
    const entry = nextTime(m, matchTimes[m.id], sources.liquipedia[m.id], sources.blast[m.id], Date.now());
    if (!entry) continue;
    const moved = entry.tbd !== Boolean(m.timeTbd) || Date.parse(entry.start) !== Date.parse(m.startTime);
    matchTimes[m.id] = entry;
    times.push({ match_id: m.id, label: m.label, moved, ...entry });
  }
  if (times.length && !dry) {
    await db("app_settings?on_conflict=key", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ key: MATCH_TIMES_KEY, value: JSON.stringify(matchTimes) }),
    });
  }
  if (sources.errors.length) throw new Error(sources.errors.join("; "));

  const found = [], held = [], differs = [];
  const stored = new Set(Object.keys(results));

  // A saved score fills the next match's teams, so repeat until nothing new turns up.
  for (let more = true; more;) {
    more = false;
    for (const m of resolveBracket(DEFAULT_KICKOFF, results, overrides)) {
      if (results[m.id] || isTBDTeam(m.team1) || isTBDTeam(m.team2)) continue;
      const { score1, score2 } = checkMatch(m, sources);
      if (score1 === undefined) continue;
      const row = { match_id: m.id, winner: score1 > score2 ? m.team1 : m.team2, score1, score2, set_at: new Date().toISOString() };
      results[m.id] = row;
      found.push(row);
      more = true;
    }
  }

  for (const m of resolveBracket(DEFAULT_KICKOFF, results, overrides)) {
    if (isTBDTeam(m.team1) || isTBDTeam(m.team2)) continue;
    const check = checkMatch(m, sources);
    const r = results[m.id];
    if (!r && check.problem) held.push({ match_id: m.id, label: m.label, reason: check.problem });
    if (stored.has(m.id) && check.score1 !== undefined && (check.score1 !== r.score1 || check.score2 !== r.score2)) {
      differs.push({ match_id: m.id, label: m.label, reason: `you have ${r.score1}–${r.score2}, both sites say ${check.score1}–${check.score2}` });
    }
  }

  // ignore-duplicates: if an admin saved the same match meanwhile, theirs stays.
  const saved = dry || !found.length ? found : await db("results?on_conflict=match_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(found),
  });
  return { checked: true, dry, times, saved, held, differs };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET" });
  try {
    res.status(200).json(await syncResults({ now: req.query.now === "1", dry: req.query.dry === "1" }));
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
}

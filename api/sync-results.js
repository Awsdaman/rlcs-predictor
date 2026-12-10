// GET /api/sync-results — saves finished scores into `results`.
//
// Called every 5 minutes by Supabase (supabase/schedule-score-sync.sql) and by
// the "Fetch scores now" button in Admin → Results.
//   ?now=1  skip the "35 minutes after the start" wait (the button)
//   ?dry=1  report what would be saved without saving it
//
// A score is saved only when Liquipedia and blast.tv both say the match is
// finished, both give the same teams and score, and the score adds up. A stored
// result is never overwritten.
import { DEFAULT_KICKOFF, resolveBracket, isTBDTeam, maxWins } from "../src/tournament.js";
import { fetchLiquipedia, fetchBlast } from "./_sources.js";

const CHECK_AFTER_MIN = 35;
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
  const [liquipedia, blast] = await Promise.all([
    fetchLiquipedia().catch(e => { throw new Error(`Couldn't read Liquipedia (${e.message})`); }),
    fetchBlast().catch(e => { throw new Error(`Couldn't read blast.tv (${e.message})`); }),
  ]);
  cached = { at: Date.now(), data: { liquipedia, blast } };
  return cached.data;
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
  if (won(0) !== a.score || won(1) !== b.score) return { problem: `${source}'s game scores don't add up to its series score` };
  return flipped ? { score1: b.score, score2: a.score } : { score1: a.score, score2: b.score };
}

export function checkMatch(match, { liquipedia, blast }) {
  const l = readScore(match, liquipedia[match.id], "Liquipedia");
  const b = readScore(match, blast[match.id], "blast.tv");
  if (l.pending && b.pending) return { pending: true };
  if (l.problem || b.problem) return { problem: [l.problem, b.problem].filter(Boolean).join("; ") };
  if (l.score1 !== b.score1 || l.score2 !== b.score2) {
    return { problem: `Liquipedia says ${l.score1}–${l.score2}, blast.tv says ${b.score1}–${b.score2}` };
  }
  return { score1: l.score1, score2: l.score2 };
}

export async function syncResults({ now = false, dry = false } = {}) {
  const [rows, overrideRows] = await Promise.all([db("results?select=*"), db("bracket_teams?select=*")]);
  const results   = Object.fromEntries(rows.map(r => [r.match_id, r]));
  const overrides = Object.fromEntries(overrideRows.map(r => [r.match_id, r]));

  // Matches with no published time carry a noon UTC anchor on their day, so they
  // are checked from 12:35 UTC that day.
  const isDue = (m) => !results[m.id] && Date.now() >= new Date(m.startTime).getTime() + CHECK_AFTER_MIN * 60_000;
  if (!now && !DEFAULT_KICKOFF.some(isDue)) return { checked: false, saved: [], held: [], differs: [] };

  const sources = await getSources();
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
  return { checked: true, dry, saved, held, differs };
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

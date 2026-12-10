// Reads match scores from Liquipedia and blast.tv. Both return
// { [matchId]: { finished, sides:[{ team, score }, { team, score }], maps:[[a, b], …] } }
// plus, from Liquipedia, `date` { start, timed } and, from blast.tv, `startedAt`.
// with team names translated to this app's names (null when unrecognised).

// Liquipedia's public API; plain page requests from scripts are refused. Its terms
// ask for an identifiable User-Agent, gzip and at most one request every 2 seconds.
const LIQUIPEDIA_URL = "https://liquipedia.net/rocketleague/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=Rocket_League_Championship_Series/Club_Championship/2027/Kick-Off";
const BLAST_URL = "https://blast.tv/rl/tournaments/rlcs-club-championship-kick-off-2027";

const range = (n, fn) => Object.fromEntries(Array.from({ length: n }, (_, i) => fn(i + 1)));

// Liquipedia's bracket template keys.
const LIQUIPEDIA_IDS = {
  ...range(8, i => [`R1M${i}`, `ko_ubr1m${i}`]),
  ...range(8, i => [`R2M${i}`, `ko_ubr2m${i}`]),
  ...range(8, i => [`R2M${i + 8}`, `ko_lbr1m${i}`]),
  ...range(4, i => [`R3M${i}`, `ko_lbr2m${i}`]),
  ...range(4, i => [`R4M${i}`, `ko_ubqf${i}`]),
  ...range(4, i => [`R4M${i + 4}`, `ko_lbr3m${i}`]),
  ...range(2, i => [`R5M${i}`, `ko_lbr4m${i}`]),
  ...range(2, i => [`R6M${i}`, `ko_ubsf${i}`]),
  ...range(2, i => [`R6M${i + 2}`, `ko_lbqf${i}`]),
  R7M1: "ko_lbsf", R8M1: "ko_ubf", R8M2: "ko_lbf", R9M1: "ko_gf",
};

// blast.tv's series names.
const BLAST_IDS = {
  ...range(8, i => [`UB Round 1 - M${i}`, `ko_ubr1m${i}`]),
  ...range(8, i => [`UB Round 2 - M${i}`, `ko_ubr2m${i}`]),
  ...range(4, i => [`UB Quarter Finals ${i}`, `ko_ubqf${i}`]),
  ...range(2, i => [`UB Semi Final ${i}`, `ko_ubsf${i}`]),
  ...range(8, i => [`LB Round 1 - M${i}`, `ko_lbr1m${i}`]),
  ...range(4, i => [`LB Round 2 - M${i}`, `ko_lbr2m${i}`]),
  ...range(4, i => [`LB Round 3 - M${i}`, `ko_lbr3m${i}`]),
  ...range(2, i => [`LB Round 4 - M${i}`, `ko_lbr4m${i}`]),
  ...range(2, i => [`LB Quarter Finals ${i}`, `ko_lbqf${i}`]),
  "UB Final": "ko_ubf", "LB Semi Finals": "ko_lbsf", "LB Final": "ko_lbf", "Grand Final": "ko_gf",
};

const TEAM_NAMES = [
  "Team Falcons", "FUT Esports", "Gentle Mates", "Gen.G Mobil1 Racing", "Vitality", "Shopify Rebellion",
  "All Gamers Global", "Ninjas in Pyjamas", "Spacestation Gaming", "FURIA Esports", "Twisted Minds",
  "Manchester City", "FaZe Clan", "PWR", "NRG Esports", "Wolves Esports", "Pioneers", "PCS Stride",
  "Team Heretics", "Team Vision", "Karmine Corp", "M80", "Wildcard", "Geekay Esports",
];
const simplify = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const TEAM_LOOKUP = {
  ...Object.fromEntries(TEAM_NAMES.map(t => [simplify(t), t])),
  nrg: "NRG Esports", furia: "FURIA Esports", mancityesports: "Manchester City",
  teamvitality: "Vitality", spacestation: "Spacestation Gaming", fazeesports: "FaZe Clan",
};
const toTeam = (name) => TEAM_LOOKUP[simplify(name)] || null;

// "3" → 3; anything else ("", "W", "FF") → null, so forfeits are never guessed.
const toScore = (v) => /^\d+$/.test(String(v ?? "").trim()) ? Number(v) : null;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const UTC_OFFSET = { GMT: 0, UTC: 0, WET: 0, CET: 1 };   // hours; December only, so no summer time

// "December 10, 2026 - 21:40 {{Abbr/GMT}}" → { start, timed:true }
// "December 12, 2026"                      → { start: noon UTC that day, timed:false }
// 00:00 is how editors write "time unknown", so it counts as a date only.
export function parseDate(text) {
  const m = String(text || "").match(/^\s*([A-Z][a-z]+) (\d{1,2}), (\d{4})(?:\s*-\s*(\d{1,2}):(\d{2})\s*\{\{Abbr\/(\w+)\}\})?/);
  const month = m ? MONTHS.indexOf(m[1]) : -1;
  if (month < 0) return null;
  const [day, year] = [Number(m[2]), Number(m[3])];
  const timed = m[4] !== undefined && m[6] in UTC_OFFSET && !(Number(m[4]) === 0 && m[5] === "00");
  const ms = timed ? Date.UTC(year, month, day, Number(m[4]) - UTC_OFFSET[m[6]], Number(m[5])) : Date.UTC(year, month, day, 12);
  return { start: new Date(ms).toISOString().replace(".000Z", "Z"), timed };
}

async function getText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "rlcs-predictor-score-sync/1.0", "Accept-Encoding": "gzip" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function parseLiquipedia(wikitext) {
  const text = wikitext.replace(/<!--[\s\S]*?-->/g, "");
  const heads = [...text.matchAll(/^\|(R\d+M\d+)=\{\{Match\b/gm)];
  const out = {};
  heads.forEach((head, i) => {
    const id = LIQUIPEDIA_IDS[head[1]];
    if (!id) return;
    const block = text.slice(head.index, heads[i + 1]?.index ?? text.length);
    const side = (n) => {
      const m = block.match(new RegExp(`\\|opponent${n}=\\{\\{TeamOpponent\\|([^|}]*)([^}]*)\\}\\}`));
      return { team: toTeam(m?.[1]), score: toScore(m?.[2].match(/\|score=([^|}]*)/)?.[1]) };
    };
    const maps = [...block.matchAll(/\|map\d+=\{\{Map\|([^\n]*)/g)]
      .map(([, m]) => [toScore(m.match(/\|score1=([^|}]*)/)?.[1]), toScore(m.match(/\|score2=([^|}]*)/)?.[1])])
      .filter(([a, b]) => a !== null && b !== null);
    out[id] = { finished: /\|finished=true\b/.test(block), sides: [side(1), side(2)], maps, date: parseDate(block.match(/\|date=(.*)/)?.[1]) };
  });
  if (!Object.keys(out).length) throw new Error("no matches found on the page");
  return out;
}

// blast.tv embeds its data as react-router stream chunks: one flat array where
// objects look like {"_12":34}, meaning value[12] is the key and value[34] the
// value. Later lines (P586:[…]) extend the same array.
export function parseBlast(html) {
  const stream = [...html.matchAll(/streamController\.enqueue\(("(?:[^"\\]|\\.)*")\)/g)].map(m => JSON.parse(m[1])).join("");
  const flat = [];
  for (const line of stream.split("\n")) {
    const json = line.replace(/^P\d+:/, "");
    if (json.startsWith("[")) flat.push(...JSON.parse(json));
  }
  const at = (i) => (i < 0 ? null : flat[i]);
  const field = (obj, name) => {
    if (!obj || typeof obj !== "object") return undefined;
    const key = Object.keys(obj).find(k => at(Number(k.slice(1))) === name);
    return key === undefined ? undefined : at(obj[key]);
  };
  const completedKey = `_${flat.indexOf("isCompleted")}`;
  const out = {};
  for (const item of flat) {
    if (!item || typeof item !== "object" || Array.isArray(item) || !(completedKey in item)) continue;
    const id = BLAST_IDS[field(item, "name")];
    if (!id) continue;
    const side = (s) => ({ team: toTeam(field(field(item, `team${s}`), "name")), score: toScore(field(item, `team${s}Score`)) });
    const games = (field(item, "maps") || []).map(at);
    const maps = games
      .filter(m => field(m, "matchEndedTime"))
      .map(m => [toScore(field(m, "teamAScore")), toScore(field(m, "teamBScore"))]);
    out[id] = { finished: field(item, "isCompleted") === true, sides: [side("A"), side("B")], maps, startedAt: field(games[0], "actualStartTime") || null };
  }
  if (!Object.keys(out).length) throw new Error("no matches found on the page");
  return out;
}

export const fetchLiquipedia = async () => {
  const page = JSON.parse(await getText(LIQUIPEDIA_URL)).query?.pages?.[0];
  return parseLiquipedia(page?.revisions?.[0]?.slots?.main?.content || "");
};
export const fetchBlast      = async () => parseBlast(await getText(BLAST_URL));

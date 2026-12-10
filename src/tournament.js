// Tournament data and bracket logic, shared by the app (App.jsx) and the
// score-fetching function (api/sync-results.js). No React or browser APIs here.

export const isTBDTeam = (n)   => !n || n === "TBD";
export const maxWins   = (m)   => ((m.bo || 5) === 7 ? 4 : 3);   // Bo5 → first to 3, Bo7 → first to 4

// ─── KICK-OFF BRACKET — 24 teams, one double-elimination bracket ─────────────
// Copper Box Arena, London · Dec 9–13, 2026 · $300,000.
// Pairings and wiring come from blast.tv's bracket data. Days, start times and
// series lengths follow Liquipedia: UB R1, UB R2, UB QF, LB R1 and LB R2 are
// Bo5; everything else is Bo7.
//
// Dec 9 and Dec 10 have published start times. Every later match carries
// `timeTbd:true`: its startTime is just a date anchor (12:00 UTC on the day
// Liquipedia lists) so it lands on the right event day, it shows "Time TBD", and
// it stays open for predictions until a real time replaces the anchor. Within
// a day, matches without times keep this array's bracket order.
const TBD_DAY = (d) => `2026-12-${d}T12:00:00Z`;
export const DEFAULT_KICKOFF = [
  // Upper Bracket Round 1 — Wed Dec 9 (seeds 9–24)
  { id:"ko_ubr1m1", round:"UBR1", label:"UB ROUND 1 M1", team1:"Wolves Esports",      team2:"Pioneers",       startTime:"2026-12-09T15:00:00Z", bo:5 },
  { id:"ko_ubr1m2", round:"UBR1", label:"UB ROUND 1 M2", team1:"Spacestation Gaming", team2:"Geekay Esports", startTime:"2026-12-09T17:55:00Z", bo:5 },
  { id:"ko_ubr1m3", round:"UBR1", label:"UB ROUND 1 M3", team1:"FaZe Clan",           team2:"Team Vision",    startTime:"2026-12-09T15:00:00Z", bo:5 },
  { id:"ko_ubr1m4", round:"UBR1", label:"UB ROUND 1 M4", team1:"Manchester City",     team2:"Karmine Corp",   startTime:"2026-12-09T17:20:00Z", bo:5 },
  { id:"ko_ubr1m5", round:"UBR1", label:"UB ROUND 1 M5", team1:"NRG Esports",         team2:"PCS Stride",     startTime:"2026-12-09T17:00:00Z", bo:5 },
  { id:"ko_ubr1m6", round:"UBR1", label:"UB ROUND 1 M6", team1:"FURIA Esports",       team2:"Wildcard",       startTime:"2026-12-09T16:10:00Z", bo:5 },
  { id:"ko_ubr1m7", round:"UBR1", label:"UB ROUND 1 M7", team1:"PWR",                 team2:"Team Heretics",  startTime:"2026-12-09T16:00:00Z", bo:5 },
  { id:"ko_ubr1m8", round:"UBR1", label:"UB ROUND 1 M8", team1:"Twisted Minds",       team2:"M80",            startTime:"2026-12-09T18:15:00Z", bo:5 },
  // Upper Bracket Round 2 — Wed Dec 9 (top 8 seeds vs UB R1 winners)
  { id:"ko_ubr2m1", round:"UBR2", label:"UB ROUND 2 M1", team1:"Team Falcons",        team2:"TBD", startTime:"2026-12-09T19:20:00Z", bo:5 },
  { id:"ko_ubr2m2", round:"UBR2", label:"UB ROUND 2 M2", team1:"Ninjas in Pyjamas",   team2:"TBD", startTime:"2026-12-09T21:55:00Z", bo:5 },
  { id:"ko_ubr2m3", round:"UBR2", label:"UB ROUND 2 M3", team1:"Gen.G Mobil1 Racing", team2:"TBD", startTime:"2026-12-09T20:00:00Z", bo:5 },
  { id:"ko_ubr2m4", round:"UBR2", label:"UB ROUND 2 M4", team1:"Vitality",            team2:"TBD", startTime:"2026-12-09T20:55:00Z", bo:5 },
  { id:"ko_ubr2m5", round:"UBR2", label:"UB ROUND 2 M5", team1:"FUT Esports",         team2:"TBD", startTime:"2026-12-09T20:55:00Z", bo:5 },
  { id:"ko_ubr2m6", round:"UBR2", label:"UB ROUND 2 M6", team1:"All Gamers Global",   team2:"TBD", startTime:"2026-12-09T19:10:00Z", bo:5 },
  { id:"ko_ubr2m7", round:"UBR2", label:"UB ROUND 2 M7", team1:"Gentle Mates",        team2:"TBD", startTime:"2026-12-09T20:05:00Z", bo:5 },
  { id:"ko_ubr2m8", round:"UBR2", label:"UB ROUND 2 M8", team1:"Shopify Rebellion",   team2:"TBD", startTime:"2026-12-09T21:50:00Z", bo:5 },
  // Thu Dec 10 — LB Round 1, LB Round 2, UB Quarter Finals (Liquipedia times)
  { id:"ko_lbr1m1", round:"LBR1", label:"LB ROUND 1 M1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T20:00:00Z", bo:5 },
  { id:"ko_lbr1m2", round:"LBR1", label:"LB ROUND 1 M2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T17:10:00Z", bo:5 },
  { id:"ko_lbr1m3", round:"LBR1", label:"LB ROUND 1 M3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T19:05:00Z", bo:5 },
  { id:"ko_lbr1m4", round:"LBR1", label:"LB ROUND 1 M4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T20:30:00Z", bo:5 },
  { id:"ko_lbr1m5", round:"LBR1", label:"LB ROUND 1 M5", team1:"TBD", team2:"TBD", startTime:"2026-12-10T18:05:00Z", bo:5 },
  { id:"ko_lbr1m6", round:"LBR1", label:"LB ROUND 1 M6", team1:"TBD", team2:"TBD", startTime:"2026-12-10T19:15:00Z", bo:5 },
  { id:"ko_lbr1m7", round:"LBR1", label:"LB ROUND 1 M7", team1:"TBD", team2:"TBD", startTime:"2026-12-10T18:30:00Z", bo:5 },
  { id:"ko_lbr1m8", round:"LBR1", label:"LB ROUND 1 M8", team1:"TBD", team2:"TBD", startTime:"2026-12-10T17:30:00Z", bo:5 },
  { id:"ko_lbr2m1", round:"LBR2", label:"LB ROUND 2 M1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T22:00:00Z", bo:5 },
  { id:"ko_lbr2m2", round:"LBR2", label:"LB ROUND 2 M2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T22:00:00Z", bo:5 },
  { id:"ko_lbr2m3", round:"LBR2", label:"LB ROUND 2 M3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T20:50:00Z", bo:5 },
  { id:"ko_lbr2m4", round:"LBR2", label:"LB ROUND 2 M4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T21:40:00Z", bo:5 },
  { id:"ko_ubqf1",  round:"UBQF", label:"UB QUARTER FINAL 1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T15:10:00Z", bo:5 },
  { id:"ko_ubqf2",  round:"UBQF", label:"UB QUARTER FINAL 2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T16:15:00Z", bo:5 },
  { id:"ko_ubqf3",  round:"UBQF", label:"UB QUARTER FINAL 3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T16:15:00Z", bo:5 },
  { id:"ko_ubqf4",  round:"UBQF", label:"UB QUARTER FINAL 4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T15:10:00Z", bo:5 },
  // Lower Bracket Round 3 — Fri Dec 11 (Liquipedia)
  { id:"ko_lbr3m1", round:"LBR3", label:"LB ROUND 3 M1", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m2", round:"LBR3", label:"LB ROUND 3 M2", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m3", round:"LBR3", label:"LB ROUND 3 M3", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m4", round:"LBR3", label:"LB ROUND 3 M4", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  // Sat Dec 12 — LB Round 4, UB Semis
  { id:"ko_lbr4m1", round:"LBR4", label:"LB ROUND 4 M1",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_lbr4m2", round:"LBR4", label:"LB ROUND 4 M2",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_ubsf1",  round:"UBSF", label:"UB SEMI FINAL 1",    team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_ubsf2",  round:"UBSF", label:"UB SEMI FINAL 2",    team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  // Sun Dec 13 — LB Quarter Finals, UB Final, LB Semi Final, LB Final, Grand Final
  { id:"ko_lbqf1",  round:"LBQF", label:"LB QUARTER FINAL 1", team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_lbqf2",  round:"LBQF", label:"LB QUARTER FINAL 2", team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_ubf",    round:"UBF",  label:"UB FINAL",           team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_lbsf",   round:"LBSF", label:"LB SEMI FINAL",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_lbf",    round:"LBF",  label:"LB FINAL",           team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_gf",     round:"GF",   label:"GRAND FINAL",        team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
];
export const GRAND_FINAL_ID = "ko_gf";
export const END_OF_DAY_MATCH_ID = GRAND_FINAL_ID;

// ─── BRACKET ADVANCEMENT ─────────────────────────────────────────────────────
// Where a finished match sends its winner and loser: [matchId, slot]. Slot 1 is
// team1 (blast.tv's "position A"), slot 2 is team2. Copied from blast.tv's
// bracket data (winnerGoesTo / loserGoesTo) — the drops are deliberately
// crossed, so do not "tidy" them into straight lines.
export const ADVANCEMENT = {
  // UB Round 1: winner meets a top-8 seed, loser drops to the same-numbered LB R1 match
  ko_ubr1m1: { win:["ko_ubr2m1",2], lose:["ko_lbr1m1",2] },
  ko_ubr1m2: { win:["ko_ubr2m2",2], lose:["ko_lbr1m2",2] },
  ko_ubr1m3: { win:["ko_ubr2m3",2], lose:["ko_lbr1m3",2] },
  ko_ubr1m4: { win:["ko_ubr2m4",2], lose:["ko_lbr1m4",2] },
  ko_ubr1m5: { win:["ko_ubr2m5",2], lose:["ko_lbr1m5",2] },
  ko_ubr1m6: { win:["ko_ubr2m6",2], lose:["ko_lbr1m6",2] },
  ko_ubr1m7: { win:["ko_ubr2m7",2], lose:["ko_lbr1m7",2] },
  ko_ubr1m8: { win:["ko_ubr2m8",2], lose:["ko_lbr1m8",2] },
  // UB Round 2: losers drop in reverse order (M1 → LB R1 M8 … M8 → LB R1 M1)
  ko_ubr2m1: { win:["ko_ubqf1",1], lose:["ko_lbr1m8",1] },
  ko_ubr2m2: { win:["ko_ubqf1",2], lose:["ko_lbr1m7",1] },
  ko_ubr2m3: { win:["ko_ubqf2",1], lose:["ko_lbr1m6",1] },
  ko_ubr2m4: { win:["ko_ubqf2",2], lose:["ko_lbr1m5",1] },
  ko_ubr2m5: { win:["ko_ubqf3",1], lose:["ko_lbr1m4",1] },
  ko_ubr2m6: { win:["ko_ubqf3",2], lose:["ko_lbr1m3",1] },
  ko_ubr2m7: { win:["ko_ubqf4",1], lose:["ko_lbr1m2",1] },
  ko_ubr2m8: { win:["ko_ubqf4",2], lose:["ko_lbr1m1",1] },
  // UB Quarter Finals: losers drop to LB Round 3, swapped in pairs
  ko_ubqf1:  { win:["ko_ubsf1",1], lose:["ko_lbr3m2",1] },
  ko_ubqf2:  { win:["ko_ubsf1",2], lose:["ko_lbr3m1",1] },
  ko_ubqf3:  { win:["ko_ubsf2",1], lose:["ko_lbr3m4",1] },
  ko_ubqf4:  { win:["ko_ubsf2",2], lose:["ko_lbr3m3",1] },
  // UB Semi Finals: losers cross to the opposite LB Quarter Final
  ko_ubsf1:  { win:["ko_ubf",1],   lose:["ko_lbqf2",1] },
  ko_ubsf2:  { win:["ko_ubf",2],   lose:["ko_lbqf1",1] },
  ko_ubf:    { win:["ko_gf",1],    lose:["ko_lbf",1] },
  // Lower bracket
  ko_lbr1m1: { win:["ko_lbr2m1",1] },
  ko_lbr1m2: { win:["ko_lbr2m1",2] },
  ko_lbr1m3: { win:["ko_lbr2m2",1] },
  ko_lbr1m4: { win:["ko_lbr2m2",2] },
  ko_lbr1m5: { win:["ko_lbr2m3",1] },
  ko_lbr1m6: { win:["ko_lbr2m3",2] },
  ko_lbr1m7: { win:["ko_lbr2m4",1] },
  ko_lbr1m8: { win:["ko_lbr2m4",2] },
  ko_lbr2m1: { win:["ko_lbr3m1",2] },
  ko_lbr2m2: { win:["ko_lbr3m2",2] },
  ko_lbr2m3: { win:["ko_lbr3m3",2] },
  ko_lbr2m4: { win:["ko_lbr3m4",2] },
  ko_lbr3m1: { win:["ko_lbr4m1",1] },
  ko_lbr3m2: { win:["ko_lbr4m1",2] },
  ko_lbr3m3: { win:["ko_lbr4m2",1] },
  ko_lbr3m4: { win:["ko_lbr4m2",2] },
  ko_lbr4m1: { win:["ko_lbqf1",2] },
  ko_lbr4m2: { win:["ko_lbqf2",2] },
  ko_lbqf1:  { win:["ko_lbsf",1] },
  ko_lbqf2:  { win:["ko_lbsf",2] },
  ko_lbsf:   { win:["ko_lbf",2] },
  ko_lbf:    { win:["ko_gf",2] },
};

// Start times copied from Liquipedia by api/sync-results.js, stored as JSON in
// app_settings under MATCH_TIMES_KEY: { [matchId]: { start, tbd, started } }.
// They replace the times above; matches without an entry keep theirs.
export const MATCH_TIMES_KEY = "match_times";
export function parseMatchTimes(json) {
  try { return JSON.parse(json) || {}; } catch { return {}; }
}
export function applyMatchTimes(matches, times) {
  return matches.map(m => times[m.id] ? { ...m, startTime:times[m.id].start, timeTbd:times[m.id].tbd } : m);
}

// Advancement is derived, never stored. Correcting a result therefore re-derives
// everything downstream of it, and clearing one reverts those slots to TBD —
// which a write-through approach could not do without cascading rewrites.
//
// Manual overrides seed the slots no result can reach; a derived value wins
// wherever the feeding match has a result, so the bracket always agrees with
// the scores that produced it.
export function resolveBracket(baseMatches, results, overrides) {
  const slots = {};
  baseMatches.forEach(m => { slots[m.id] = { team1:m.team1, team2:m.team2 }; });
  Object.entries(overrides || {}).forEach(([id, o]) => {
    if (slots[id]) slots[id] = { team1:o.team1 || "TBD", team2:o.team2 || "TBD" };
  });

  // The longest path (UB R1 → … → LB Final → Grand Final) is ten matches deep;
  // iterate to a fixed point so a run of results entered at once settles in
  // one go regardless of order.
  for (let pass = 0; pass < 24; pass++) {
    let changed = false;
    for (const [srcId, routes] of Object.entries(ADVANCEMENT)) {
      const src = slots[srcId], res = results[srcId];
      if (!src || !res?.winner) continue;
      if (isTBDTeam(src.team1) || isTBDTeam(src.team2)) continue;
      // A result naming a team that isn't in this match (stale after an edit)
      // shouldn't propagate a guess downstream.
      const loser = res.winner === src.team1 ? src.team2
                  : res.winner === src.team2 ? src.team1
                  : null;
      if (!loser) continue;
      const put = ([destId, n], team) => {
        const dest = slots[destId];
        if (!dest) return;                     // route points into the other array
        const key = n === 1 ? "team1" : "team2";
        if (dest[key] !== team) { dest[key] = team; changed = true; }
      };
      if (routes.win)  put(routes.win,  res.winner);
      if (routes.lose) put(routes.lose, loser);
    }
    if (!changed) break;
  }
  return baseMatches.map(m => ({ ...m, ...slots[m.id] }));
}

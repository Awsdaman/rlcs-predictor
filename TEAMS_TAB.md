# Teams tab — spec and data

A new nav tab that lists every team at the RLCS Club Championship 2027 Kick-Off and its roster. Restyle it to match the redesign. The data and behaviour below are what matter.

> **Already in the working tree:** an unstyled working version is in `src/App.jsx` right now (uncommitted). Search for `ROSTERS`, `TOP_SEEDS`, `function TeamsPage`, `{id:"teams"` and `hideName`. Restyle it in place rather than adding a second copy, or delete it and rebuild from this spec.

---

## Where it plugs in

| Place | What |
|---|---|
| `NAV` array in `App` | `{id:"teams", label:"Teams"}`, placed right after `schedule` (before My Group / Standings) |
| Page content in `App` | `{page==="teams" && <TeamsPage matches={kickoffMatches} results={scorableResults} />}` |
| Constants, after `TEAMS` | `ROSTERS` and `TOP_SEEDS` (below) |
| Component, before `MAIN APP` | `TeamsPage({ matches, results })` |
| `TeamBadge` | Optional `hideName` prop so the card can show the logo without the badge's own name label (the card already shows the name) |

Visible to everyone: players and admin alike.

---

## What the page shows

1. **Summary line at top:** `24 teams · N still in`.
2. **Two sections**, in this order:
   - **Top 8 seeds · bye to UB Round 2**: the teams in `TOP_SEEDS`
   - **Seeds 9–24 · start in UB Round 1**: everyone else
   - Within each section, teams follow the key order of `TEAMS`.
3. **One card per team**, in a responsive grid (currently `repeat(auto-fill, minmax(250px, 1fr))`, one column on phones):
   - Team logo (via `TeamBadge`, `hideName`) with a team-colour accent (`teamStyle(name).color`)
   - Team name
   - Qualification route (`qual`). The four **Open Qualifier** winners are highlighted in a different colour from the **Partner Program** invites.
   - Divider, then the roster list:
     - 3 starting players
     - Subs (if any), tagged **Sub**
     - Coach (if any), tagged **Coach**
4. **Eliminated teams:** a team is out once it **loses a Lower Bracket match (`round` starts with `LB`) or the Grand Final (`round === "GF"`)**. Its card is dimmed and shows an **Out** tag. This drives the "still in" count. It's computed live from results; nothing is stored.
5. **Footer note:** "Rosters from Liquipedia".

### Elimination logic

```js
const out = new Set();
for (const m of matches) {                       // matches = kickoffMatches (resolved)
  const r = results[m.id];                       // results = scorableResults
  if (!r?.winner || !(m.round?.startsWith("LB") || m.round === "GF")) continue;
  const loser = r.winner === m.team1 ? m.team2 : r.winner === m.team2 ? m.team1 : null;
  if (loser) out.add(loser);
}
```

---

## Data (Liquipedia, as of Dec 8 2026)

Keys must match the `TEAMS` keys exactly (e.g. `"Vitality"`, `"Manchester City"`, `"FURIA Esports"`, `"NRG Esports"`, which Liquipedia calls Team Vitality / Man City Esports / FURIA / NRG).

```js
// ─── ROSTERS — Kick-Off participants (Liquipedia, Dec 8 2026) ────────────────
// Keys match TEAMS. `subs` and `coach` are optional. `qual` is how they got in.
const ROSTERS = {
  "Team Falcons":        { players:["Rw9","Kiileerrz","dralii"],        coach:"d7oom-24",       qual:"Partner Program" },
  "FUT Esports":         { players:["CHEESE.","justin.","Lj"],          subs:["gear"], coach:"Laf", qual:"Partner Program" },
  "Gentle Mates":        { players:["Atow","Vatira","zen"],             coach:"Ferra",          qual:"Partner Program" },
  "Gen.G Mobil1 Racing": { players:["BeastMode","Chronic","Tawk"],      coach:"ApparentlyJack", qual:"Partner Program" },
  "Vitality":            { players:["diaz","nass","Oski"],              coach:"Eversax",        qual:"Partner Program" },
  "Shopify Rebellion":   { players:["Firstkiller","Atomic","Daniel"],   coach:"Satthew",        qual:"Partner Program" },
  "All Gamers Global":   { players:["Archie","Joyo","oaly"],            coach:"eekso",          qual:"Partner Program" },
  "Ninjas in Pyjamas":   { players:["crr","prozy","stizzy"],            coach:"ViolentPanda",   qual:"Partner Program" },
  "Spacestation Gaming": { players:["reveal","zach","solar"],           coach:"Xpére",          qual:"Partner Program" },
  "FURIA Esports":       { players:["yANXNZ","swiftt.","kv1"],          coach:"brunovisqui",    qual:"Partner Program" },
  "Twisted Minds":       { players:["Nwpo","trk511","Ghaazi"],          coach:"creepy",         qual:"Partner Program" },
  "Manchester City":     { players:["accro","rise","TempoH"],           coach:"n0ah",           qual:"Partner Program" },
  "FaZe Clan":           { players:["Bemmz","crn","Lostt."],            coach:"Michi",          qual:"Partner Program" },
  "PWR":                 { players:["Fibérr","gus","Fever"],            coach:"KIN99",          qual:"Partner Program" },
  "NRG Esports":         { players:["2Piece","frosty","Wahvey"],        subs:["Mizu"], coach:"adam_baguette", qual:"Partner Program" },
  "Wolves Esports":      { players:["Kevin","Sphinx","Catalysm"],       coach:"trill.",         qual:"Partner Program" },
  "Pioneers":            { players:["Sweaty","gunz","tehqoz"],          coach:"Noxes",          qual:"Partner Program" },
  "PCS Stride":          { players:["droppz","suco","wisty"],           coach:"STL",            qual:"SAM Open Qualifier" },
  "Team Heretics":       { players:["ajg","AtomiK","Dorito"],           coach:"Braan",          qual:"Partner Program" },
  "Team Vision":         { players:["Trook","Nush","ops"],                                      qual:"MENA Open Qualifier" },
  "Karmine Corp":        { players:["bibbaba","M0nkey M00n","reyyn"],   coach:"Extra",          qual:"Partner Program" },
  "M80":                 { players:["DRUFINHO","Joreuz","Motta"],       subs:["Hydro"], coach:"Nick", qual:"NA Open Qualifier" },
  "Wildcard":            { players:["bananahead","Caleb","hntr"],       coach:"JKnaps",         qual:"Partner Program" },
  "Geekay Esports":      { players:["Seikoo","juicy","mtzr"],           subs:["Kassio"], coach:"Kassio", qual:"EU Open Qualifier" },
};
const TOP_SEEDS = ["Team Falcons","FUT Esports","Gentle Mates","Gen.G Mobil1 Racing","Vitality","Shopify Rebellion","All Gamers Global","Ninjas in Pyjamas"];
```

### Data notes
- **Team Falcons:** the Kick-Off page imports their roster, so it came from Liquipedia's Team Falcons page (active squad).
- **Team Vision:** no coach listed. They acquired the NOT roster just before the event.
- **Geekay Esports:** Liquipedia lists Kassio as both sub and coach; both are shown.
- **Vitality:** also has a performance coach (Greatreflex) on Liquipedia. Left out; only the head coach is shown.
- Source to refresh from: `https://liquipedia.net/rocketleague/index.php?title=Rocket_League_Championship_Series/Club_Championship/2027/Kick-Off&action=raw` (the `==Participants==` section).

---

## Docs to update once it ships

`CLAUDE.md` already has these (uncommitted):
- Navigation Pages table: `| Teams | teams | All 24 teams with players, subs, coach and qualification (ROSTERS); eliminated teams dimmed |`
- Key constants: `ROSTERS` / `TOP_SEEDS`

Not yet added: a `TeamsPage` row in the "Components defined in App.jsx" table.

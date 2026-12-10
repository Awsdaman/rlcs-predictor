# RLCS Predictor — Developer Reference

A single-page React app that lets a friend group predict match scores for Rocket League esports tournaments. Currently configured for the **RLCS Club Championship 2027 Kick-Off** (Dec 9–13, 2026, London). All state lives in Supabase with realtime push to every connected browser. No build-step routing — everything is in one file (`src/App.jsx`).

---

## Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Frontend    | React 19, Vite 8 (ES modules)       |
| Backend     | Supabase (Postgres + Realtime)      |
| Client lib  | `@supabase/supabase-js` v2          |
| Fonts       | Google Fonts — Barlow (UI) / Barlow Condensed (headings, italic titles), loaded in `index.html` |
| Deployment  | Vercel — auto-deploys on `git push origin main` |

---

## Project Structure

```
rlcs-predictor/
├── src/
│   ├── App.jsx        # The application — all components, team data, UI logic
│   ├── tournament.js  # Match list, ADVANCEMENT, resolveBracket — shared with api/
│   ├── index.css      # Global base: reset, selection, focus ring, scrollbar, keyframes, reduced motion
│   └── main.jsx       # ReactDOM.createRoot entry point
├── api/
│   ├── sync-results.js  # Vercel function: saves finished scores
│   └── _sources.js      # Liquipedia + blast.tv readers (underscore = not a route)
├── supabase/          # SQL to run by hand in the Supabase dashboard
├── public/logos/      # Team logo PNGs (referenced as /logos/*.png)
├── index.html         # Vite entry HTML (loads main.jsx)
├── vite.config.js     # Vite config with @vitejs/plugin-react
├── package.json
└── .env               # Local secrets (gitignored)
```

**All UI is in `src/App.jsx`; the match list and bracket routing are in `src/tournament.js`.** Scroll through the file using the section comments (e.g., `─── TEAMS`, `─── KICK-OFF BRACKET`, `─── MAIN APP`).

### Components defined in App.jsx (top to bottom)

| Component         | Purpose                                                                 |
|-------------------|-------------------------------------------------------------------------|
| `CountdownPill`   | Lock countdown / 🔒 LOCKED / ● LIVE pill on match cards                 |
| `TeamBadge`       | Renders team logo + name with team-color border                         |
| `BracketCard`     | Compact match card used in all bracket grids                            |
| `PredictPanel`    | Score-entry + winner-button panel shown below a selected bracket card   |
| `UpperBracketPage`| UB R1 → R2 → QF → SF → Upper Final → Grand Final tree                    |
| `LowerBracketPage`| LB R1 → R2 → R3 → R4 → QF → Semi → Lower Final → Grand Final tree        |
| `KickoffSchedulePage` | All 46 matches as a day-by-day timeline (`ScheduleView`)             |
| `FinalCard`       | Emphasised Grand Final card used at the end of both trees               |
| `MatchCard`       | List-style match card with prediction inputs and admin result setter    |
| `ResultsPanel`    | Admin score entry: "Needs result" (next match first) and "Recorded" (latest first) tabs, plus "Fetch scores now" |
| `BonusPointsPanel`| Admin UI to add/delete bonus/penalty point entries                      |
| `BracketEditor`   | Admin UI to set team names for every group + playoff slot (datalist suggestions) |
| `LoginScreen`     | Register / Login / Admin tabs (hashed passwords)                        |
| `LoadingScreen`   | Spinner shown during initial data fetch                                 |
| `TeamsPage`       | All 24 teams with roster, subs, coach and qualification route; eliminated teams dimmed |
| `App` (default)   | Root: holds all state, loads data, subscribes to realtime, renders pages|

---

## Visual design — "Copper Box broadcast"

Direction and reasoning are in `PRODUCT.md`. In short:
- **Tokens** live in `C` (graphite neutrals, copper `gold` accent, electric-blue `blue` = "you / your pick", `orange` = live only). Next event = swap the tokens.
- Shared style helpers near the tokens: `BTN` (primary/secondary/danger), `FIELD_LABEL`, `SECTION_TITLE`, `PAGE_TITLE`, `chip()`, `EASE` (the one easing curve), `PageHead`.
- Bracket helpers: `LogoTile` (logo on the team's dark tint, dashed square for TBD), `shortLabel(m)` ("UB R1 M3"), `slotSource(matchId, slot)` ("Winner UB R1 M3", shown in empty bracket slots). Every page except Up Next opens with `PageHead` (copper eyebrow, big italic title, small torn edge).
- `Icon` renders line icons (lucide geometry) from `ICON_PATHS`; no emoji in the UI.
- Signature: `TornEdge` (the key art's sawtooth) appears under the header, on the Up Next plate, under each page title and on the My Group position plate.
- Rich colour lives in the copper plates (`PLATE`: Up Next, current day in the day strip, My Group position), the Grand Final card header, the standings podium (`PODIUM_METAL`) and team-tint header bands (Teams, Hall of Fame).

## Environment Variables

Create `.env` in the project root:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Both are exposed to the browser (Vite `import.meta.env`). The anon key is safe to expose — Supabase RLS enforces access control server-side.

---

## Running Locally

```bash
npm install
# create .env with the two vars above
npm run dev          # starts at http://localhost:5173
```

---

## Deployment

Push to `main` → Vercel auto-deploys. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project environment variables dashboard.

---

## Supabase Schema

### `players`
| Column          | Type        | Notes                        |
|-----------------|-------------|------------------------------|
| `id`            | text        | PK — format: `p_{timestamp}_{random4}` generated client-side |
| `nickname`      | text        | Display name, case-insensitive login match |
| `password_hash` | text        | SHA-256 of password + salt `rlcs2026salt`; null for legacy players |
| `group_id`      | text        | FK → groups.id, default `public` |
| `joined_at`     | timestamptz |                              |
| `last_seen`     | timestamptz |                              |
| `created_at`    | timestamptz | Default: `now()`             |

### `groups`
| Column          | Type        | Notes                             |
|-----------------|-------------|-----------------------------------|
| `id`            | text        | PK — the group code (e.g. `the-squad`) |
| `name`          | text        |                                   |
| `password_hash` | text        | Hashed group password             |
| `is_private`    | boolean     |                                   |
| `invite_token`  | uuid        | One-click invite link token       |
| `created_at`    | timestamptz |                                   |

### `predictions`
| Column       | Type        | Notes                                   |
|--------------|-------------|-----------------------------------------|
| `player_id`  | text        | FK → players.id                         |
| `match_id`   | text        | e.g. `pi_ubqf1`, `ga_m3`, `p_gf` (see Match IDs) |
| `winner`     | text        | Full team name string                   |
| `score1`     | int4        | Team 1 score (nullable if only winner picked) |
| `score2`     | int4        | Team 2 score (nullable)                 |
| `updated_at` | timestamptz |                                         |

Primary key: `(player_id, match_id)` — upserted on conflict.

### `results`
| Column      | Type        | Notes                              |
|-------------|-------------|------------------------------------|
| `match_id`  | text        | PK — same ID format as predictions |
| `winner`    | text        | Full team name of winner           |
| `score1`    | int4        | Team 1 final score                 |
| `score2`    | int4        | Team 2 final score                 |
| `set_at`    | timestamptz |                                    |

### `bonus_points`
| Column      | Type        | Notes                         |
|-------------|-------------|-------------------------------|
| `id`        | uuid        | PK — default `gen_random_uuid()` |
| `player_id` | text        | FK → players.id               |
| `amount`    | int4        | Positive or negative          |
| `reason`    | text        | Nullable                      |
| `created_at`| timestamptz |                               |

### `bracket_teams`
| Column     | Type  | Notes                                    |
|------------|-------|------------------------------------------|
| `match_id` | text  | PK — ANY match ID (group or playoff)    |
| `team1`    | text  | Team name or `"TBD"`                     |
| `team2`    | text  | Team name or `"TBD"`                     |

Upserted on conflict when admin saves bracket team names. Overrides all hardcoded match constants at runtime, including the 1v1 and 2v2 finals that are auto-filled from semifinal winners.

### `app_settings`
| Column  | Type | Notes                                        |
|---------|------|----------------------------------------------|
| `key`   | text | PK — `admin_password_hash`, `match_times`    |
| `value` | text |                                              |

### RLS Policies

All tables have Row Level Security enabled with public (anon) SELECT and anon INSERT/UPDATE/DELETE (no real server-side auth). If writes fail with RLS errors, verify the anon role grants.

---

## Auth System

Client-side only, stored in `localStorage`.

| Session type | How it works                                                              |
|--------------|---------------------------------------------------------------------------|
| Player       | Register (username + password, hashed client-side with SHA-256 + salt `rlcs2026salt`) or Login. Legacy players without `password_hash` can log in with username only. `id` stored as `rlcs_auth`. |
| Admin        | Password checked against `admin_password_hash` in `app_settings` (fallback constant `ADMIN_PASSWORD_HASH` in App.jsx). `rlcs_admin` set to `"1"`. Password changeable from the admin panel. |

Private groups: join at registration, via invite link (`/join/{uuid}`), or the Change Group modal. Admin manages groups in the Groups sub-tab.

---

## Current Tournament — RLCS Club Championship 2027 Kick-Off (Rocket League)

```
RLCS CLUB CHAMPIONSHIP · KICK-OFF
DEC 9–13, 2026 · LONDON · COPPER BOX ARENA · $300,000 · 24 TEAMS
```

Sources: [blast.tv](https://blast.tv/rl/tournaments/rlcs-club-championship-kick-off-2027) and [Liquipedia](https://liquipedia.net/rocketleague/Rocket_League_Championship_Series/Club_Championship/2027/Kick-Off). Liquipedia's HTML pages sit behind a Cloudflare CAPTCHA, but the wikitext is available through its API (`api.php?action=query&prop=revisions`, see `api/_sources.js`). blast.tv's bracket wiring (`winnerGoesTo` / `loserGoesTo` per series) is embedded in the tournament page's react-router stream data. All match times stored as UTC, displayed in **KSA time (UTC+3, Asia/Riyadh)** via `fmtTime`. Lock time = startTime − 5 min (derived from `LOCK_LEAD_MIN`, never stored).

### Format — one 24-team double-elimination bracket
- 20 Partner Program invites + 4 Open Qualifier winners (EU Geekay Esports, NA M80, MENA Team Vision, SAM PCS Stride).
- Top 8 seeds (Team Falcons, FUT Esports, Gentle Mates, Gen.G Mobil1 Racing, Vitality, Shopify Rebellion, All Gamers Global, Ninjas in Pyjamas) get a bye to **UB Round 2**; seeds 9–24 play **UB Round 1**.
- Upper: UB R1 (8) → UB R2 (8) → UB QF (4) → UB SF (2) → UB Final → Grand Final.
- Lower: LB R1 (8) → LB R2 (4) → LB R3 (4) → LB R4 (2) → LB QF (2) → LB SF → LB Final → Grand Final.
- Drops (official, from blast.tv): UB R1 Mx loser → LB R1 Mx; UB R2 M1..M8 losers → LB R1 M8..M1 (reversed); UB QF 1/2/3/4 losers → LB R3 M2/M1/M4/M3; UB SF 1/2 losers → LB QF 2/1; UB Final loser → LB Final. No Grand Final bracket reset.
- Series length (Liquipedia — blast.tv disagrees and lists LB R3/R4/QF as Bo5; the user chose Liquipedia): UB R1, UB R2, UB QF, LB R1, LB R2 = **Bo5**; everything else = **Bo7**.
- Days: Dec 9 UB R1+R2 · Dec 10 LB R1, LB R2, UB QF (Liquipedia; the user chose it over blast.tv) · Dec 11 LB R3 (Liquipedia) · Dec 12 UB SF, LB R4 · Dec 13 LB QF, UB Final, LB SF, LB Final, Grand Final (all per Liquipedia).
- Start times are now synced automatically (see Automatic Scores); the values in code are only the starting point. Dec 9 and Dec 10 have start times, taken from Liquipedia as of Dec 10, 21:13 GMT. Liquipedia adjusts them as matches run early or late, so re-check the wikitext when updating. Every later match is `timeTbd:true`, anchored at 12:00 UTC on its Liquipedia day: it shows "Time TBD" and **stays open for predictions until a real `startTime` is added and `timeTbd` removed**. blast.tv's own times for those days are placeholders (e.g. UB Final listed before the UB Semis) — don't copy them.

### Match IDs
`ko_` prefix: `ko_ubr1m1..8`, `ko_ubr2m1..8`, `ko_ubqf1..4`, `ko_ubsf1..2`, `ko_ubf`, `ko_lbr1m1..8`, `ko_lbr2m1..4`, `ko_lbr3m1..4`, `ko_lbr4m1..2`, `ko_lbqf1..2`, `ko_lbsf`, `ko_lbf`, `ko_gf`. The new prefix means rows left over from Worlds (`pi_`, `g*_`, `1v1_`, `2v2_`, `p_`) never score.

### Key constants (top of App.jsx and tournament.js)
- `TEAMS` — 24 teams `{ abbr, color, bg, logo }`; logos in `public/logos/` (the 11 newcomers' logos came from blast.tv), missing artwork falls back to the abbreviation badge.
- `ROSTERS` / `TOP_SEEDS` — per-team players, subs, coach and qualification route (Liquipedia), shown on the Teams page.
- `DEFAULT_KICKOFF` — all 46 matches; `round` (`UBR1`, `UBR2`, `UBQF`, `UBSF`, `UBF`, `LBR1`–`LBR4`, `LBQF`, `LBSF`, `LBF`, `GF`) drives the bracket pages.
- `ADVANCEMENT` — winner/loser routing, copied 1:1 from blast.tv. Resolved against results and `bracket_teams` overrides by `resolveBracket`.
- `GRAND_FINAL_ID` / `END_OF_DAY_MATCH_ID` — `ko_gf`; its result hides the momentum strip and opens the podium modal.
- `EVENT_DAYS` — the five days shown in the momentum strip.
- `maxWins(m)` — score input cap: Bo5 → 3, Bo7 → 4.

---

## Scoring System

Calculated by `calcScore(pred, result)`:

| Outcome               | Points |
|-----------------------|--------|
| Exact score (both numbers match) | **3 pts** |
| Correct winner only   | **1 pt**  |
| Wrong winner          | **0 pts** |
| No prediction         | **0 pts** |

Total score = prediction points from matches whose two teams are known and whose stored result names one of those teams, plus `bonus_points.amount`. TBD matches and stale results under reused match IDs are excluded from points, prediction totals, progress, and breakdown tables. The full tournament contains 46 matches (23 Upper Bracket + 22 Lower Bracket + Grand Final).

---

## Automatic Scores

`GET /api/sync-results` (Vercel function) copies start times and finished scores from Liquipedia (scores cross-checked with blast.tv). Supabase calls it every 5 minutes (`supabase/schedule-score-sync.sql`, pg_cron + pg_net); the "Fetch scores now" button calls it with `?now=1`. `?dry=1` reports without saving.

- Automatic calls run until every match has a result.
- **Start times** are stored as JSON in `app_settings` under `match_times` (`{ [matchId]: { start, tbd, started } }`) and override `DEFAULT_KICKOFF` via `applyMatchTimes`. To change a time by hand, change it on Liquipedia or in that row; editing the code has no effect once a match has an entry.
- A match that hasn't started follows every Liquipedia change, so a delay **reopens picks** until 5 minutes before the new time (the user's choice). Once started (blast.tv's first game start, or any recorded game), its start can only be in the past, so picks never reopen. Date-only, 00:00 and out-of-event dates never replace a real time.
- The app re-reads times and results every minute and when the tab regains focus.
- A score is saved only if Liquipedia **and** blast.tv both mark the match finished, list the same two teams as our bracket, agree on the score, at least one site's per-game scores add up to it, and neither site's contradict it (blast.tv sometimes leaves a finished game at 0–0). Otherwise it is held and the button shows why.
- Stored results are never overwritten; if both sites disagree with one, the button reports it. A cleared result is fetched again on the next run, so correct it with Update instead.
- Liquipedia: use `api.php` with the app's own User-Agent. `index.php?action=raw` returns 403 to scripts.
- Vite's dev server doesn't serve `/api`, so the button only works on the deployed site.
- New tournament: update the URLs, ID maps and team names in `api/_sources.js`.

---

## Realtime Sync

> Events only arrive for tables in the `supabase_realtime` publication. All seven were added on Dec 11, 2026 with `supabase/enable-realtime.sql`; a new table must be added there too. Rows the app also adds locally come back as an echo, so insert handlers use `addOnce`.

A single Supabase channel `"rlcs-live"` subscribes to `postgres_changes` on: `players`, `predictions`, `results`, `bonus_points`, `bracket_teams` (updates the match list), `groups`, `app_settings`.

**Critical quirk:** The predictions listener skips events where `p.player_id === myIdRef.current` to avoid the realtime echo clobbering the user's optimistic local update. `myIdRef` is a ref so the subscription closure always sees the current value.

---

## localStorage Keys

| Key                        | Value                                        |
|----------------------------|----------------------------------------------|
| `rlcs_auth`                | The logged-in player's `id` string           |
| `rlcs_admin`               | `"1"` if admin session is active             |
| `rlcs_preds_{playerId}`    | JSON backup of the player's predictions      |
| `rlcs_reg_attempts`        | Registration rate-limit bookkeeping          |

---

## Navigation Pages

| Page          | Key          | Description                                                |
|---------------|--------------|------------------------------------------------------------|
| Up Next       | `next`       | Landing page: remaining matches of the current event day   |
| Upper Bracket | `upper`      | UB tree ending in the Grand Final (click card → PredictPanel) |
| Lower Bracket | `lower`      | LB tree ending in the Grand Final (click card → PredictPanel) |
| Schedule      | `schedule`   | Every match, day by day                                     |
| Teams         | `teams`      | All 24 teams with players, subs, coach and qualification (`ROSTERS`); eliminated teams dimmed |
| My Group      | `mygroup`    | Only for private-group members: group standings, breakdown, members' picks, invite link |
| Standings     | `leaderboard`| Ranked list + (admin) match-by-match breakdown table       |
| Others' Picks | `others`     | View any player's predictions (locked matches only)        |
| Hall of Fame  | `halloffame` | Past events' champions + top predictors (static list)      |
| Admin         | `admin`      | Six sub-tabs: Players, Groups, Bracket, Results, Bonus, Activity |

---

## How to Update for a New Tournament

1. **Teams** — edit `TEAMS`; drop logo PNGs in `public/logos/`.
2. **Matches** — replace `DEFAULT_KICKOFF` (use a fresh ID prefix so old rows never score; `round` drives the layouts — if the format changes, the corresponding page component needs matching edits, and `ADVANCEMENT` needs matching win/lose routing for any elimination stage).
3. **UI strings** — search App.jsx for the tournament name/dates/venue/prize (header, LoginScreen, LoadingScreen, footer).
4. **Reset Supabase data:**
   ```sql
   TRUNCATE predictions;
   TRUNCATE results;
   TRUNCATE bonus_points;
   TRUNCATE bracket_teams;
   -- Optionally: TRUNCATE players;
   ```
5. **Deploy** — `git push origin main`.

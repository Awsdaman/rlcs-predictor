import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from "react";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL      || "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "YOUR_SUPABASE_ANON_KEY";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ─── INPUT SANITIZATION ──────────────────────────────────────────────────────
function sanitize(str, maxLen=100) {
  return String(str).replace(/<[^>]*>/g,'').trim().slice(0,maxLen);
}

// ─── PASSWORD HASHING ────────────────────────────────────────────────────────
async function hashPassword(password) {
  const msgBuffer = new TextEncoder().encode(password + 'rlcs2026salt');
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
// Current admin password: RL@Paris2026!#Admin (hash stored in app_settings table)
// Fallback hash used only if app_settings fetch fails at load time:
const ADMIN_PASSWORD_HASH = '8a0f9e483b972cabad08519542740c3bf80d754474abbd7eab16940a4d8e175e';

// ─── INVITE LINK BASE ────────────────────────────────────────────────────────
// Supabase: ALTER TABLE groups ADD COLUMN IF NOT EXISTS invite_token uuid UNIQUE DEFAULT gen_random_uuid();
//           UPDATE groups SET invite_token = gen_random_uuid() WHERE invite_token IS NULL;
const INVITE_BASE = "https://rlcs-predictor.vercel.app/join";
const INVITE_TOKEN_RE = /^\/join\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

// ─── BRAND COLORS — RLCS Club Championship 2027 Kick-Off key art ─────────────
// "Copper Box broadcast" — RLCS Club Championship Kick-Off, London.
// Graphite neutrals carry every surface so the content holds the colour. One
// burnt-copper accent (from the event key art) marks actions, selection and
// winners; the key art's electric blue means "you / your pick". Live gets its
// own broadcast red. Names are kept stable (gold/blue/purple…) so call sites keep
// working — swapping the event identity is a token edit.
const C = {
  gold:      '#E0762B',   // copper accent — primary action, selection, active nav
  goldLight: '#F2A36B',   // winner names, highest-emphasis accent text
  goldDark:  '#B65A1C',
  goldDeep:  '#3A2214',
  orange:    '#EF5B3F',   // live only
  red:       '#E5484D',   // sub-hour countdown, wrong picks, destructive
  blue:      '#3BA4E8',   // "you" markers and your pick (key-art electric blue)
  purple:    '#E0762B',   // legacy alias → copper
  // graphite ramp — near-neutral with a hair of warmth
  bg:        '#141415',   // page
  bgDeep:    '#0F0F10',   // header, wells, TBD card fill
  surface:   '#1A1A1C',   // standard cards
  surfaceHi: '#232326',   // raised / selected / live cards
  navy:      '#141415',   // legacy aliases
  navyLight: '#1A1A1C',
  line:      'rgba(255,255,255,0.08)',
  lineSoft:  'rgba(255,255,255,0.05)',
  lineStrong:'rgba(255,255,255,0.16)',
  conn:      'rgba(255,255,255,0.14)',   // bracket connector rules
  white:     '#EDEDEC',
  muted:     '#A1A1A6',   // secondary text, losing team names
  dim:       '#85858B',   // labels, metadata
  dimmer:    '#4C4C51',   // TBD placeholders — recessed below dim
  green:     '#4CC38A',
};
// Solid accent fill. Kept as a name so buttons keep one source of truth.
const GOLD_GRAD  = C.gold;
const NUM        = { fontVariantNumeric: 'tabular-nums' };  // scores never jitter
const PAGE_BG = C.bg;
const HEADER_BG = "#0B0B0C";
const EASE = "cubic-bezier(0.22,1,0.36,1)";   // the one easing curve
// Buttons: one solid copper primary, graphite secondary, quiet red destructive.
const BTN_BASE = { display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8, cursor:"pointer", borderRadius:8,
                   fontFamily:"'Barlow', system-ui, sans-serif", fontWeight:600, fontSize:14, whiteSpace:"nowrap",
                   transition:"background-color 0.15s cubic-bezier(0.22,1,0.36,1), border-color 0.15s cubic-bezier(0.22,1,0.36,1)" };
const BTN = {
  primary:    { ...BTN_BASE, height:40, padding:"0 16px", background:"#E0762B", color:"#160C05", border:"1px solid #E0762B" },
  primarySm:  { ...BTN_BASE, height:32, padding:"0 12px", fontSize:13, background:"#E0762B", color:"#160C05", border:"1px solid #E0762B" },
  secondary:  { ...BTN_BASE, height:40, padding:"0 16px", background:"#232326", color:"#EDEDEC", border:"1px solid rgba(255,255,255,0.08)" },
  secondarySm:{ ...BTN_BASE, height:32, padding:"0 12px", fontSize:13, background:"#232326", color:"#EDEDEC", border:"1px solid rgba(255,255,255,0.08)" },
  dangerSm:   { ...BTN_BASE, height:32, padding:"0 12px", fontSize:13, background:"rgba(229,72,77,0.1)", color:"#E5484D", border:"1px solid rgba(229,72,77,0.35)" },
};
const FIELD_LABEL = { fontSize:13, color:"#A1A1A6", fontFamily:"'Barlow', system-ui, sans-serif", fontWeight:500, marginBottom:6 };
const SECTION_TITLE = { fontSize:22, lineHeight:1.1, fontWeight:700, fontStyle:"italic", fontFamily:"'Barlow Condensed', 'Barlow', sans-serif", color:"#EDEDEC",
                        textTransform:"uppercase", letterSpacing:0.3, margin:"0 0 6px" };
// Page titles: the key art's heavy condensed italic caps, used for titles only.
const PAGE_TITLE = { fontSize:30, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:"'Barlow Condensed', 'Barlow', sans-serif",
                     color:"#EDEDEC", textTransform:"uppercase", margin:0 };
// The signature: the key art's torn sawtooth edge. A thin band of irregular
// teeth hung off the bottom of the header and the Up Next plate — nowhere else.
const TORN_PATH = "M0 0H48V2L44 7L40 3L35 9L31 2L26 6L22 1L17 8L13 3L8 7L4 2L0 6Z";
function TornEdge({ color = "#0F0F10", height = 9, style }) {
  const id = "torn-" + color.replace(/[^a-z0-9]/gi, "");
  return (
    <svg aria-hidden="true" width="100%" height={height} style={{ display:"block", ...style }}>
      <defs>
        <pattern id={id} width="48" height={height} patternUnits="userSpaceOnUse">
          <path d={TORN_PATH} fill={color} transform={`scale(1 ${height / 9})`} />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}

// ─── ICONS ───────────────────────────────────────────────────────────────────
// One line-icon set (lucide geometry), one size and one stroke everywhere.
// Icons take the colour of the text they sit with.
const ICON_PATHS = {
  x:        '<path d="M18 6 6 18M6 6l12 12"/>',
  check:    '<path d="M20 6 9 17l-5-5"/>',
  lock:     '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  alert:    '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  info:     '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  eye:      '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:   '<path d="m2 2 20 20M6.71 6.71C4.6 8.06 3 10 2.06 11.65a1 1 0 0 0 0 .7A10.75 10.75 0 0 0 12 19c1.9 0 3.66-.53 5.17-1.44M10.73 5.08A10.43 10.43 0 0 1 12 5a10.75 10.75 0 0 1 9.94 6.65 1 1 0 0 1 0 .7 10.6 10.6 0 0 1-1.4 2.37M14.08 14.08a3 3 0 0 1-4.16-4.16"/>',
  users:    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  home:     '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  trophy:   '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  target:   '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  star:     '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  chart:    '<path d="M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3"/>',
  logout:   '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  login:    '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  shield:   '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  link:     '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  refresh:  '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  key:      '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4M21 2l-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  pencil:   '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  arrow:    '<path d="M5 12h14M12 5l7 7-7 7"/>',
  activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  wrench:   '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
};
function Icon({ name, size = 16, stroke = 1.5, style }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
         style={{ flexShrink:0, verticalAlign:"-0.15em", ...style }}
         dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }} />
  );
}

// ─── TEAMS — RLCS Club Championship 2027 Kick-Off (24 teams) ─────────────────
// Logos for the 11 teams new to this app were taken from blast.tv's team images.
const TEAMS = {
  // Top 8 seeds — bye to Upper Bracket Round 2
  "Team Falcons":        { abbr:"FLCN", color:"#00E693", bg:"#00170d", logo:"/logos/team-falcons.png" },
  "FUT Esports":         { abbr:"FUT",  color:"#C8102E", bg:"#1a0000", logo:"/logos/fut.png" },
  "Gentle Mates":        { abbr:"GM",   color:"#FF6B35", bg:"#1a0800", logo:"/logos/gentle-mates.png" },
  "Gen.G Mobil1 Racing": { abbr:"GENG", color:"#C9A227", bg:"#1a1505", logo:"/logos/gen-g.png" },
  "Vitality":            { abbr:"VIT",  color:"#FFD700", bg:"#1a1400", logo:"/logos/vitality.png" },
  "Shopify Rebellion":   { abbr:"SR",   color:"#96BF48", bg:"#0d1a00", logo:"/logos/shopify.png" },
  "All Gamers Global":   { abbr:"AGG",  color:"#E31B23", bg:"#1a0304", logo:"/logos/all-gamers-global.png" },
  "Ninjas in Pyjamas":   { abbr:"NIP",  color:"#CCFF00", bg:"#0d1400", logo:"/logos/nip.png" },
  // Seeds 9–24 — start in Upper Bracket Round 1
  "Spacestation Gaming": { abbr:"SSG",  color:"#F5A623", bg:"#1a1000", logo:"/logos/spacestation.png" },
  "FURIA Esports":       { abbr:"FUR",  color:"#FFFFFF", bg:"#0a0a0a", logo:"/logos/furia.png" },
  "Twisted Minds":       { abbr:"TM",   color:"#FF3D6E", bg:"#1a0010", logo:"/logos/twisted-minds.png" },
  "Manchester City":     { abbr:"MCFC", color:"#6CABDD", bg:"#0a1f33", logo:"/logos/manchester-city.png" },
  "FaZe Clan":           { abbr:"FAZE", color:"#E4002B", bg:"#1a0005", logo:"/logos/faze.png" },
  "PWR":                 { abbr:"PWR",  color:"#F5E61B", bg:"#1a1800", logo:"/logos/pwr.png" },
  "NRG Esports":         { abbr:"NRG",  color:"#FF6600", bg:"#1a0800", logo:"/logos/nrg.png" },
  "Wolves Esports":      { abbr:"WLV",  color:"#FDB913", bg:"#1a1300", logo:"/logos/wolves.svg" },
  "Pioneers":            { abbr:"PIO",  color:"#C9A23A", bg:"#1a1405", logo:"/logos/pioneers.png" },
  "PCS Stride":          { abbr:"PCS",  color:"#D7261E", bg:"#1a0403", logo:"/logos/pcs-stride.png" },
  "Team Heretics":       { abbr:"TH",   color:"#E9C46A", bg:"#1a1508", logo:"/logos/team-heretics.svg" },
  "Team Vision":         { abbr:"VIS",  color:"#F05A28", bg:"#1a0a04", logo:"/logos/team-vision.png" },
  "Karmine Corp":        { abbr:"KC",   color:"#00CFFF", bg:"#001a2e", logo:"/logos/karmine-corp.png" },
  "M80":                 { abbr:"M80",  color:"#C6F01E", bg:"#121a00", logo:"/logos/m80.png" },
  "Wildcard":            { abbr:"WC",   color:"#1E90FF", bg:"#00091a", logo:"/logos/wildcard.png" },
  "Geekay Esports":      { abbr:"GK",   color:"#E8DC2C", bg:"#0a1230", logo:"/logos/geekay.png" },
};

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

// ─── KICK-OFF BRACKET — 24 teams, one double-elimination bracket ─────────────
// Copper Box Arena, London · Dec 9–13, 2026 · $300,000.
// Pairings, wiring and the Dec 9 times come from blast.tv's bracket data and
// Liquipedia (they agree). Series lengths follow Liquipedia: UB R1, UB R2,
// UB QF, LB R1 and LB R2 are Bo5; everything else is Bo7.
//
// Dec 9 and Dec 10 have published start times. Every later match carries
// `timeTbd:true`: its startTime is just a date anchor (12:00 UTC on the day
// blast.tv lists) so it lands on the right event day, it shows "Time TBD", and
// it stays open for predictions until a real time replaces the anchor. Within
// a day, matches without times keep this array's bracket order.
const TBD_DAY = (d) => `2026-12-${d}T12:00:00Z`;
const DEFAULT_KICKOFF = [
  // Upper Bracket Round 1 — Wed Dec 9 (seeds 9–24)
  { id:"ko_ubr1m1", round:"UBR1", label:"UB ROUND 1 M1", team1:"Wolves Esports",      team2:"Pioneers",       startTime:"2026-12-09T15:00:00Z", bo:5 },
  { id:"ko_ubr1m2", round:"UBR1", label:"UB ROUND 1 M2", team1:"Spacestation Gaming", team2:"Geekay Esports", startTime:"2026-12-09T18:00:00Z", bo:5 },
  { id:"ko_ubr1m3", round:"UBR1", label:"UB ROUND 1 M3", team1:"FaZe Clan",           team2:"Team Vision",    startTime:"2026-12-09T15:00:00Z", bo:5 },
  { id:"ko_ubr1m4", round:"UBR1", label:"UB ROUND 1 M4", team1:"Manchester City",     team2:"Karmine Corp",   startTime:"2026-12-09T17:00:00Z", bo:5 },
  { id:"ko_ubr1m5", round:"UBR1", label:"UB ROUND 1 M5", team1:"NRG Esports",         team2:"PCS Stride",     startTime:"2026-12-09T17:00:00Z", bo:5 },
  { id:"ko_ubr1m6", round:"UBR1", label:"UB ROUND 1 M6", team1:"FURIA Esports",       team2:"Wildcard",       startTime:"2026-12-09T16:00:00Z", bo:5 },
  { id:"ko_ubr1m7", round:"UBR1", label:"UB ROUND 1 M7", team1:"PWR",                 team2:"Team Heretics",  startTime:"2026-12-09T16:00:00Z", bo:5 },
  { id:"ko_ubr1m8", round:"UBR1", label:"UB ROUND 1 M8", team1:"Twisted Minds",       team2:"M80",            startTime:"2026-12-09T18:00:00Z", bo:5 },
  // Upper Bracket Round 2 — Wed Dec 9 (top 8 seeds vs UB R1 winners)
  { id:"ko_ubr2m1", round:"UBR2", label:"UB ROUND 2 M1", team1:"Team Falcons",        team2:"TBD", startTime:"2026-12-09T19:00:00Z", bo:5 },
  { id:"ko_ubr2m2", round:"UBR2", label:"UB ROUND 2 M2", team1:"Ninjas in Pyjamas",   team2:"TBD", startTime:"2026-12-09T22:00:00Z", bo:5 },
  { id:"ko_ubr2m3", round:"UBR2", label:"UB ROUND 2 M3", team1:"Gen.G Mobil1 Racing", team2:"TBD", startTime:"2026-12-09T20:00:00Z", bo:5 },
  { id:"ko_ubr2m4", round:"UBR2", label:"UB ROUND 2 M4", team1:"Vitality",            team2:"TBD", startTime:"2026-12-09T21:00:00Z", bo:5 },
  { id:"ko_ubr2m5", round:"UBR2", label:"UB ROUND 2 M5", team1:"FUT Esports",         team2:"TBD", startTime:"2026-12-09T21:00:00Z", bo:5 },
  { id:"ko_ubr2m6", round:"UBR2", label:"UB ROUND 2 M6", team1:"All Gamers Global",   team2:"TBD", startTime:"2026-12-09T19:00:00Z", bo:5 },
  { id:"ko_ubr2m7", round:"UBR2", label:"UB ROUND 2 M7", team1:"Gentle Mates",        team2:"TBD", startTime:"2026-12-09T20:00:00Z", bo:5 },
  { id:"ko_ubr2m8", round:"UBR2", label:"UB ROUND 2 M8", team1:"Shopify Rebellion",   team2:"TBD", startTime:"2026-12-09T22:00:00Z", bo:5 },
  // Thu Dec 10 — LB Round 1, LB Round 2, UB Quarter Finals. Times from the
  // official RLEsports schedule (main + alt stream, 15:00–22:00 GMT). It lists
  // LB R2 only as "Lower Round 2"; M1+M2 at 21:00 and M3+M4 at 22:00 GMT is
  // the user's choice.
  { id:"ko_lbr1m1", round:"LBR1", label:"LB ROUND 1 M1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T20:00:00Z", bo:5 },
  { id:"ko_lbr1m2", round:"LBR1", label:"LB ROUND 1 M2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T17:00:00Z", bo:5 },
  { id:"ko_lbr1m3", round:"LBR1", label:"LB ROUND 1 M3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T19:00:00Z", bo:5 },
  { id:"ko_lbr1m4", round:"LBR1", label:"LB ROUND 1 M4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T20:00:00Z", bo:5 },
  { id:"ko_lbr1m5", round:"LBR1", label:"LB ROUND 1 M5", team1:"TBD", team2:"TBD", startTime:"2026-12-10T18:00:00Z", bo:5 },
  { id:"ko_lbr1m6", round:"LBR1", label:"LB ROUND 1 M6", team1:"TBD", team2:"TBD", startTime:"2026-12-10T19:00:00Z", bo:5 },
  { id:"ko_lbr1m7", round:"LBR1", label:"LB ROUND 1 M7", team1:"TBD", team2:"TBD", startTime:"2026-12-10T18:00:00Z", bo:5 },
  { id:"ko_lbr1m8", round:"LBR1", label:"LB ROUND 1 M8", team1:"TBD", team2:"TBD", startTime:"2026-12-10T17:00:00Z", bo:5 },
  { id:"ko_lbr2m1", round:"LBR2", label:"LB ROUND 2 M1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T21:00:00Z", bo:5 },
  { id:"ko_lbr2m2", round:"LBR2", label:"LB ROUND 2 M2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T21:00:00Z", bo:5 },
  { id:"ko_lbr2m3", round:"LBR2", label:"LB ROUND 2 M3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T22:00:00Z", bo:5 },
  { id:"ko_lbr2m4", round:"LBR2", label:"LB ROUND 2 M4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T22:00:00Z", bo:5 },
  { id:"ko_ubqf1",  round:"UBQF", label:"UB QUARTER FINAL 1", team1:"TBD", team2:"TBD", startTime:"2026-12-10T15:00:00Z", bo:5 },
  { id:"ko_ubqf2",  round:"UBQF", label:"UB QUARTER FINAL 2", team1:"TBD", team2:"TBD", startTime:"2026-12-10T16:00:00Z", bo:5 },
  { id:"ko_ubqf3",  round:"UBQF", label:"UB QUARTER FINAL 3", team1:"TBD", team2:"TBD", startTime:"2026-12-10T16:00:00Z", bo:5 },
  { id:"ko_ubqf4",  round:"UBQF", label:"UB QUARTER FINAL 4", team1:"TBD", team2:"TBD", startTime:"2026-12-10T15:00:00Z", bo:5 },
  // Lower Bracket Round 3 — Fri Dec 11 (Liquipedia)
  { id:"ko_lbr3m1", round:"LBR3", label:"LB ROUND 3 M1", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m2", round:"LBR3", label:"LB ROUND 3 M2", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m3", round:"LBR3", label:"LB ROUND 3 M3", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  { id:"ko_lbr3m4", round:"LBR3", label:"LB ROUND 3 M4", team1:"TBD", team2:"TBD", startTime:TBD_DAY(11), timeTbd:true, bo:7 },
  // Sat Dec 12 — LB Round 4, UB Semis, LB Quarter Finals, UB Final
  { id:"ko_lbr4m1", round:"LBR4", label:"LB ROUND 4 M1",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_lbr4m2", round:"LBR4", label:"LB ROUND 4 M2",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_ubsf1",  round:"UBSF", label:"UB SEMI FINAL 1",    team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_ubsf2",  round:"UBSF", label:"UB SEMI FINAL 2",    team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_lbqf1",  round:"LBQF", label:"LB QUARTER FINAL 1", team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_lbqf2",  round:"LBQF", label:"LB QUARTER FINAL 2", team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  { id:"ko_ubf",    round:"UBF",  label:"UB FINAL",           team1:"TBD", team2:"TBD", startTime:TBD_DAY(12), timeTbd:true, bo:7 },
  // Sun Dec 13 — LB Semi Final, LB Final, Grand Final
  { id:"ko_lbsf",   round:"LBSF", label:"LB SEMI FINAL",      team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_lbf",    round:"LBF",  label:"LB FINAL",           team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
  { id:"ko_gf",     round:"GF",   label:"GRAND FINAL",        team1:"TBD", team2:"TBD", startTime:TBD_DAY(13), timeTbd:true, bo:7 },
];
const GRAND_FINAL_ID = "ko_gf";
const END_OF_DAY_MATCH_ID = GRAND_FINAL_ID;

// ─── HALL OF FAME — champions & top predictors of past events ───────────────
const HALL_OF_FAME = [
  { event: "2026 Boston Major", team: "Gentle Mates",  predictor: "SuhaibDaman" },
  { event: "2026 Paris Major",  team: "Karmine Corp",  predictor: "Sultan" },
  { event: "2026 EWC",          team: "Team Falcons",  predictor: "Aboda7m" },
  { event: "2026 Worlds",       team: "Team Falcons",  predictor: "Awsdaman" },
];

// ─── BRACKET ADVANCEMENT ─────────────────────────────────────────────────────
// Where a finished match sends its winner and loser: [matchId, slot]. Slot 1 is
// team1 (blast.tv's "position A"), slot 2 is team2. Copied from blast.tv's
// bracket data (winnerGoesTo / loserGoesTo) — the drops are deliberately
// crossed, so do not "tidy" them into straight lines.
const ADVANCEMENT = {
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

// Reverse index: which match feeds a given slot. Used to mark auto-filled slots
// in the admin editor.
const FEEDS = {};
Object.entries(ADVANCEMENT).forEach(([src, r]) => {
  if (r.win)  FEEDS[`${r.win[0]}:${r.win[1]}`]   = { src, side:"winner" };
  if (r.lose) FEEDS[`${r.lose[0]}:${r.lose[1]}`] = { src, side:"loser"  };
});

// Advancement is derived, never stored. Correcting a result therefore re-derives
// everything downstream of it, and clearing one reverts those slots to TBD —
// which a write-through approach could not do without cascading rewrites.
//
// Manual overrides seed the slots no result can reach; a derived value wins
// wherever the feeding match has a result, so the bracket always agrees with
// the scores that produced it.
function resolveBracket(baseMatches, results, overrides) {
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

// Is this slot filled automatically right now? (i.e. its feeding match is done)
function autoFilledBy(matchId, slotNo, results) {
  const feed = FEEDS[`${matchId}:${slotNo}`];
  if (!feed) return null;
  return results[feed.src]?.winner ? feed : null;
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const calcScore = (pred, result) => {
  if (!pred || !result) return 0;
  if (pred.score1 === result.score1 && pred.score2 === result.score2) return 3;
  if (pred.winner === result.winner) return 1;
  return 0;
};
// Lock time is always derived: startTime - 5 minutes. Never stored separately.
const LOCK_LEAD_MIN = 5;
// A match may override the lead with `lockLeadMin`. Negative values push the
// lock past kickoff, which is how a match gets reopened after the fact.
const getLockTime = (m) => new Date(new Date(m.startTime).getTime() - (m.lockLeadMin ?? LOCK_LEAD_MIN) * 60 * 1000);
const isLocked    = (m, now) => !m.timeTbd && (now !== undefined ? now : Date.now()) >= getLockTime(m).getTime();
const fmtTime     = (iso) => new Date(iso).toLocaleString("en-US", { timeZone:"Asia/Riyadh", month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" });
const fmtMatchTime = (m) => m.timeTbd ? "Time TBD" : `${fmtTime(m.startTime)} KSA`;
const timeAgo   = (iso) => { if(!iso)return"–"; const s=Math.floor((Date.now()-new Date(iso))/1000); if(s<60)return`${s}s ago`; const m=Math.floor(s/60); if(m<60)return`${m} min ago`; const h=Math.floor(m/60); if(h<24)return`${h} hr ago`; return`${Math.floor(h/24)}d ago`; };
const teamStyle = (n)   => TEAMS[n] || { abbr:(n||"?").slice(0,3).toUpperCase(), color:"#888", bg:"#111", logo:null };
const isTBDTeam = (n)   => !n || n === "TBD";
const maxWins   = (m)   => ((m.bo || 5) === 7 ? 4 : 3);   // Bo5 → first to 3, Bo7 → first to 4
const hasTBD    = (m)   => isTBDTeam(m.team1) || isTBDTeam(m.team2);
const resultRecordedAt = (m, result) => {
  const time = new Date(result?.set_at || m.startTime).getTime();
  return Number.isFinite(time) ? time : 0;
};
// Tournament broadcasts can run past midnight. Treat matches before 06:00 KSA
// as part of the previous event day so a 01:00 final stays with that day's card.
const ksaEventDay = (value) => new Date(new Date(value).getTime() - 6 * 60 * 60 * 1000)
  .toLocaleDateString("en-US", { timeZone:"Asia/Riyadh", year:"numeric", month:"2-digit", day:"2-digit" });
const matchStageLabel = (m) => m.round?.startsWith("UB") ? "Upper Bracket"
  : m.round?.startsWith("LB") ? "Lower Bracket"
  : "Grand Final";
// Predictable = still open: teams known, not locked, no result yet.
const isPredictable = (m, res, now) => !hasTBD(m) && !res && !isLocked(m, now);
const F = { main:"'Barlow Condensed', 'Barlow', sans-serif", body:"'Barlow', system-ui, sans-serif" };

// ─── SCORELINE RULES ─────────────────────────────────────────────────────────
// A series ends the moment a team reaches maxWins, so exactly one side can hold
// that number and the loser is strictly below it. 4–3 is a real Bo7; 3–3 is not
// a scoreline that can exist.
// The `max` attribute on a number input only gates the spinner — it does not
// stop typing — so every entry point clamps through here instead.
const clampScore = (raw, cap) => {
  if (raw === "" || raw == null) return "";
  const n = parseInt(raw, 10);
  if (isNaN(n)) return "";
  return String(Math.min(cap, Math.max(0, n)));
};
// Who the scoreline says won, or null while it is still undecided.
const impliedWinner = (m, a, b) => {
  const cap = maxWins(m);
  const n1 = parseInt(a, 10), n2 = parseInt(b, 10);
  if (n1 === cap && n2 !== cap) return m.team1;
  if (n2 === cap && n1 !== cap) return m.team2;
  return null;
};
// Applies a new score to one side and returns a legal pair: the edited side is
// clamped, and if it just hit the cap the other side is pulled below it.
const applyScore = (m, side, raw, s1, s2) => {
  const cap = maxWins(m);
  const v = clampScore(raw, cap);
  let a = side === 1 ? v : s1;
  let b = side === 2 ? v : s2;
  if (parseInt(v, 10) === cap) {
    if (side === 1 && parseInt(b, 10) === cap) b = String(cap - 1);
    if (side === 2 && parseInt(a, 10) === cap) a = String(cap - 1);
  }
  return [a, b];
};
const numOrNull = (v) => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };

// ─── SHARED INPUT STYLE ───────────────────────────────────────────────────────
const inputStyle = (extra={}) => ({
  background:C.bgDeep,
  border:`1px solid ${C.line}`,
  borderRadius:8,
  color:C.white,
  fontFamily:F.body,
  outlineColor:C.gold,
  ...extra,
});

// ─── STATUS CHIP ─────────────────────────────────────────────────────────────
// Chips mean "something is happening or was earned". Locked-and-waiting is the
// absence of both, so it renders as plain text.
const chip = (color, bg, line) => ({
  ...NUM, display:"inline-flex", alignItems:"center", gap:6, height:24, padding:"0 8px", borderRadius:6,
  fontSize:12, fontWeight:500, fontFamily:F.body, color, background:bg, border:`1px solid ${line}`, whiteSpace:"nowrap",
});
function CountdownPill({ lockTime, now, startTime }) {
  const ms = new Date(lockTime) - now;

  if (ms <= 0) {
    const live = startTime && now >= new Date(startTime).getTime();
    if (live) {
      return (
        <span style={{ ...chip(C.orange, "rgba(239,91,63,0.12)", "rgba(239,91,63,0.4)"), fontFamily:F.main, fontWeight:600, fontSize:13, letterSpacing:0.6 }}>
          <span style={{ width:6, height:6, borderRadius:"50%", background:C.orange, animation:"ewcPulse 1.4s ease-in-out infinite" }} />
          LIVE
        </span>
      );
    }
    return (
      <span style={{ fontSize:12, fontWeight:500, fontFamily:F.body, color:C.dim, whiteSpace:"nowrap", display:"inline-flex", alignItems:"center", gap:4 }}>
        <Icon name="lock" size={12} />Locked
      </span>
    );
  }

  const totalSecs = Math.floor(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins  = Math.floor((totalSecs % 3600) / 60);
  const secs  = totalSecs % 60;
  const urgent = ms < 3_600_000;
  const text = hours > 0
    ? `Locks in ${hours}h ${String(mins).padStart(2,"0")}m`
    : `Locks in ${mins}m ${String(secs).padStart(2,"0")}s`;
  return urgent
    ? <span style={chip(C.red, "rgba(229,72,77,0.12)", "rgba(229,72,77,0.4)")}>{text}</span>
    : <span style={chip(C.muted, "transparent", C.line)}>{text}</span>;
}

// Later-day matches have no confirmed start yet; they stay open until one is set.
function TimeTbdTag({ text = "Time TBD" }) {
  return <span style={chip(C.muted, "transparent", C.line)}>{text}</span>;
}

// Scored outcome chip — the border hue on the card already says how you did, this
// gives the number.
function ScoreChip({ score }) {
  const map = {
    3: [C.green, "rgba(76,195,138,0.14)", "rgba(76,195,138,0.35)"],
    1: [C.goldLight, "rgba(224,118,43,0.14)", "rgba(224,118,43,0.35)"],
    0: [C.dim, "transparent", C.line],
  }[score];
  return <span style={{ ...chip(...map), fontWeight:600 }}>+{score} {score===1?"pt":"pts"}</span>;
}

// ─── TEAM BADGE ──────────────────────────────────────────────────────────────
function TeamBadge({ name, size="sm", hideName=false }) {
  const t = teamStyle(name);
  const isTBD = isTBDTeam(name);
  const sz = size === "lg" ? 52 : 36;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <div style={{
        width: sz,
        height: sz,
        borderRadius: 7,
        background: isTBD ? C.surfaceHi : (["TSM", "R8 Esports", "Shopify Rebellion", "Vitality"].includes(name) ? "#FFFFFF" : t.bg),
        border: `1px solid ${isTBD ? C.line : t.color + "66"}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flexShrink: 0,
      }}>
        {t.logo && !isTBD
          ? <>
              <img src={t.logo} alt={name} style={{ width:["TSM","R8 Esports","Shopify Rebellion"].includes(name)?"80%":"95%", height:["TSM","R8 Esports","Shopify Rebellion"].includes(name)?"80%":"95%", objectFit:"contain" }}
                onError={(e)=>{ e.target.onerror=null; e.target.style.display="none"; e.target.nextSibling.style.display="flex"; }} />
              <span style={{ display:"none", fontSize:sz*0.3, fontWeight:600, color:t.color, fontFamily:F.main, alignItems:"center", justifyContent:"center" }}>{t.abbr}</span>
            </>
          : <span style={{ fontSize:sz*0.3, fontWeight:600, color:isTBD?"rgba(255,255,255,0.2)":t.color, fontFamily:F.main }}>{isTBD?"?":t.abbr}</span>
        }
      </div>
      {!hideName&&<span style={{ fontSize:size==="lg"?18:15, fontWeight:600, color:isTBD?C.dimmer:C.white, fontFamily:F.main, letterSpacing:0.3 }}>{name||"TBD"}</span>}
    </div>
  );
}

// ─── BRACKET MATCH CARD ───────────────────────────────────────────────────────
// Short form of a match label: "UB ROUND 1 M1" → "UB R1 M1", "UB SEMI FINAL 2" → "UB SF 2".
const shortLabel = (m) => (m?.label || "")
  .replace("ROUND ", "R").replace("QUARTER FINAL", "QF").replace("SEMI FINAL", "SF");
// What an empty slot is waiting for, e.g. "Winner UB R1 M3" — read from the
// same routing table the bracket resolves with, so it can never disagree.
const slotSource = (matchId, slotNo) => {
  const feed = FEEDS[`${matchId}:${slotNo}`];
  if (!feed) return null;
  const src = DEFAULT_KICKOFF.find(x => x.id === feed.src);
  return `${feed.side === "winner" ? "Winner" : "Loser"} ${shortLabel(src)}`;
};

// Team logo on its own dark team tint; dashed square while the slot is empty.
function LogoTile({ name, size = 28, dim = false }) {
  const [imgErr, setImgErr] = useState(false);
  const tbd = isTBDTeam(name);
  const t = teamStyle(name);
  if (tbd) return <div style={{ width:size, height:size, borderRadius:size > 40 ? 10 : 6, border:`1px dashed ${C.lineStrong}`, flexShrink:0 }} />;
  return (
    <div style={{ width:size, height:size, borderRadius:size > 40 ? 10 : 6, background:t.bg, border:`1px solid ${t.color}40`,
                  display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", flexShrink:0,
                  opacity: dim ? 0.5 : 1 }}>
      {t.logo && !imgErr
        ? <img src={t.logo} style={{ width:"84%", height:"84%", objectFit:"contain" }} onError={()=>setImgErr(true)} alt="" />
        : <span style={{ fontSize:Math.round(size*0.34), fontWeight:600, color:t.color, fontFamily:F.main }}>{t.abbr}</span>}
    </div>
  );
}

function BracketTeamRow({ name, score, isWinner, isPick, hasResult, last, chip = 28, nameSize = 16, pickLabel = "Your pick", placeholder }) {
  const tbd = isTBDTeam(name);
  const lost = hasResult && !isWinner;
  return (
    <div style={{
      position:"relative", padding:"8px 12px", minHeight:44, display:"flex", alignItems:"center", justifyContent:"space-between", gap:10,
      borderTop: last ? `1px solid ${C.lineSoft}` : "none",
      background: isWinner ? "rgba(224,118,43,0.10)" : "transparent",
    }}>
      {isWinner && <span aria-hidden="true" style={{ position:"absolute", left:0, top:6, bottom:6, width:3, borderRadius:"0 3px 3px 0", background:C.gold }} />}
      <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0 }}>
        <LogoTile name={name} size={chip} dim={lost} />
        {tbd
          ? <span style={{ fontSize:13, fontFamily:F.body, color:C.dim, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{placeholder || "TBD"}</span>
          : <span style={{ fontSize:nameSize, fontWeight:600, fontFamily:F.main, textTransform:"uppercase", letterSpacing:0.2,
                           color: isWinner ? C.white : lost ? C.dim : C.white,
                           whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{name}</span>}
      </div>
      <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
        {!hasResult && isPick && (
          <span style={{ fontSize:12, fontWeight:500, fontFamily:F.body, color:C.blue, display:"inline-flex", alignItems:"center", gap:6, whiteSpace:"nowrap" }}>
            <span style={{ width:6, height:6, borderRadius:"50%", background:C.blue }} />{pickLabel}</span>
        )}
        {hasResult && (
          <span style={{ ...NUM, fontSize:24, fontWeight:700, fontStyle:"italic", fontFamily:F.main, lineHeight:1,
                         color: isWinner ? C.goldLight : C.dimmer }}>{score}</span>
        )}
      </div>
    </div>
  );
}

function BracketCard({ match, result, pred, onClick, isSelected, now, isAdmin }) {
  const t1 = match.team1, t2 = match.team2;
  const res = result;
  const score = pred && res ? calcScore(pred, res) : null;
  const [hover, setHover] = useState(false);
  const tbd = hasTBD(match);
  const locked = isLocked(match, now);
  const live = !res && !tbd && locked && now >= new Date(match.startTime).getTime();
  // Only a card you can still predict on reacts to the cursor.
  const predictable = !tbd && !res && !locked;
  const hovering = hover && predictable;

  const border =
      isSelected ? `1.5px solid ${C.gold}`
    : live       ? `1px solid ${C.orange}`
    : hovering   ? "1px solid rgba(224,118,43,0.55)"
    : score===3  ? "1px solid rgba(76,195,138,0.45)"
    : score===1  ? "1px solid rgba(224,118,43,0.35)"
    : tbd        ? `1px solid ${C.lineSoft}`
    :              `1px solid ${C.line}`;

  return (
    <div onClick={onClick} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
      role={predictable ? "button" : undefined} tabIndex={predictable ? 0 : undefined}
      aria-pressed={predictable ? isSelected : undefined}
      onKeyDown={predictable ? (e)=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); onClick(); } } : undefined}
      style={{
      background: tbd ? C.bgDeep : (isSelected || hovering) ? C.surfaceHi : C.surface,
      border,
      borderRadius:12, overflow:"hidden", width:"100%", cursor: predictable ? "pointer" : "default",
      transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}`,
    }}>
      <div style={{ padding:"0 12px", height:34, borderBottom:`1px solid ${C.lineSoft}`,
                    display:"flex", justifyContent:"space-between", alignItems:"center", gap:8 }}>
        <span style={{ fontSize:14, color: isSelected ? C.goldLight : tbd ? C.dim : C.muted, fontFamily:F.main,
                       fontWeight:600, letterSpacing:0.4, textTransform:"uppercase",
                       whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{shortLabel(match)}</span>
        {score !== null && <ScoreChip score={score} />}
        {score === null && !res && !tbd && !match.timeTbd && (
          <CountdownPill lockTime={getLockTime(match).toISOString()} now={now} startTime={match.startTime} />
        )}
        {score === null && !res && !tbd && match.timeTbd && <TimeTbdTag />}
        {score === null && !res && tbd && <span style={{ fontSize:12, color:C.dim, fontFamily:F.body }}>Best of {match.bo}</span>}
      </div>
      {isAdmin && !tbd && (
        <div style={{ fontSize:11, color:C.dim, fontFamily:"ui-monospace, monospace", padding:"4px 12px",
                      borderBottom:`1px solid ${C.lineSoft}` }}>
          {match.timeTbd ? `${match.startTime.slice(0,10)} · time TBD` : `${match.startTime} · locks ${fmtTime(getLockTime(match).toISOString())}`}
        </div>
      )}
      <BracketTeamRow name={t1} score={res?.score1} isWinner={res?.winner===t1} isPick={pred?.winner===t1} hasResult={!!res} placeholder={slotSource(match.id, 1)} />
      <BracketTeamRow name={t2} score={res?.score2} isWinner={res?.winner===t2} isPick={pred?.winner===t2} hasResult={!!res} placeholder={slotSource(match.id, 2)} last />
      {res && !isAdmin && <PredictionResultStrip pred={pred} result={res} compact />}
    </div>
  );
}

// ─── PREDICT PANEL ────────────────────────────────────────────────────────────
function PredictPanel({ match, result, pred, onPredict, onClose }) {
  const locked = isLocked(match);
  const t1TBD = isTBDTeam(match.team1), t2TBD = isTBDTeam(match.team2);
  const [s1, setS1] = useState(pred?.score1 ?? "");
  const [s2, setS2] = useState(pred?.score2 ?? "");

  useEffect(() => { setS1(pred?.score1??""); setS2(pred?.score2??""); }, [pred?.score1, pred?.score2]);

  const save = (winner, a, b) => onPredict(match.id, { winner, score1:numOrNull(a), score2:numOrNull(b) });

  // Typing the winning score is the pick — no second step. Saves without closing
  // so the loser's score can still be filled in.
  const onScore = (side, raw) => {
    const [a, b] = applyScore(match, side, raw, s1, s2);
    setS1(a); setS2(b);
    const w = impliedWinner(match, a, b);
    if (w) save(w, a, b);
  };

  // Explicit pick still works (winner-only predictions are worth a point). If it
  // contradicts a decided scoreline, flip the scores rather than storing a
  // prediction whose winner and score disagree.
  const pickWinner = (team) => {
    let a = s1, b = s2;
    const w = impliedWinner(match, a, b);
    if (w && w !== team) { [a, b] = [b, a]; setS1(a); setS2(b); }
    save(team, a, b);
    onClose();
  };

  const cap = maxWins(match);
  const liveWinner = impliedWinner(match, s1, s2) || pred?.winner || null;

  return (
    <div style={{ background:C.surfaceHi, border:`1px solid ${C.lineStrong}`, borderRadius:16, padding:20, marginTop:12, maxWidth:520 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, marginBottom:4 }}>
        <div style={{ fontSize:18, fontWeight:600, fontFamily:F.main, color:C.white, letterSpacing:0.3, textTransform:"uppercase" }}>{match.label} <span style={{ color:C.dim }}>· Best of {match.bo}</span></div>
        <button onClick={onClose} aria-label="Close" style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:6, borderRadius:8, lineHeight:0 }}><Icon name="x" size={18} /></button>
      </div>
      <div style={{ ...NUM, fontSize:14, color:C.dim, fontFamily:F.body, marginBottom:20 }}>
        {match.timeTbd ? "Start time TBD · predictions stay open until it is set" : `Starts ${fmtTime(match.startTime)} KSA · locks ${fmtTime(getLockTime(match).toISOString())}`}
      </div>

      {result ? (
        <div style={{ textAlign:"center", padding:"8px 0" }}>
          <div style={{ fontSize:13, color:C.dim, fontFamily:F.body, marginBottom:8 }}>Final result</div>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:16 }}>
            <span style={{ fontSize:16, fontWeight:600, fontFamily:F.main, color:result.winner===match.team1?C.goldLight:C.dim, textTransform:"uppercase" }}>{match.team1}</span>
            <span style={{ ...NUM, fontSize:36, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.white }}>{result.score1}–{result.score2}</span>
            <span style={{ fontSize:16, fontWeight:600, fontFamily:F.main, color:result.winner===match.team2?C.goldLight:C.dim, textTransform:"uppercase" }}>{match.team2}</span>
          </div>
          {pred && <div style={{ marginTop:8, fontSize:14, fontFamily:F.body, color:C.muted }}>Your pick: <span style={{ color:C.blue }}>{pred.winner}{pred.score1!=null?` ${pred.score1}–${pred.score2}`:""}</span></div>}
        </div>
      ) : locked ? (
        <div style={{ textAlign:"center", color:C.muted, fontFamily:F.body, fontSize:14, padding:"8px 0", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}><Icon name="lock" />Predictions are locked</div>
      ) : t1TBD || t2TBD ? (
        <div style={{ textAlign:"center", color:C.muted, fontFamily:F.body, fontSize:14, padding:"8px 0" }}>Predictions open once both teams are known</div>
      ) : (
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:8, justifyContent:"center" }}>
            <span style={{ flex:1, textAlign:"right", fontSize:16, fontWeight:600, fontFamily:F.main, textTransform:"uppercase", color:liveWinner===match.team1?C.blue:C.muted }}>{match.team1}</span>
            <input type="number" inputMode="numeric" min={0} max={cap} value={s1} onChange={e=>onScore(1, e.target.value)} placeholder="–" aria-label={`${match.team1} score`}
              style={{ ...inputStyle({ ...NUM, width:56, height:52, textAlign:"center", fontSize:26, fontWeight:600, fontFamily:F.main, borderRadius:10,
                border:`1.5px solid ${liveWinner===match.team1?C.blue:C.line}` }) }} />
            <span style={{ color:C.dim, fontSize:18 }}>:</span>
            <input type="number" inputMode="numeric" min={0} max={cap} value={s2} onChange={e=>onScore(2, e.target.value)} placeholder="–" aria-label={`${match.team2} score`}
              style={{ ...inputStyle({ ...NUM, width:56, height:52, textAlign:"center", fontSize:26, fontWeight:600, fontFamily:F.main, borderRadius:10,
                border:`1.5px solid ${liveWinner===match.team2?C.blue:C.line}` }) }} />
            <span style={{ flex:1, textAlign:"left", fontSize:16, fontWeight:600, fontFamily:F.main, textTransform:"uppercase", color:liveWinner===match.team2?C.blue:C.muted }}>{match.team2}</span>
          </div>
          <div style={{ textAlign:"center", fontSize:14, fontFamily:F.body, marginBottom:16,
                        color: impliedWinner(match, s1, s2) ? C.blue : C.dim }}>
            {impliedWinner(match, s1, s2)
              ? `${impliedWinner(match, s1, s2)} wins · saved`
              : `First to ${cap} wins the series`}
          </div>
          <div style={{ display:"flex", gap:8 }}>
            {[match.team1, match.team2].map((team)=>(
              <button key={team} onClick={()=>pickWinner(team)} aria-pressed={liveWinner===team} style={{
                flex:1, minHeight:44, padding:"10px 8px", borderRadius:10, border:`1px solid ${liveWinner===team?C.blue:C.line}`,
                cursor:"pointer", fontFamily:F.main, fontWeight:600, fontSize:15, letterSpacing:0.3, textTransform:"uppercase",
                background:liveWinner===team?C.blue:C.surface,
                color:liveWinner===team?"#06151F":C.white,
                transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}`,
              }}>
                {team} wins
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── MOMENTUM STRIP ──────────────────────────────────────────────────────────
// The brief noted nothing conveyed tournament momentum. Five day nodes with the
// current day pulsing, plus a progress line. Everything is derived from match
// data and the shared clock — no new state.
const EVENT_DAYS = [
  { iso: "2026-12-09", label: "Dec 9",  stage: "Upper Bracket R1–R2" },
  { iso: "2026-12-10", label: "Dec 10", stage: "LB R1–R2 & UB Quarter Finals" },
  { iso: "2026-12-11", label: "Dec 11", stage: "Lower Bracket R3" },
  { iso: "2026-12-12", label: "Dec 12", stage: "Semis, LB QF & UB Final" },
  { iso: "2026-12-13", label: "Dec 13", stage: "Finals Day" },
];

function MomentumStrip({ now, results, totalMatches }) {
  // Which tournament day are we on, in KSA event-day terms (late-night matches
  // count toward the day they belong to)? ksaEventDay gives MM/DD/YYYY.
  const [mm, dd, yyyy] = ksaEventDay(now).split("/");
  const todayIso    = `${yyyy}-${mm}-${dd}`;
  const beforeEvent = todayIso < EVENT_DAYS[0].iso;
  const afterEvent  = todayIso > EVENT_DAYS[EVENT_DAYS.length-1].iso;
  const currentIdx  = beforeEvent ? -1 : afterEvent ? EVENT_DAYS.length : EVENT_DAYS.findIndex(x => x.iso === todayIso);

  const decided = Object.keys(results).length;
  const stage   = currentIdx >= 0 && currentIdx < EVENT_DAYS.length ? EVENT_DAYS[currentIdx].stage : null;

  const statusLine = beforeEvent
    ? <>Starts <span style={{ color:C.white, fontWeight:500 }}>Dec 9</span> · {totalMatches} matches to predict</>
    : afterEvent
      ? <>Tournament complete · <span style={{ color:C.white, fontWeight:500 }}>{decided} of {totalMatches}</span> matches decided</>
      : <>Day {currentIdx+1} of {EVENT_DAYS.length} · <span style={{ color:C.white, fontWeight:500 }}>{stage}</span> · {decided} of {totalMatches} matches decided</>;

  const weekday = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday:"short", timeZone:"UTC" });
  return (
    <div style={{ borderBottom:`1px solid ${C.lineSoft}`, padding:"24px 20px 16px" }}>
      <div style={{ maxWidth:1440, margin:"0 auto" }}>
        <div style={{ display:"flex", gap:6, overflowX:"auto", scrollbarWidth:"none", paddingBottom:2 }}>
          {EVENT_DAYS.map((day, i) => {
            const past    = i < currentIdx;
            const current = i === currentIdx;
            return (
              <div key={day.iso} aria-current={current ? "date" : undefined}
                style={{ flex:"1 0 128px", minWidth:128, borderRadius:10, padding:"8px 12px",
                         background: current ? PLATE : past ? C.surface : "transparent",
                         border: current ? "1px solid transparent" : `1px solid ${past ? C.line : C.lineSoft}`,
                         color: current ? PLATE_INK : past ? C.muted : C.dim }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:6 }}>
                  <span style={{ ...NUM, fontSize:18, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, textTransform:"uppercase",
                                 color: current ? PLATE_INK : past ? C.muted : C.white }}>{weekday(day.iso)} {day.label.split(" ")[1]}</span>
                  {past && <span style={{ color:C.green, lineHeight:0 }}><Icon name="check" size={14} /></span>}
                  {current && <span style={{ fontSize:12, fontWeight:600, fontFamily:F.body }}>Today</span>}
                </div>
                <div style={{ fontSize:12, fontFamily:F.body, marginTop:4, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis",
                              opacity: current ? 0.8 : 1 }}>{day.stage}</div>
              </div>
            );
          })}
        </div>
        <div style={{ ...NUM, fontSize:14, fontFamily:F.body, color:C.muted, marginTop:10 }}>{statusLine}</div>
      </div>
    </div>
  );
}

// ─── BRACKET LAYOUT PRIMITIVES ───────────────────────────────────────────────
// Load-bearing geometry — do not change without reading design/tokens.md.
// A round is a flex column of N equal flex:1 slots, so card centres land at
// (2i+1)/2N of the column height. A round with half as many slots therefore
// lands exactly on each pair's midpoint, with no hard-coded card height — which
// matters because cards grow (long names wrap, admin adds a debug line).
//
// Slots must NOT use gap: a 4-slot column accumulates three gaps where its
// 2-unit connector column accumulates one, throwing the joins off by ~2.5px.
// Symmetric slot padding spaces the cards without moving a centre.
const CARD_W     = 300;
const PO_CARD_W  = 280;   // playoffs run four columns, so QF/SF are narrower
const PO_FINAL_W = 300;
const QUALIFY_W  = 104;
const HEAD_H     = 56;

function Slot({ children, pad = 7 }) {
  return <div style={{ flex:1, display:"flex", alignItems:"center", minHeight:0, padding:`${pad}px 0` }}>{children}</div>;
}

function RoundCol({ label, sub, color, w = CARD_W, children }) {
  return (
    <div style={{ flex:`0 0 ${w}px`, width:w, display:"flex", flexDirection:"column" }}>
      <div style={{ height:HEAD_H, display:"flex", flexDirection:"column", justifyContent:"flex-end", paddingBottom:12 }}>
        {label && <span style={{ fontSize:22, lineHeight:1, fontWeight:700, fontStyle:"italic", color:color||C.white, fontFamily:F.main, textTransform:"uppercase" }}>{label}</span>}
        {sub && <span style={{ ...NUM, fontSize:13, color:C.dim, fontFamily:F.body, marginTop:4 }}>{sub}</span>}
      </div>
      <div style={{ flex:1, display:"flex", flexDirection:"column" }}>{children}</div>
    </div>
  );
}

// Joins 2N slots down to N: two in-stubs at the source centres, a vertical join
// between them, one out-stub at the midpoint.
function ElbowCol({ pairs }) {
  return (
    <div style={{ flex:1, minWidth:44, display:"flex", flexDirection:"column" }}>
      <div style={{ height:HEAD_H }} />
      <div style={{ flex:1, display:"flex", flexDirection:"column" }}>
        {Array.from({ length: pairs }).map((_, i) => (
          <div key={i} style={{ flex:1, position:"relative", minHeight:0 }}>
            <div style={{ position:"absolute", left:0,     width:"50%", top:"25%", height:1, background:C.conn }} />
            <div style={{ position:"absolute", left:0,     width:"50%", top:"75%", height:1, background:C.conn }} />
            <div style={{ position:"absolute", left:"50%", width:1, top:"25%", height:"50%", background:C.conn }} />
            <div style={{ position:"absolute", left:"50%", width:"50%", top:"50%", height:1, background:C.conn }} />
          </div>
        ))}
      </div>
    </div>
  );
}

// 1:1 progression (LB round 1 → round 2, or a round → its Advance marker).
function LineCol({ count }) {
  return (
    <div style={{ flex:1, minWidth:32, display:"flex", flexDirection:"column" }}>
      <div style={{ height:HEAD_H }} />
      <div style={{ flex:1, display:"flex", flexDirection:"column" }}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} style={{ flex:1, position:"relative", minHeight:0 }}>
            <div style={{ position:"absolute", left:0, right:0, top:"50%", height:1, background:C.conn }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function BracketBanner({ text, color }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:14, margin:"0 0 8px" }}>
      <span style={{ fontSize:13, fontWeight:500, color:color||C.muted, fontFamily:F.body, flexShrink:0 }}>{text}</span>
      <div style={{ height:1, flex:1, background:C.lineSoft }} />
    </div>
  );
}

// Shows which team actually qualified, not just that the slot is done — the
// winner deserves the same visible name-propagation the loser already gets
// by dropping into the next round's card.
function QualifyTag({ team }) {
  const settled = !isTBDTeam(team);
  return (
    <div style={{ border:`1px dashed ${settled ? "rgba(224,118,43,0.4)" : C.lineSoft}`, borderRadius:4,
                  padding:"8px 10px", textAlign:"center", width:"100%",
                  background: settled ? "rgba(224,118,43,0.05)" : "transparent" }}>
      <div style={{ fontSize:10, fontWeight:600, fontFamily:F.main, color: settled ? C.gold : C.dimmer,
                    letterSpacing:0.6, textTransform:"uppercase", whiteSpace:"nowrap" }}>
        {settled ? "Qualified" : "Pending"}
      </div>
      {settled && (
        <div style={{ fontSize:11, fontWeight:600, fontFamily:F.main, color:C.goldLight, marginTop:3,
                      whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
          {team}
        </div>
      )}
    </div>
  );
}

// Directional wash so the two halves read as different zones without a new hue.
const washStyle = (grad) => ({
  background: grad, borderRadius:10, overflowX:"auto", paddingBottom:8,
});

// ─── KICK-OFF BRACKET PAGES — one 24-team double-elimination bracket ─────────
// Shown as two trees (Upper, Lower) plus a schedule list. Both trees end in the
// Grand Final card. Column order follows the official wiring in ADVANCEMENT:
// a LineCol means "winner goes straight across", an ElbowCol joins two matches.
const KO_CARD_W  = 272;
const KO_FINAL_W = 300;

// Page header: copper eyebrow, the key art's heavy italic title, one line of
// facts, and a short copper sawtooth rule — the Up Next plate's language in
// miniature so every tab opens the same way.
function PageHead({ eyebrow, title, sub, hint, right }) {
  return (
    <div style={{ display:"flex", alignItems:"flex-end", justifyContent:"space-between", gap:16, flexWrap:"wrap", marginBottom:28 }}>
      <div style={{ minWidth:0 }}>
        {eyebrow && <div style={{ fontSize:14, fontWeight:600, fontFamily:F.main, color:C.gold, letterSpacing:0.6, textTransform:"uppercase", marginBottom:6 }}>{eyebrow}</div>}
        <h2 style={{ ...PAGE_TITLE, fontSize:44 }}>{title}</h2>
        <TornEdge color={C.gold} height={6} style={{ width:88, marginTop:10 }} />
        {sub && <div style={{ ...NUM, fontSize:15, color:C.muted, fontFamily:F.body, marginTop:12, lineHeight:1.5 }}>
          {sub}{hint && <> · <span style={{ color:C.white }}>{hint}</span></>}
        </div>}
      </div>
      {right}
    </div>
  );
}

function usePickState(matches, results, now) {
  const [selected, setSelected] = useState(null);
  const selectedMatch = matches.find(m => m.id === selected);
  const toggle = (m) => { if (isPredictable(m, results[m.id], now)) setSelected(selected === m.id ? null : m.id); };
  return { selected, setSelected, selectedMatch, toggle };
}

function PickPanelSlot({ selected, selectedMatch, playerId, results, predictions, onPredict, onClose }) {
  return (
    <>
      {selected && selectedMatch && playerId && (
        <PredictPanel match={selectedMatch} result={results[selected]} pred={predictions[playerId]?.[selected]}
          onPredict={onPredict} onClose={onClose} />
      )}
      {selected && !playerId && (
        <div style={{ color:C.muted, fontFamily:F.body, fontSize:14, marginTop:12 }}>Log in as a player to predict</div>
      )}
    </>
  );
}

function GrandFinalCol({ gf, cp }) {
  return (
    <div style={{ flex:`0 0 ${KO_FINAL_W}px`, width:KO_FINAL_W, display:"flex", flexDirection:"column" }}>
      <div style={{ height:HEAD_H, display:"flex", flexDirection:"column", justifyContent:"flex-end", paddingBottom:10 }}>
        <span style={{ fontSize:22, lineHeight:1, fontWeight:700, fontStyle:"italic", color:C.goldLight, fontFamily:F.main, textTransform:"uppercase" }}>Grand Final</span>
        <span style={{ fontSize:13, color:C.dim, fontFamily:F.body, marginTop:4 }}>Dec 13 · Bo7</span>
      </div>
      <div style={{ flex:1, display:"flex", flexDirection:"column" }}>
        {gf.map(m => (
          <Slot key={m.id}><FinalCard {...cp(m)} headerLabel="Grand Final" nameSize={17} chip={28} /></Slot>
        ))}
      </div>
    </div>
  );
}

function UpperBracketPage({ matches, predictions, results, playerId, onPredict, now, isAdmin }) {
  const { selected, setSelected, selectedMatch, toggle } = usePickState(matches, results, now);
  const byRound = (r) => matches.filter(m => m.round === r);
  const cp = (m) => ({ match:m, result:results[m.id], pred:predictions[playerId]?.[m.id], onClick:()=>toggle(m), isSelected:selected===m.id, now, isAdmin });
  const col = (r, label, sub) => (
    <RoundCol label={label} sub={sub} w={KO_CARD_W}>
      {byRound(r).map(m => <Slot key={m.id} pad={6}><BracketCard {...cp(m)} /></Slot>)}
    </RoundCol>
  );

  return (
    <div>
      <PageHead eyebrow="Dec 9–12" title="Upper bracket" sub="Top 8 seeds start in Round 2 · R1, R2 and QF Bo5 · Semis and Final Bo7" hint="Tap an open match to predict" />
      <div style={washStyle("transparent")}>
        <div style={{ display:"flex", alignItems:"stretch", minWidth:1900, minHeight:900, padding:6 }}>
          {col("UBR1", "Round 1", "Dec 9 · Bo5")}
          <LineCol count={8} />
          {col("UBR2", "Round 2", "Dec 9 · Bo5")}
          <ElbowCol pairs={4} />
          {col("UBQF", "Quarter Finals", "Dec 10 · Bo5")}
          <ElbowCol pairs={2} />
          {col("UBSF", "Semi Finals", "Dec 12 · Bo7")}
          <ElbowCol pairs={1} />
          {col("UBF", "Upper Final", "Dec 12 · Bo7")}
          <LineCol count={1} />
          <GrandFinalCol gf={byRound("GF")} cp={cp} />
        </div>
      </div>

      <div style={{ fontSize:13, color:C.dim, fontFamily:F.body, margin:"16px 0 0", lineHeight:1.7, maxWidth:900 }}>
        Losers drop to the Lower Bracket: UB Round 1 → LB Round 1 (same match number) · UB Round 2 → LB Round 1 (reverse order) · UB Quarter Finals → LB Round 3 · UB Semi Finals → LB Quarter Finals (crossed) · Upper Final → LB Final
      </div>

      <PickPanelSlot selected={selected} selectedMatch={selectedMatch} playerId={playerId} results={results}
        predictions={predictions} onPredict={onPredict} onClose={()=>setSelected(null)} />
    </div>
  );
}

function LowerBracketPage({ matches, predictions, results, playerId, onPredict, now, isAdmin }) {
  const { selected, setSelected, selectedMatch, toggle } = usePickState(matches, results, now);
  const byRound = (r) => matches.filter(m => m.round === r);
  const cp = (m) => ({ match:m, result:results[m.id], pred:predictions[playerId]?.[m.id], onClick:()=>toggle(m), isSelected:selected===m.id, now, isAdmin });
  const col = (r, label, sub) => (
    <RoundCol label={label} sub={sub} w={KO_CARD_W}>
      {byRound(r).map(m => <Slot key={m.id} pad={6}><BracketCard {...cp(m)} /></Slot>)}
    </RoundCol>
  );

  return (
    <div>
      <PageHead eyebrow="Dec 10–13 · One loss and you're out" title="Lower bracket" sub="R1 and R2 Bo5 · R3 onward Bo7" hint="Tap an open match to predict" />
      <div style={washStyle("transparent")}>
        <div style={{ display:"flex", alignItems:"stretch", minWidth:2450, minHeight:900, padding:6 }}>
          {col("LBR1", "Round 1", "Dec 10 · Bo5")}
          <ElbowCol pairs={4} />
          {col("LBR2", "Round 2", "Dec 10 · Bo5")}
          <LineCol count={4} />
          {col("LBR3", "Round 3", "Dec 11 · Bo7")}
          <ElbowCol pairs={2} />
          {col("LBR4", "Round 4", "Dec 12 · Bo7")}
          <LineCol count={2} />
          {col("LBQF", "Quarter Finals", "Dec 12 · Bo7")}
          <ElbowCol pairs={1} />
          {col("LBSF", "Semi Final", "Dec 13 · Bo7")}
          <LineCol count={1} />
          {col("LBF", "Lower Final", "Dec 13 · Bo7")}
          <LineCol count={1} />
          <GrandFinalCol gf={byRound("GF")} cp={cp} />
        </div>
      </div>

      <div style={{ fontSize:13, color:C.dim, fontFamily:F.body, margin:"16px 0 0", lineHeight:1.7, maxWidth:900 }}>
        Teams dropping in: LB Round 1 ← UB Round 1 & 2 losers · LB Round 3 ← UB Quarter Final losers · LB Quarter Finals ← UB Semi Final losers · LB Final ← Upper Final loser
        <br />
        Eliminated: LB Round 1 17th–24th · LB Round 2 13th–16th · LB Round 3 9th–12th · LB Round 4 7th–8th · LB Quarter Finals 5th–6th · LB Semi Final 4th · LB Final 3rd
      </div>

      <PickPanelSlot selected={selected} selectedMatch={selectedMatch} playerId={playerId} results={results}
        predictions={predictions} onPredict={onPredict} onClose={()=>setSelected(null)} />
    </div>
  );
}

function KickoffSchedulePage({ matches, predictions, results, playerId, onPredict, now }) {
  const { selected, setSelected, selectedMatch } = usePickState(matches, results, now);
  return (
    <div>
      <PageHead eyebrow="All times KSA" title="Schedule" sub={`${matches.length} matches over five days · Dec 9 times confirmed, later times TBD`} hint="Tap an open match to predict" />
      <ScheduleView matches={matches} results={results} predictions={predictions}
        playerId={playerId} now={now} selected={selected} onSelect={setSelected} />
      <PickPanelSlot selected={selected} selectedMatch={selectedMatch} playerId={playerId} results={results}
        predictions={predictions} onPredict={onPredict} onClose={()=>setSelected(null)} />
    </div>
  );
}

// ─── SCHEDULE VIEW — a timeline, not a stack of cards ────────────────────────
function ScheduleTeamLine({ name, score, won, lost, isPick, placeholder }) {
  const tbd = isTBDTeam(name);
  return (
    <div style={{ display:"flex", alignItems:"center", gap:10, minWidth:0, height:32 }}>
      <LogoTile name={name} size={26} dim={lost} />
      <span style={{ flex:1, minWidth:0, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis",
                     ...(tbd
                       ? { fontSize:13, fontFamily:F.body, color:C.dim }
                       : { fontSize:17, fontWeight:600, fontFamily:F.main, textTransform:"uppercase", letterSpacing:0.2, color: lost ? C.dim : C.white }) }}>
        {tbd ? (placeholder || "TBD") : name}
      </span>
      {isPick && score == null && <span title="Your pick" style={{ width:7, height:7, borderRadius:"50%", background:C.blue, flexShrink:0 }} />}
      {score != null && <span style={{ ...NUM, fontSize:22, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color: won ? C.goldLight : C.dimmer }}>{score}</span>}
    </div>
  );
}

function PredictionResultStrip({ pred, result, compact=false }) {
  const points = calcScore(pred, result);
  const color = points === 3 ? C.green : points === 1 ? C.goldLight : C.muted;
  const verdict = !pred ? "No pick" : points === 3 ? "Exact score" : points === 1 ? "Correct winner" : "Wrong pick";
  const prediction = !pred
    ? "No prediction"
    : pred.score1 != null && pred.score2 != null
      ? `${pred.score1}–${pred.score2} · ${pred.winner}`
      : pred.winner;

  if (compact) {
    const compactPrediction = !pred
      ? "No prediction"
      : pred.score1 != null && pred.score2 != null
        ? `${pred.score1}–${pred.score2} · ${teamStyle(pred.winner).abbr}`
        : teamStyle(pred.winner).abbr;
    return (
      <div style={{ padding:"8px 12px", borderTop:`1px solid ${C.lineSoft}`, background:"rgba(0,0,0,0.14)", fontFamily:F.body }}>
        <div style={{ display:"flex", justifyContent:"space-between", gap:8, fontSize:12, color:C.dim }}>
          <span>Prediction <b style={{ ...NUM, color:pred ? C.white : C.dimmer, marginLeft:3 }}>{compactPrediction}</b></span>
          <span>Final <b style={{ ...NUM, color:C.white, marginLeft:3 }}>{result.score1}–{result.score2}</b></span>
        </div>
        <div style={{ ...NUM, marginTop:4, color, fontSize:12, fontWeight:600 }}>
          +{points} pts · {verdict}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display:"flex", alignItems:"center", gap:"7px 14px", flexWrap:"wrap", marginTop:10,
                  paddingTop:8, borderTop:`1px solid ${C.lineSoft}`, fontFamily:F.body }}>
      <div style={{ fontSize:13, color:C.dim }}>
        Your prediction <span style={{ ...NUM, color:pred ? C.white : C.dimmer, fontWeight:600, marginLeft:5 }}>{prediction}</span>
      </div>
      <div style={{ fontSize:13, color:C.dim }}>
        Final <span style={{ ...NUM, color:C.white, fontWeight:600, marginLeft:5 }}>{result.score1}–{result.score2} · {result.winner}</span>
      </div>
      <div style={{ ...NUM, marginLeft:"auto", padding:"2px 8px", borderRadius:6,
                    background:points === 3 ? "rgba(76,195,138,0.10)" : points === 1 ? "rgba(224,118,43,0.10)" : "rgba(255,255,255,0.04)",
                    border:`1px solid ${points === 3 ? "rgba(76,195,138,0.25)" : points === 1 ? "rgba(224,118,43,0.25)" : C.lineSoft}`,
                    color, fontSize:12, fontWeight:600, whiteSpace:"nowrap" }}>
        +{points} pts · {verdict}
      </div>
    </div>
  );
}

function ScheduleView({ matches, results, predictions, playerId, now, selected, onSelect }) {
  const fmtHour = (iso) => new Date(iso).toLocaleTimeString("en-US", { timeZone:"Asia/Riyadh", hour:"2-digit", minute:"2-digit", hour12:false });

  // Grouped by event day (late-night KSA matches stay with the day they belong
  // to), the same rule Up Next and the day strip use.
  const sorted = [...matches].sort((a,b) => new Date(a.startTime) - new Date(b.startTime));
  const days = [];
  sorted.forEach(m => {
    const d = ksaEventDay(m.startTime);
    const last = days[days.length-1];
    if (!last || last.key !== d) days.push({ key:d, matches:[m] }); else last.matches.push(m);
  });
  const dayInfo = (key) => {
    const [mm, dd, yyyy] = key.split("/");
    const iso = `${yyyy}-${mm}-${dd}`;
    const ev = EVENT_DAYS.find(x => x.iso === iso);
    const name = new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { weekday:"long", month:"short", day:"numeric", timeZone:"UTC" });
    return { name, stage: ev?.stage, n: ev ? EVENT_DAYS.indexOf(ev) + 1 : null };
  };

  return (
    <div>
      {days.map(d => {
        const info = dayInfo(d.key);
        const decided = d.matches.filter(m => results[m.id]).length;
        return (
        <section key={d.key} style={{ marginBottom:40 }}>
          <div style={{ display:"flex", alignItems:"flex-end", justifyContent:"space-between", gap:12, flexWrap:"wrap", marginBottom:14,
                        paddingBottom:12, borderBottom:`1px solid ${C.line}` }}>
            <div>
              {info.n && <div style={{ fontSize:14, fontWeight:600, fontFamily:F.main, color:C.gold, letterSpacing:0.6, textTransform:"uppercase" }}>Day {info.n}{info.stage ? ` · ${info.stage}` : ""}</div>}
              <div style={{ fontSize:30, lineHeight:1, fontWeight:700, fontStyle:"italic", color:C.white, fontFamily:F.main, textTransform:"uppercase", marginTop:4 }}>{info.name}</div>
            </div>
            <span style={{ ...NUM, fontSize:14, color:C.dim, fontFamily:F.body }}>
              {d.matches.length} matches{decided ? ` · ${decided} played` : ""}{d.matches.every(m=>m.timeTbd) ? " · times TBD" : ""}
            </span>
          </div>

          <div style={{ display:"grid", gap:10, gridTemplateColumns:"repeat(auto-fill, minmax(min(100%, 420px), 1fr))" }}>
          {d.matches.map(m => {
            const res    = results[m.id];
            const pred   = playerId ? predictions[playerId]?.[m.id] : null;
            const locked = isLocked(m, now);
            const live   = !m.timeTbd && !res && locked && now >= new Date(m.startTime).getTime();
            const msLeft = getLockTime(m).getTime() - now;
            const urgent = !locked && msLeft < 3600000;
            const isSel  = selected === m.id;
            const open   = isPredictable(m, res, now);

            const statusWord  = res ? "Final" : m.timeTbd ? "Open" : live ? "Live" : locked ? "Locked" : urgent ? "Locking soon" : "Upcoming";
            const statusColor = res ? C.green : live ? C.orange : urgent ? C.red : C.dim;

            return (
              <div key={m.id}
                onClick={()=>{ if(open) onSelect(isSel ? null : m.id); }}
                role={open ? "button" : undefined} tabIndex={open ? 0 : undefined} aria-pressed={open ? isSel : undefined}
                onKeyDown={(e)=>{ if((e.key==="Enter"||e.key===" ") && open){ e.preventDefault(); onSelect(isSel ? null : m.id); } }}
                style={{ display:"flex", borderRadius:12, overflow:"hidden", cursor: open ? "pointer" : "default",
                         background: isSel ? C.surfaceHi : C.surface,
                         border: `${isSel ? 1.5 : 1}px solid ${isSel ? C.gold : live ? C.orange : C.line}`,
                         transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}` }}>
                {/* time block */}
                <div style={{ width:88, flexShrink:0, padding:"12px 0", textAlign:"center", background:C.bgDeep,
                              borderRight:`1px solid ${C.lineSoft}`, display:"flex", flexDirection:"column", justifyContent:"center" }}>
                  <div style={{ ...NUM, fontSize:24, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color: live ? C.orange : C.white }}>
                    {m.timeTbd ? "TBD" : fmtHour(m.startTime)}
                  </div>
                  <div style={{ fontSize:12, fontWeight:500, fontFamily:F.body, color:statusColor, marginTop:6 }}>{statusWord}</div>
                </div>
                <div style={{ flex:1, minWidth:0, padding:"10px 14px" }}>
                  <div style={{ display:"flex", justifyContent:"space-between", gap:8, marginBottom:4 }}>
                    <span style={{ fontSize:13, fontFamily:F.main, fontWeight:600, letterSpacing:0.4, textTransform:"uppercase", color: isSel ? C.goldLight : C.muted }}>
                      {shortLabel(m)}
                    </span>
                    <span style={{ fontSize:12, fontFamily:F.body, color:C.dim }}>Bo{m.bo||5}</span>
                  </div>
                  <ScheduleTeamLine name={m.team1} score={res?.score1} won={res?.winner===m.team1} lost={!!res && res.winner!==m.team1}
                    isPick={pred?.winner===m.team1} placeholder={slotSource(m.id, 1)} />
                  <ScheduleTeamLine name={m.team2} score={res?.score2} won={res?.winner===m.team2} lost={!!res && res.winner!==m.team2}
                    isPick={pred?.winner===m.team2} placeholder={slotSource(m.id, 2)} />
                  {res && playerId && <PredictionResultStrip pred={pred} result={res} />}
                </div>
              </div>
            );
          })}
          </div>
        </section>
        );
      })}
    </div>
  );
}

// ─── GRAND FINAL CARD ────────────────────────────────────────────────────────
// One of the three rich moments: the terminal match wears the event's copper
// on its header band, everything below stays graphite.
function FinalCard({ match, result, pred, onClick, isSelected, now, isAdmin, headerLabel, nameSize, chip }) {
  const res = result;
  const score = pred && res ? calcScore(pred, res) : null;
  const tbd = hasTBD(match);
  const clickable = !tbd && !!onClick;
  return (
    <div onClick={onClick} role={clickable ? "button" : undefined} tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e)=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); onClick(); } } : undefined}
      style={{
      background: C.surfaceHi,
      border:`1px solid ${isSelected ? C.goldLight : "rgba(224,118,43,0.45)"}`,
      borderRadius:12, overflow:"hidden", width:"100%", cursor: clickable ? "pointer" : "default",
      transition:`border-color 0.15s ${EASE}`,
    }}>
      <div style={{ padding:"8px 14px", background:PLATE, color:PLATE_INK,
                    display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, minHeight:40 }}>
        <span style={{ fontSize:17, fontWeight:700, fontStyle:"italic", fontFamily:F.main, textTransform:"uppercase" }}>
          {headerLabel}
        </span>
        {score !== null && <span style={{ ...NUM, fontSize:13, fontWeight:600, fontFamily:F.body }}>+{score} {score===1?"pt":"pts"}</span>}
        {score === null && !res && !tbd && match.timeTbd && (
          <span style={{ fontSize:13, fontWeight:500, fontFamily:F.body, opacity:0.75 }}>Time TBD</span>
        )}
      </div>
      {score === null && !res && !tbd && !match.timeTbd && (
        <div style={{ padding:"8px 14px 0" }}><CountdownPill lockTime={getLockTime(match).toISOString()} now={now} startTime={match.startTime} /></div>
      )}
      <div style={{ padding:"4px 0" }}>
        <BracketTeamRow name={match.team1} score={res?.score1} isWinner={res?.winner===match.team1}
          isPick={pred?.winner===match.team1} hasResult={!!res} chip={chip} nameSize={nameSize} placeholder={slotSource(match.id, 1)} />
        <BracketTeamRow name={match.team2} score={res?.score2} isWinner={res?.winner===match.team2}
          isPick={pred?.winner===match.team2} hasResult={!!res} chip={chip} nameSize={nameSize} placeholder={slotSource(match.id, 2)} last />
      </div>
      {res && !isAdmin && <PredictionResultStrip pred={pred} result={res} compact />}
    </div>
  );
}

// ─── MATCH CARD (Group Stage) ─────────────────────────────────────────────────
function MatchCard({ match, playerId, predictions, results, onPredict, onSetResult, isAdmin, readOnly, now }) {
  const pred   = predictions[playerId]?.[match.id];
  const result = results[match.id];
  const locked = isLocked(match, now);
  const tbd    = hasTBD(match);
  const score  = (pred && result) ? calcScore(pred, result) : null;
  const [s1,  setS1]  = useState(pred?.score1??"");
  const [s2,  setS2]  = useState(pred?.score2??"");
  const [as1, setAs1] = useState(result?.score1??"");
  const [as2, setAs2] = useState(result?.score2??"");
  const [hovered, setHovered] = useState(false);

  useEffect(()=>{ setS1(pred?.score1??""); setS2(pred?.score2??""); },[pred?.score1,pred?.score2]);
  useEffect(()=>{ setAs1(result?.score1??""); setAs2(result?.score2??""); },[result?.score1,result?.score2]);

  const cap = maxWins(match);

  // Reaching the winning score is the pick — same rule as the bracket panel.
  const onScore = (side, raw) => {
    const [a, b] = applyScore(match, side, raw, s1, s2);
    setS1(a); setS2(b);
    const w = impliedWinner(match, a, b);
    if (w) onPredict(match.id, { winner:w, score1:numOrNull(a), score2:numOrNull(b) });
  };
  const submitPred = (winner) => {
    let a = s1, b = s2;
    const w = impliedWinner(match, a, b);
    if (w && w !== winner) { [a, b] = [b, a]; setS1(a); setS2(b); }
    onPredict(match.id, { winner, score1:numOrNull(a), score2:numOrNull(b) });
  };

  // Admin result entry obeys the same series length, so an impossible scoreline
  // like a 5–2 Bo5 can't be recorded.
  const onAdminScore = (side, raw) => {
    const [a, b] = applyScore(match, side, raw, as1, as2);
    setAs1(a); setAs2(b);
  };
  const submitResult=()=>{ const n1=parseInt(as1),n2=parseInt(as2); if(isNaN(n1)||isNaN(n2)||n1===n2)return; onSetResult(match.id,{winner:n1>n2?match.team1:match.team2,score1:n1,score2:n2}); };

  const liveWinner = impliedWinner(match, s1, s2) || pred?.winner || null;

  const borderColor = score===3 ? "rgba(76,195,138,0.4)" : score===1 ? "rgba(224,118,43,0.4)" : hovered && !result ? C.lineStrong : C.line;

  return (
    <div
      onMouseEnter={()=>setHovered(true)}
      onMouseLeave={()=>setHovered(false)}
      style={{ background:C.surface, border:`1px solid ${borderColor}`, borderRadius:12, padding:16, position:"relative", transition:`border-color 0.15s ${EASE}` }}
    >
      {/* Score badge / countdown pill */}
      {score!==null&&<div style={{ position:"absolute",top:12,right:12 }}><ScoreChip score={score} /></div>}
      {score===null&&!result&&!isAdmin&&!readOnly&&!tbd&&!match.timeTbd&&<div style={{ position:"absolute",top:12,right:12 }}><CountdownPill lockTime={getLockTime(match).toISOString()} now={now} startTime={match.startTime} /></div>}

      {/* Match info */}
      <div style={{ ...NUM,fontSize:13,color:C.dim,marginBottom:8,fontFamily:F.body,paddingRight:120 }}>
        <span style={{ fontFamily:F.main,fontWeight:600,fontSize:14,color:C.muted,textTransform:"uppercase",letterSpacing:0.3 }}>{match.label}</span> · Bo{match.bo||5} · {match.timeTbd ? "Time TBD, open for predictions" : `Starts ${fmtTime(match.startTime)} KSA · locks ${fmtTime(getLockTime(match).toISOString())}`}
      </div>
      {isAdmin&&<div style={{ fontSize:11,color:C.dim,fontFamily:"ui-monospace, monospace",marginBottom:8 }}>{match.timeTbd ? `Date anchor: ${match.startTime.slice(0,10)} · time TBD` : `UTC: ${match.startTime}`}</div>}

      {/* Teams row */}
      <div style={{ display:"flex",alignItems:"center",gap:8 }}>
        <div style={{ flex:1 }}><TeamBadge name={match.team1} /></div>
        {result?(
          <div style={{ ...NUM,display:"flex",alignItems:"center",gap:6,background:C.bgDeep,border:`1px solid ${C.lineSoft}`,borderRadius:8,padding:"4px 14px",flexShrink:0 }}>
            <span style={{ fontSize:24,fontWeight:600,fontFamily:F.main,color:result.winner===match.team1?C.goldLight:C.dim }}>{result.score1}</span>
            <span style={{ color:C.dimmer }}>:</span>
            <span style={{ fontSize:24,fontWeight:600,fontFamily:F.main,color:result.winner===match.team2?C.goldLight:C.dim }}>{result.score2}</span>
          </div>
        ):(
          <div style={{ display:"flex",alignItems:"center",gap:4,flexShrink:0 }}>
            {!locked&&playerId&&!readOnly&&!tbd?(
              <>
                <input type="number" min={0} max={cap} value={s1} onChange={e=>onScore(1, e.target.value)} placeholder="–"
                  style={{ ...inputStyle({ ...NUM, width:38, textAlign:"center", fontSize:16, fontWeight:600, padding:"4px 0",
                    border:`1px solid ${liveWinner===match.team1?C.blue:C.line}` }) }} />
                <span style={{ color:"rgba(255,255,255,0.08)" }}>:</span>
                <input type="number" min={0} max={cap} value={s2} onChange={e=>onScore(2, e.target.value)} placeholder="–"
                  style={{ ...inputStyle({ ...NUM, width:38, textAlign:"center", fontSize:16, fontWeight:600, padding:"4px 0",
                    border:`1px solid ${liveWinner===match.team2?C.blue:C.line}` }) }} />
              </>
            ):(
              <span style={{ color:C.dim,fontFamily:F.body,fontSize:13,padding:"0 8px" }}>vs</span>
            )}
          </div>
        )}
        <div style={{ flex:1,display:"flex",justifyContent:"flex-end" }}><TeamBadge name={match.team2} /></div>
      </div>

      {/* TBD note */}
      {tbd&&!result&&(
        <div style={{ marginTop:8,fontSize:13,color:C.dim,fontFamily:F.body }}>
          Predictions open once both teams are known
        </div>
      )}

      {/* Win buttons */}
      {!locked&&!result&&playerId&&!readOnly&&!tbd&&(
        <div style={{ display:"flex",gap:6,marginTop:10 }}>
          {[match.team1, match.team2].map((team)=>(
            <button key={team} onClick={()=>submitPred(team)} style={{
              flex:1, minHeight:40, padding:"8px 0", borderRadius:8, cursor:"pointer", fontFamily:F.main, fontWeight:600, fontSize:14, letterSpacing:0.3, textTransform:"uppercase", transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}`,
              background:liveWinner===team?C.blue:C.surfaceHi,
              border:`1px solid ${liveWinner===team?C.blue:C.line}`,
              color:liveWinner===team?"#06151F":C.white,
            }}>{team} wins</button>
          ))}
        </div>
      )}

      {pred&&!result&&!readOnly&&(
        <div style={{ marginTop:8,fontSize:13,color:C.dim,fontFamily:F.body }}>
          Your pick: <span style={{ color:C.blue }}>{pred.winner}{pred.score1!=null?` (${pred.score1}–${pred.score2})`:""}</span>
        </div>
      )}

      {readOnly&&pred&&(
        <div style={{ marginTop:10,display:"flex",alignItems:"center",gap:8 }}>
          <div style={{ fontSize:13,color:C.dim,fontFamily:F.body }}>Prediction</div>
          <div style={{ background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.08)",borderRadius:6,padding:"3px 10px",fontSize:12,fontFamily:F.main,fontWeight:600,
            color:result?(calcScore(pred,result)===3?C.green:calcScore(pred,result)===1?C.goldLight:C.dim):C.muted }}>
            {pred.winner}{pred.score1!=null?` · ${pred.score1}–${pred.score2}`:""}
          </div>
          {result&&<div style={{ fontSize:13,fontFamily:F.body,color:C.dim }}>{calcScore(pred,result)===3?"Exact score":calcScore(pred,result)===1?"Correct winner":"Wrong pick"}</div>}
        </div>
      )}

      {/* Admin result setter */}
      {isAdmin&&!tbd&&(
        <div style={{ marginTop:10,paddingTop:10,borderTop:"1px solid rgba(255,255,255,0.06)",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap" }}>
          <span style={{ fontSize:13,color:C.muted,fontFamily:F.body,display:"inline-flex",alignItems:"center",gap:6 }}>{result?<><Icon name="pencil" size={14} />Edit result</>:"Set result"}</span>
          <input type="number" min={0} max={cap} value={as1} onChange={e=>onAdminScore(1, e.target.value)} placeholder="T1"
            style={{ ...inputStyle({ width:42, fontSize:13, padding:"4px 6px", border:`1px solid ${result?"rgba(224,118,43,0.4)":"rgba(255,255,255,0.1)"}` }) }} />
          <span style={{ color:"rgba(255,255,255,0.1)" }}>–</span>
          <input type="number" min={0} max={cap} value={as2} onChange={e=>onAdminScore(2, e.target.value)} placeholder="T2"
            style={{ ...inputStyle({ width:42, fontSize:13, padding:"4px 6px", border:`1px solid ${result?"rgba(224,118,43,0.4)":"rgba(255,255,255,0.1)"}` }) }} />
          <button onClick={submitResult} style={BTN.primarySm}>{result?"Update":"Save"}</button>
          {result&&<button onClick={()=>onSetResult(match.id,null)} style={BTN.dangerSm}>Clear</button>}
        </div>
      )}
    </div>
  );
}

// ─── BONUS POINTS PANEL ───────────────────────────────────────────────────────
function BonusPointsPanel({ players, bonusPoints, onAdd, onDelete }) {
  const [sel,    setSel]    = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error,  setError]  = useState("");
  const getBonusTotal = (pid) => bonusPoints.filter(b=>b.player_id===pid).reduce((t,b)=>t+b.amount,0);
  const handleAdd = () => {
    const amt=parseInt(amount);
    if (!sel){setError("Select a player");return;}
    if (isNaN(amt)||amt===0){setError("Enter a non-zero number");return;}
    onAdd(sel,amt,reason.trim()); setAmount(""); setReason(""); setError("");
  };
  return (
    <div>
      <h3 style={SECTION_TITLE}>Bonus and penalty points</h3>
      <div style={{ fontSize:14,color:C.dim,fontFamily:F.body,marginBottom:16 }}>Use a negative number to deduct points, for example -5.</div>
      <div style={{ background:C.surface,border:"1px solid rgba(255,255,255,0.08)",borderRadius:12,padding:"16px 18px",marginBottom:20 }}>
        <div style={{ display:"flex",gap:8,flexWrap:"wrap",alignItems:"flex-end" }}>
          <div style={{ flex:1,minWidth:130 }}>
            <div style={FIELD_LABEL}>Player</div>
            <select value={sel} onChange={e=>setSel(e.target.value)}
              style={{ ...inputStyle({ width:"100%", padding:"9px 10px", fontSize:13, cursor:"pointer", appearance:"none" }) }}>
              <option value="">Select a player</option>
              {players.map(p=><option key={p.id} value={p.id}>{p.nickname}</option>)}
            </select>
          </div>
          <div style={{ width:90 }}>
            <div style={FIELD_LABEL}>Points</div>
            <input type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="+5 or -3"
              style={{ ...inputStyle({ width:"100%", padding:"9px 10px", fontSize:14, fontWeight:600, boxSizing:"border-box", color:parseInt(amount)<0?C.red:parseInt(amount)>0?C.green:C.white }) }} />
          </div>
          <div style={{ flex:2,minWidth:150 }}>
            <div style={FIELD_LABEL}>Reason (optional)</div>
            <input value={reason} onChange={e=>setReason(e.target.value)} placeholder="e.g. Tiebreaker bonus" onKeyDown={e=>e.key==="Enter"&&handleAdd()}
              style={{ ...inputStyle({ width:"100%", padding:"9px 10px", fontSize:13, boxSizing:"border-box" }) }} />
          </div>
          <button onClick={handleAdd} style={BTN.primary}>Add</button>
        </div>
        {error&&<div style={{ color:C.red,fontSize:11,fontFamily:F.main,marginTop:8,letterSpacing:1 }}><Icon name="alert" size={14} /> {error}</div>}
      </div>
      {players.map(p=>{
        const myBonus=bonusPoints.filter(b=>b.player_id===p.id); const total=getBonusTotal(p.id);
        if(myBonus.length===0)return null;
        return (
          <div key={p.id} style={{ background:C.surface,border:"1px solid rgba(255,255,255,0.08)",borderRadius:12,padding:"14px 16px",marginBottom:10 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10 }}>
              <div style={{ fontSize:13,fontWeight:600,fontFamily:F.main,color:C.white }}>{p.nickname}</div>
              <div style={{ fontSize:13,fontWeight:600,fontFamily:F.main,color:total>0?C.green:total<0?C.red:C.muted }}>{total>0?"+":""}{total} bonus pts</div>
            </div>
            {myBonus.map(b=>(
              <div key={b.id} style={{ display:"flex",alignItems:"center",gap:10,paddingTop:6,borderTop:"1px solid rgba(255,255,255,0.05)" }}>
                <div style={{ fontSize:14,fontWeight:600,fontFamily:F.main,width:42,textAlign:"center",color:b.amount>0?C.green:C.red }}>{b.amount>0?"+":""}{b.amount}</div>
                <div style={{ flex:1,fontSize:12,color:C.muted,fontFamily:F.body }}>{b.reason||<span style={{ color:C.dim,fontStyle:"italic" }}>No reason</span>}</div>
                <button onClick={()=>onDelete(b.id)} aria-label="Delete adjustment" style={{ ...BTN.dangerSm, padding:"4px 6px", lineHeight:0 }}><Icon name="x" size={14} /></button>
              </div>
            ))}
          </div>
        );
      })}
      {bonusPoints.length===0&&<div style={{ textAlign:"center",color:C.dim,padding:32,fontFamily:F.body,fontSize:14 }}>No adjustments yet</div>}
    </div>
  );
}

// ─── BRACKET TEAM EDITOR (Admin) — group-stage progression + playoffs ────────
function BracketEditor({ matches, results, onUpdateTeams, onSaved }) {
  const [teams, setTeams] = useState(() => {
    const map = {};
    matches.forEach(m => { map[m.id] = { team1: m.team1, team2: m.team2 }; });
    return map;
  });
  useEffect(() => {
    const map = {};
    matches.forEach(m => { map[m.id] = { team1: m.team1, team2: m.team2 }; });
    setTeams(map);
  }, [matches.map(m=>m.team1+m.team2).join()]);

  const save = async () => {
    for (const m of matches) {
      const t = teams[m.id];
      // Fully auto-filled slots are re-derived from results on every render, so
      // storing an override for them would only add a row that never applies.
      if (autoFilledBy(m.id, 1, results||{}) && autoFilledBy(m.id, 2, results||{})) continue;
      if (t.team1 !== m.team1 || t.team2 !== m.team2) {
        await onUpdateTeams(m.id, t.team1||"TBD", t.team2||"TBD");
      }
    }
    onSaved?.();
  };

  const sectionOf = matchStageLabel;
  const rows = matches.map((m, i) => ({ m, header: i === 0 || sectionOf(m) !== sectionOf(matches[i-1]) ? sectionOf(m) : null }));

  return (
    <div>
      <h3 style={SECTION_TITLE}>Bracket team names</h3>
      <div style={{ fontSize:14,color:C.dim,fontFamily:F.body,marginBottom:16,lineHeight:1.5 }}>
        Fill in team names as the bracket progresses (start typing for suggestions). Leave a slot as TBD until it is decided, then save.
      </div>
      <datalist id="ewc-teams">
        {Object.keys(TEAMS).map(t=><option key={t} value={t} />)}
        <option value="TBD" />
      </datalist>
      {rows.map(({m, header})=>{
        return (
        <div key={m.id}>
          {header&&(
            <div style={{ display:"flex",alignItems:"center",gap:10,margin:"18px 0 10px" }}>
              <span style={{ fontSize:16,fontWeight:600,color:C.white,fontFamily:F.main,letterSpacing:0.3,textTransform:"uppercase",flexShrink:0 }}>{header}</span>
              <div style={{ height:1,flex:1,background:C.lineSoft }} />
            </div>
          )}
          {(() => {
            const auto1 = autoFilledBy(m.id, 1, results||{});
            const auto2 = autoFilledBy(m.id, 2, results||{});
            const srcLabel = (a) => {
              const src = matches.find(x => x.id === a.src);
              return `${a.side} of ${src ? src.label : a.src}`;
            };
            const field = (n, auto) => (
              <input value={teams[m.id]?.[`team${n}`]||""} readOnly={!!auto}
                title={auto ? `Set automatically — ${srcLabel(auto)}` : undefined}
                onChange={e=>{ if(auto) return; setTeams(t=>({...t,[m.id]:{...t[m.id],[`team${n}`]:e.target.value}})); }}
                placeholder={`Team ${n} (or TBD)`} list={auto?undefined:"ewc-teams"}
                style={{ ...inputStyle({ flex:1, minWidth:140, padding:"8px 12px", fontSize:13,
                  background: auto ? C.surfaceHi : C.bgDeep,
                  border: `1px solid ${auto ? C.lineSoft : C.line}`,
                  color: auto ? C.muted : C.white,
                  cursor: auto ? "not-allowed" : "text" }) }} />
            );
            return (
              <div style={{ background:C.surface,border:`1px solid ${C.line}`,borderRadius:12,padding:"12px 16px",marginBottom:8 }}>
                <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap" }}>
                  <span style={{ ...NUM,fontSize:13,color:C.dim,fontFamily:F.body }}><span style={{ fontFamily:F.main,fontWeight:600,fontSize:14,color:C.muted,textTransform:"uppercase",letterSpacing:0.3 }}>{m.label}</span> · {fmtMatchTime(m)}</span>
                  {(auto1||auto2) && (
                    <span style={chip(C.muted, "transparent", C.line)}>
                      {auto1&&auto2 ? "Filled from results" : "One slot from results"}
                    </span>
                  )}
                </div>
                <div style={{ display:"flex",gap:8,alignItems:"center",flexWrap:"wrap" }}>
                  {field(1, auto1)}
                  <span style={{ color:C.dim,fontFamily:F.body,fontSize:13 }}>vs</span>
                  {field(2, auto2)}
                </div>
                {(auto1||auto2) && (
                  <div style={{ fontSize:11,color:C.dim,fontFamily:F.body,marginTop:8 }}>
                    Change the feeding match's result to change this.
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        );
      })}
      <button onClick={save} style={{ ...BTN.primary, width:"100%", height:44, marginTop:8 }}>
        Save all team names
      </button>
    </div>
  );
}

// ─── LOGIN ────────────────────────────────────────────────────────────────────
const NICK_RE = /^[a-zA-Z0-9_]{3,20}$/;

const pwStrength = (pw) => {
  if (!pw || pw.length < 8) return { label:"Weak",   color:C.red,     pct:"33%" };
  const complex = /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9!@#$%^&*_\-]/.test(pw);
  if (pw.length >= 12 && complex)  return { label:"Strong", color:C.green,   pct:"100%" };
  return                                  { label:"Medium", color:C.gold, pct:"66%" };
};

function FieldErr({ msg }) {
  if (!msg) return null;
  return <div style={{ color:C.red, fontSize:12, fontFamily:F.body, marginTop:6, display:"flex", alignItems:"center", gap:6 }}><Icon name="alert" size={14} />{msg}</div>;
}

function PwToggle({ show, onToggle }) {
  return (
    <button type="button" onClick={onToggle} aria-label={show ? "Hide password" : "Show password"} style={{ position:"absolute", right:8, top:"50%", transform:"translateY(-50%)", background:"none", border:"none", color:C.dim, cursor:"pointer", padding:4, lineHeight:0, borderRadius:6 }}>
      <Icon name={show ? "eyeOff" : "eye"} size={18} />
    </button>
  );
}

// Admin login: compare entered password hash against adminHash from Supabase app_settings
function LoginScreen({ players, onLogin, onAdminLogin, adminHash }) {
  const [tab, setTab] = useState("register");

  // ── Register state ──
  const [regUser,      setRegUser]      = useState("");
  const [regPass,      setRegPass]      = useState("");
  const [regConfirm,   setRegConfirm]   = useState("");
  const [regShowP,     setRegShowP]     = useState(false);
  const [regShowC,     setRegShowC]     = useState(false);
  const [regGroup,     setRegGroup]     = useState(false);
  const [regGCode,     setRegGCode]     = useState("");
  const [regGPass,     setRegGPass]     = useState("");
  const [avail,        setAvail]        = useState(null); // null|"checking"|"available"|"taken"
  const [regErrs,      setRegErrs]      = useState({});
  const [regLoading,   setRegLoading]   = useState(false);
  const [regMsg,       setRegMsg]       = useState(null); // {ok, text}

  // ── Login state ──
  const [loginUser,    setLoginUser]    = useState("");
  const [loginPass,    setLoginPass]    = useState("");
  const [loginShowP,   setLoginShowP]   = useState(false);
  const [loginErr,     setLoginErr]     = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // ── Admin state ──
  const [adminPass,    setAdminPass]    = useState("");
  const [adminShowP,   setAdminShowP]   = useState(false);
  const [adminErr,     setAdminErr]     = useState("");

  // ── Debounced availability check ──
  useEffect(() => {
    if (!NICK_RE.test(regUser.trim())) { setAvail(null); return; }
    setAvail("checking");
    const t = setTimeout(async () => {
      const { data } = await supabase.from("players").select("id").ilike("nickname", regUser.trim()).limit(1);
      setAvail(data?.length ? "taken" : "available");
    }, 500);
    return () => clearTimeout(t);
  }, [regUser]);

  // ── Rate limit (3 attempts per 10 min) ──
  const RL_KEY = "rlcs_reg_attempts";
  const [rlCountdown, setRlCountdown] = useState(0);

  const getRlData = () => {
    try { return JSON.parse(localStorage.getItem(RL_KEY) || "null"); } catch { return null; }
  };
  const checkRateLimit = () => {
    const now = Date.now();
    const d = getRlData();
    if (!d || now - d.firstAttempt >= 600000) return null;
    if (d.count >= 3) {
      const secsLeft = Math.ceil((d.firstAttempt + 600000 - now) / 1000);
      return secsLeft > 0 ? secsLeft : null;
    }
    return null;
  };
  const recordAttempt = () => {
    const now = Date.now();
    const d = getRlData();
    if (!d || now - d.firstAttempt >= 600000) {
      localStorage.setItem(RL_KEY, JSON.stringify({ count:1, firstAttempt:now }));
    } else {
      localStorage.setItem(RL_KEY, JSON.stringify({ count:d.count+1, firstAttempt:d.firstAttempt }));
    }
  };
  const resetAttempts = () => localStorage.removeItem(RL_KEY);

  // Live countdown timer
  useEffect(() => {
    const secs = checkRateLimit();
    if (!secs) { setRlCountdown(0); return; }
    setRlCountdown(secs);
    const iv = setInterval(() => {
      const s = checkRateLimit();
      if (!s) { setRlCountdown(0); clearInterval(iv); }
      else setRlCountdown(s);
    }, 1000);
    return () => clearInterval(iv);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // ── Register submit ──
  const handleRegister = async () => {
    const errs = {};
    const nick = regUser.trim();
    if (!NICK_RE.test(nick))                           errs.user    = "3–20 chars, letters/numbers/underscores only.";
    else if (avail === "taken")                        errs.user    = "Username already taken.";
    else if (avail !== "available")                    errs.user    = "Wait for availability check.";
    if (regPass.length < 8)                            errs.pass    = "Password must be at least 8 characters.";
    if (regPass !== regConfirm)                        errs.confirm = "Passwords do not match.";
    if (regGroup && !regGCode.trim())                  errs.gcode   = "Enter a group code.";
    if (regGroup && !regGPass)                         errs.gpass   = "Enter the group password.";
    if (Object.keys(errs).length) { setRegErrs(errs); return; }

    const rlSecs = checkRateLimit();
    if (rlSecs) { setRegMsg({ ok:false, text:`Too many attempts. Try again in ${Math.ceil(rlSecs/60)} min.` }); return; }

    setRegLoading(true); setRegErrs({}); setRegMsg(null);
    try {
      const hash = await hashPassword(regPass);
      let group_id = "public";

      if (regGroup) {
        const { data:grp } = await supabase.from("groups").select("*").ilike("id", regGCode.trim()).single();
        if (!grp) { setRegErrs({ gcode:"Group not found." }); setRegLoading(false); return; }
        const gHash = await hashPassword(regGPass);
        if (gHash !== grp.password_hash) { setRegErrs({ gpass:"Wrong group password." }); setRegLoading(false); return; }
        group_id = grp.id;
      }

      recordAttempt();
      const id  = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const { error } = await supabase.from("players").insert({ id, nickname:nick, password_hash:hash, group_id, joined_at:now, last_seen:now });
      if (error) {
        if (error.code === "23505") setRegErrs({ user:"Username already taken." });
        else setRegMsg({ ok:false, text:"Registration failed: " + error.message });
        setRegLoading(false); return;
      }
      resetAttempts();
      localStorage.setItem("rlcs_auth", id);
      localStorage.removeItem("rlcs_admin");
      onLogin(id);
    } catch (e) {
      setRegMsg({ ok:false, text:"Unexpected error: " + e.message });
      setRegLoading(false);
    }
  };

  // ── Login submit ──
  const handleLogin = async () => {
    setLoginErr("");
    if (!loginUser.trim() || !loginPass) { setLoginErr("Enter your username and password."); return; }
    setLoginLoading(true);
    try {
      const { data:matches } = await supabase.from("players").select("*").ilike("nickname", loginUser.trim()).limit(5);
      const player = matches?.find(p => p.nickname.toLowerCase() === loginUser.trim().toLowerCase());
      if (!player) { setLoginErr("Wrong username or password."); setLoginLoading(false); return; }
      if (player.password_hash) {
        const h = await hashPassword(loginPass);
        if (h !== player.password_hash) { setLoginErr("Wrong username or password."); setLoginLoading(false); return; }
      }
      await supabase.from("players").update({ last_seen:new Date().toISOString() }).eq("id", player.id);
      localStorage.setItem("rlcs_auth", player.id);
      localStorage.removeItem("rlcs_admin");
      onLogin(player.id);
    } catch (e) {
      setLoginErr("Login failed: " + e.message);
      setLoginLoading(false);
    }
  };

  // ── Admin submit ──
  const handleAdminLogin = async () => {
    setAdminErr("");
    const h = await hashPassword(adminPass);
    if (h === adminHash) onAdminLogin(); else setAdminErr("Wrong password.");
  };

  const str  = pwStrength(regPass);
  const TABS = [
    { id:"register", label:"Register", icon:"userPlus" },
    { id:"login",    label:"Log in",   icon:"login" },
    { id:"admin",    label:"Admin",    icon:"shield" },
  ];

  return (
    <div style={{ minHeight:"100vh", background:PAGE_BG, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"40px 20px" }}>
      <div style={{ width:"100%", maxWidth:400, marginBottom:24 }}>
        <div style={{ fontSize:13, color:C.gold, fontFamily:F.main, fontWeight:600, letterSpacing:0.6, textTransform:"uppercase" }}>Rocket League predictor</div>
        <h1 style={{ fontSize:40, lineHeight:0.95, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.white, textTransform:"uppercase", marginTop:8 }}>
          RLCS Club Championship <span style={{ color:C.gold }}>Kick-Off</span>
        </h1>
        <p style={{ fontSize:15, lineHeight:1.5, color:C.muted, fontFamily:F.body, marginTop:12 }}>
          Call the winner and the score of all 46 series with your friends. 3 points for an exact score, 1 for the winner.
        </p>
        <div style={{ ...NUM, fontSize:13, color:C.dim, fontFamily:F.body, marginTop:8 }}>Dec 9–13 · Copper Box Arena, London</div>
      </div>

      <div style={{ background:C.surface,border:`1px solid ${C.line}`,borderRadius:16,padding:24,width:"100%",maxWidth:400 }}>
        {/* Tabs */}
        <div role="tablist" style={{ display:"flex",marginBottom:24,background:C.bgDeep,border:`1px solid ${C.lineSoft}`,borderRadius:10,padding:4,gap:4 }}>
          {TABS.map(t=>(
            <button key={t.id} onClick={()=>{ setTab(t.id); setRegErrs({}); setRegMsg(null); setLoginErr(""); setAdminErr(""); }}
              role="tab" aria-selected={tab===t.id}
              style={{ flex:1,padding:"8px 0",borderRadius:6,border:"none",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6,background:tab===t.id?C.surfaceHi:"transparent",boxShadow:tab===t.id?`inset 0 0 0 1px ${C.line}`:"none",color:tab===t.id?C.white:C.muted,fontFamily:F.body,fontWeight:500,fontSize:14,transition:`background-color 0.15s ${EASE}, color 0.15s ${EASE}` }}>
              <Icon name={t.icon} />{t.label}
            </button>
          ))}
        </div>

        {/* ── REGISTER TAB ── */}
        {tab==="register"&&(
          <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
            {/* Username */}
            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Username</div>
              <div style={{ position:"relative" }}>
                <input value={regUser} onChange={e=>{ setRegUser(e.target.value); setRegErrs(v=>({...v,user:null})); }}
                  placeholder="e.g. rocketlord_99" maxLength={20}
                  style={{ ...inputStyle({ width:"100%", padding:"11px 100px 11px 14px", fontSize:14, boxSizing:"border-box", border:`1px solid ${regErrs.user?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.1)"}` }) }} autoFocus />
                <div style={{ position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",fontSize:11,fontFamily:F.main,fontWeight:600,pointerEvents:"none",
                  color:avail==="available"?C.green:avail==="taken"?C.red:C.dim }}>
                  {avail==="checking"?"Checking…":avail==="available"?"Available":avail==="taken"?"Taken":""}
                </div>
              </div>
              <FieldErr msg={regErrs.user} />
            </div>

            {/* Password */}
            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Password</div>
              <div style={{ position:"relative" }}>
                <input type={regShowP?"text":"password"} value={regPass} onChange={e=>{ setRegPass(e.target.value); setRegErrs(v=>({...v,pass:null})); }}
                  placeholder="Min 8 characters"
                  style={{ ...inputStyle({ width:"100%", padding:"11px 40px 11px 14px", fontSize:14, boxSizing:"border-box", border:`1px solid ${regErrs.pass?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.1)"}` }) }} />
                <PwToggle show={regShowP} onToggle={()=>setRegShowP(v=>!v)} />
              </div>
              {regPass&&(
                <div style={{ marginTop:5 }}>
                  <div style={{ height:3,borderRadius:2,background:"rgba(255,255,255,0.08)",overflow:"hidden" }}>
                    <div style={{ height:"100%",width:str.pct,background:str.color,transition:"background-color 0.3s",borderRadius:2 }} />
                  </div>
                  <div style={{ fontSize:11,color:str.color,fontFamily:F.main,marginTop:3,letterSpacing:0.5 }}>{str.label}</div>
                </div>
              )}
              <FieldErr msg={regErrs.pass} />
            </div>

            {/* Confirm password */}
            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Confirm password</div>
              <div style={{ position:"relative" }}>
                <input type={regShowC?"text":"password"} value={regConfirm} onChange={e=>{ setRegConfirm(e.target.value); setRegErrs(v=>({...v,confirm:null})); }}
                  placeholder="Re-enter password"
                  style={{ ...inputStyle({ width:"100%", padding:"11px 40px 11px 14px", fontSize:14, boxSizing:"border-box", border:`1px solid ${regErrs.confirm?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.1)"}` }) }} />
                <PwToggle show={regShowC} onToggle={()=>setRegShowC(v=>!v)} />
              </div>
              <FieldErr msg={regErrs.confirm} />
            </div>

            {/* Private group toggle */}
            <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between" }}>
              <span style={{ fontSize:14,color:C.muted,fontFamily:F.body }}>Join a private group</span>
              <div onClick={()=>setRegGroup(v=>!v)} role="switch" aria-checked={regGroup} tabIndex={0} onKeyDown={e=>{ if(e.key===" "||e.key==="Enter"){ e.preventDefault(); setRegGroup(v=>!v); } }}
                style={{ width:40,height:22,borderRadius:11,background:regGroup?"rgba(224,118,43,0.24)":"rgba(255,255,255,0.08)",border:`1px solid ${regGroup?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.12)"}`,cursor:"pointer",position:"relative",transition:`background-color 0.18s ${EASE}`,flexShrink:0 }}>
                <div style={{ position:"absolute",top:2,left:regGroup?18:2,width:16,height:16,borderRadius:8,background:regGroup?C.gold:"rgba(255,255,255,0.35)",transition:`left 0.18s ${EASE}, background-color 0.18s ${EASE}` }} />
              </div>
            </div>

            {/* Group fields */}
            {regGroup&&(
              <>
                <div>
                  <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group code</div>
                  <input value={regGCode} onChange={e=>{ setRegGCode(e.target.value); setRegErrs(v=>({...v,gcode:null})); }}
                    placeholder="e.g. squad2026"
                    style={{ ...inputStyle({ width:"100%", padding:"11px 14px", fontSize:14, boxSizing:"border-box", border:`1px solid ${regErrs.gcode?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.1)"}` }) }} />
                  <FieldErr msg={regErrs.gcode} />
                </div>
                <div>
                  <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group password</div>
                  <input type="password" value={regGPass} onChange={e=>{ setRegGPass(e.target.value); setRegErrs(v=>({...v,gpass:null})); }}
                    placeholder="Group password"
                    style={{ ...inputStyle({ width:"100%", padding:"11px 14px", fontSize:14, boxSizing:"border-box", border:`1px solid ${regErrs.gpass?"rgba(224,118,43,0.5)":"rgba(255,255,255,0.1)"}` }) }} />
                  <FieldErr msg={regErrs.gpass} />
                </div>
              </>
            )}

            {regMsg&&<div style={{ fontSize:14,fontFamily:F.body,color:regMsg.ok?C.green:C.red,display:"flex",alignItems:"center",gap:6 }}><Icon name={regMsg.ok?"check":"alert"} size={14} /> {regMsg.text}</div>}

            <button onClick={handleRegister} disabled={regLoading||rlCountdown>0}
              style={{ padding:"13px 0",background:(regLoading||rlCountdown>0)?"rgba(224,118,43,0.4)":GOLD_GRAD,border:"none",borderRadius:8,color:"#151515",fontWeight:600,fontFamily:F.main,fontSize:14,cursor:(regLoading||rlCountdown>0)?"default":"pointer",letterSpacing:0.6,textTransform:"uppercase",marginTop:2 }}>
              {regLoading?"Creating account…":rlCountdown>0?`Wait ${Math.ceil(rlCountdown/60)}m ${rlCountdown%60}s`:"Create account"}
            </button>
          </div>
        )}

        {/* ── LOGIN TAB ── */}
        {tab==="login"&&(
          <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Username</div>
              <input value={loginUser} onChange={e=>{ setLoginUser(e.target.value); setLoginErr(""); }}
                onKeyDown={e=>e.key==="Enter"&&handleLogin()} placeholder="Your username…"
                style={{ ...inputStyle({ width:"100%", padding:"11px 14px", fontSize:14, boxSizing:"border-box" }) }} autoFocus />
            </div>

            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Password</div>
              <div style={{ position:"relative" }}>
                <input type={loginShowP?"text":"password"} value={loginPass} onChange={e=>{ setLoginPass(e.target.value); setLoginErr(""); }}
                  onKeyDown={e=>e.key==="Enter"&&handleLogin()} placeholder="Password…"
                  style={{ ...inputStyle({ width:"100%", padding:"11px 40px 11px 14px", fontSize:14, boxSizing:"border-box" }) }} />
                <PwToggle show={loginShowP} onToggle={()=>setLoginShowP(v=>!v)} />
              </div>
            </div>

            {loginErr&&<div style={{ color:C.red,fontSize:14,fontFamily:F.body,display:"flex",alignItems:"center",gap:6 }}><Icon name="alert" size={14} /> {loginErr}</div>}

            <button onClick={handleLogin} disabled={loginLoading}
              style={{ padding:"13px 0",background:loginLoading?"rgba(224,118,43,0.4)":GOLD_GRAD,border:"none",borderRadius:8,color:"#151515",fontWeight:600,fontFamily:F.main,fontSize:14,cursor:loginLoading?"default":"pointer",letterSpacing:0.6,textTransform:"uppercase" }}>
              {loginLoading?"Logging in…":"Log in"}
            </button>
          </div>
        )}

        {/* ── ADMIN TAB ── */}
        {tab==="admin"&&(
          <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
            <div>
              <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Admin password</div>
              <div style={{ position:"relative" }}>
                <input type={adminShowP?"text":"password"} value={adminPass} onChange={e=>{ setAdminPass(e.target.value); setAdminErr(""); }}
                  onKeyDown={e=>e.key==="Enter"&&handleAdminLogin()} placeholder="Password…"
                  style={{ ...inputStyle({ width:"100%", padding:"11px 40px 11px 14px", fontSize:14, boxSizing:"border-box" }) }} autoFocus />
                <PwToggle show={adminShowP} onToggle={()=>setAdminShowP(v=>!v)} />
              </div>
            </div>
            {adminErr&&<div style={{ color:C.red,fontSize:14,fontFamily:F.body,display:"flex",alignItems:"center",gap:6 }}><Icon name="alert" size={14} /> {adminErr}</div>}
            <button onClick={handleAdminLogin}
              style={{ padding:"13px 0",background:GOLD_GRAD,border:"none",borderRadius:8,color:"#151515",fontWeight:600,fontFamily:F.main,fontSize:14,cursor:"pointer",letterSpacing:0.6,textTransform:"uppercase" }}>
              Log in as admin
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function LoadingScreen() {
  return (
    <div style={{ minHeight:"100vh", background:PAGE_BG, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:16 }}>
      <div style={{ fontSize:28,lineHeight:1,fontWeight:700,fontStyle:"italic",fontFamily:F.main,color:C.white,textTransform:"uppercase" }}>
        RLCS <span style={{ color:C.gold }}>Kick-Off</span>
      </div>
      <div role="status" aria-label="Loading" style={{ width:28,height:28,border:`2px solid ${C.line}`,borderTopColor:C.gold,borderRadius:"50%",animation:"spin 0.8s linear infinite" }} />
    </div>
  );
}

// ─── STANDINGS ROW — shared by the global Standings screen and My Group ──────
function StandingsRow({ p, rank=0, isMe, groupLabel, predCount, totalMatches, tintMe }) {
  return (
    <div style={{
      display:"flex", alignItems:"center", gap:18,
      padding: rank===0 ? "18px 20px" : "16px 20px",
      borderTop: rank===0 ? "none" : `1px solid ${C.lineSoft}`,
      background: rank===0 ? "rgba(224,118,43,0.06)"
                : (isMe && tintMe) ? "rgba(59,164,232,0.05)" : "transparent",
      borderLeft: (isMe && tintMe) ? `2px solid ${C.blue}` : "2px solid transparent",
    }}>
      <span style={{ ...NUM, width:40, textAlign:"center", fontFamily:F.main, fontWeight:700, fontStyle:"italic",
                     fontSize: rank===0?32:26, color: rank===0?C.gold : isMe&&tintMe?C.blue : rank<3?C.muted : C.dim }}>
        {String(rank+1).padStart(2,"0")}
      </span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
          <span style={{ fontFamily:F.main, fontWeight:600, fontSize: rank===0?20:18, color:C.white, letterSpacing:0.2 }}>{p.nickname}</span>
          {isMe && <Badge text="You" color={C.blue} fill="rgba(59,164,232,0.15)" line="rgba(59,164,232,0.35)" />}
          {groupLabel && <Badge text={groupLabel} color={C.gold} fill="rgba(224,118,43,0.15)" line="rgba(224,118,43,0.3)" />}
        </div>
        <div style={{ fontSize:13, fontFamily:F.body, color:C.dim, marginTop:2 }}>
          {predCount}/{totalMatches} predicted
          {p.bonus !== 0 && <span> · {p.bonus > 0 ? "+" : "−"}{Math.abs(p.bonus)} bonus</span>}
        </div>
      </div>
      <div style={{ ...NUM, fontFamily:F.main, fontWeight:700, fontStyle:"italic", fontSize: rank===0?34:28, lineHeight:1,
                    color: rank===0?C.gold:C.white, flexShrink:0 }}>
        {p.score}<span style={{ fontSize:13, color:C.dim, marginLeft:4, fontFamily:F.body, fontWeight:500 }}>pts</span>
      </div>
    </div>
  );
}

function Badge({ text, color, fill, line }) {
  return (
    <span style={{ fontSize:12, fontWeight:500, fontFamily:F.body, padding:"1px 8px",
                   borderRadius:6, color, background:fill, border:`1px solid ${line}`,
                   whiteSpace:"nowrap" }}>{text}</span>
  );
}

// One of the three rich moments: a copper first step, brushed steel second,
// bronze third — the metals of the Kick-Off trophy art, set as solid plates.
const PODIUM_METAL = {
  1: { plate:"#E0762B", ink:"#1A0F07", edge:"#F2A36B", label:"Leader" },
  2: { plate:"#3A3B3F", ink:"#E4E6EA", edge:"#8E929A", label:"Second" },
  3: { plate:"#3A2A20", ink:"#E8B993", edge:"#9A6A4A", label:"Third"  },
};
function StandingsPodium({ rows, authId }) {
  const ordered = [rows[1], rows[0], rows[2]].filter(Boolean);
  const rankFor = (player) => rows.findIndex(p => p.id === player.id) + 1;
  const heightFor = (rank) => rank === 1 ? 140 : rank === 2 ? 108 : 88;

  return (
    <div style={{ display:"grid", gridTemplateColumns:`repeat(${ordered.length}, minmax(0, 1fr))`, alignItems:"end",
                  gap:8, padding:"24px 16px 0", background:C.bgDeep, borderBottom:`1px solid ${C.line}` }}>
      {ordered.map(player => {
        const rank = rankFor(player);
        const isMe = player.id === authId;
        const m = PODIUM_METAL[rank];
        return (
          <div key={player.id} style={{ minWidth:0, textAlign:"center" }}>
            <div style={{ fontSize:rank===1?22:19, fontWeight:600, fontFamily:F.main, color: isMe ? C.blue : C.white,
                          whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", padding:"0 4px" }}>
              {player.nickname}{isMe && <span style={{ fontSize:12, fontFamily:F.body, fontWeight:500, marginLeft:6 }}>you</span>}
            </div>
            <div style={{ ...NUM, fontSize:20, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.muted, margin:"2px 0 10px" }}>
              {player.score}<span style={{ fontSize:13, fontStyle:"normal", fontWeight:500, fontFamily:F.body, marginLeft:4 }}>pts</span>
            </div>
            <div style={{ height:heightFor(rank), display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"flex-start",
                          paddingTop:12, background:m.plate, borderTop:`2px solid ${m.edge}`, borderRadius:"8px 8px 0 0" }}>
              <span style={{ ...NUM, fontSize:rank===1?44:34, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:m.ink }}>{rank}</span>
              <span style={{ fontSize:12, color:m.ink, opacity:0.75, fontFamily:F.main, fontWeight:600, letterSpacing:0.6, textTransform:"uppercase", marginTop:6 }}>
                {m.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayPodiumModal({ rows, authId, onClose, onViewStandings }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="day-podium-title" onClick={onClose}
      style={{ position:"fixed", inset:0, zIndex:10020, display:"flex", alignItems:"center", justifyContent:"center",
               padding:18, background:"rgba(8,8,9,0.84)", animation:"toastIn 0.2s ease" }}>
      <div onClick={event=>event.stopPropagation()} style={{ width:"min(560px, 100%)", background:C.surfaceHi,
            border:`1px solid ${C.line}`, borderRadius:16, overflow:"hidden",
            boxShadow:"0 18px 60px rgba(0,0,0,0.55)" }}>
        <div style={{ padding:"22px 22px 8px", textAlign:"center" }}>
          <div id="day-podium-title" style={{ fontSize:28, lineHeight:1, fontWeight:700, fontStyle:"italic", color:C.white, fontFamily:F.main, textTransform:"uppercase" }}>
            Kick-Off complete
          </div>
          <div style={{ marginTop:8, fontSize:14, color:C.muted, fontFamily:F.body }}>
            Top three after the Grand Final
          </div>
        </div>
        <StandingsPodium rows={rows.slice(0,3)} authId={authId} />
        <div style={{ display:"flex", gap:8, padding:14, borderTop:`1px solid ${C.lineSoft}` }}>
          <button onClick={onClose} style={{ flex:1, padding:"10px 12px", borderRadius:6, border:`1px solid ${C.line}`,
                    background:"rgba(255,255,255,0.03)", color:C.muted, fontFamily:F.main, fontWeight:600,
                    fontSize:11, letterSpacing:1, textTransform:"uppercase", cursor:"pointer" }}>Close</button>
          <button onClick={onViewStandings} style={{ flex:2, padding:"10px 12px", borderRadius:6, border:"none",
                    background:GOLD_GRAD, color:"#151515", fontFamily:F.main, fontWeight:600,
                    fontSize:11, letterSpacing:1, textTransform:"uppercase", cursor:"pointer" }}>View full standings</button>
        </div>
      </div>
    </div>
  );
}

function StandingsList({ rows, authId, groupLabelFor, predCountFor, totalMatches, tintMe, showPodium=false }) {
  const listRows = showPodium ? rows.slice(3) : rows;
  return (
    <div style={{ background:C.surface, border:`1px solid ${C.line}`, borderRadius:12, overflow:"hidden" }}>
      {showPodium && rows.length>0 && <StandingsPodium rows={rows.slice(0,3)} authId={authId} />}
      {listRows.map((p,i) => (
        <StandingsRow key={p.id} p={p} rank={showPodium?i+3:i} isMe={p.id===authId} tintMe={tintMe}
          groupLabel={groupLabelFor ? groupLabelFor(p) : null}
          predCount={predCountFor(p)} totalMatches={totalMatches} />
      ))}
      {rows.length===0 && (
        <div style={{ padding:30, textAlign:"center", color:C.dim, fontFamily:F.main, fontSize:12 }}>No players yet</div>
      )}
    </div>
  );
}

// ─── MY GROUP ────────────────────────────────────────────────────────────────
function StatBlock({ n, label, color }) {
  return (
    <div>
      <div style={{ ...NUM, fontSize:34, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color, lineHeight:1 }}>{n}</div>
      <div style={{ fontSize:13, color:C.dim, fontFamily:F.body, fontWeight:500, marginTop:6 }}>{label}</div>
    </div>
  );
}

function MyGroupPage({ myGroup, members, rows, authId, predictions, results, allMatches, now, inviteBase }) {
  const [copied, setCopied] = useState(false);
  const [hoverCopy, setHoverCopy] = useState(false);

  const myIdx  = rows.findIndex(r => r.id === authId);
  const me     = rows[myIdx];
  const behind = myIdx > 0 && me ? rows[0].score - me.score : 0;
  const ord    = (n) => { const s=["th","st","nd","rd"], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); };

  // My run so far
  const myPreds = predictions[authId] || {};
  let exact=0, winner=0, missed=0;
  allMatches.forEach(m => {
    const pr = myPreds[m.id], rs = results[m.id];
    if (!pr || !rs) return;
    const sc = calcScore(pr, rs);
    if (sc===3) exact++; else if (sc===1) winner++; else missed++;
  });
  const decided   = exact + winner + missed;
  const predCount = allMatches.filter(m => myPreds[m.id]).length;
  const pct = (n) => decided ? (n / decided) * 100 : 0;

  const link = myGroup.invite_token ? `${inviteBase}/${myGroup.invite_token}` : null;

  // Breakdown: decided matches plus anything currently live
  const liveOf = (m) => !results[m.id] && isLocked(m, now) && now >= new Date(m.startTime).getTime();
  const gridRows = allMatches
    .filter(m => results[m.id] || liveOf(m))
    .sort((a, b) => {
      const aResult = results[a.id];
      const bResult = results[b.id];
      if (!!aResult !== !!bResult) return bResult ? 1 : -1;
      return resultRecordedAt(b, bResult) - resultRecordedAt(a, aResult);
    });

  return (
    <div>
      <PageHead eyebrow="Private group" title={myGroup.name} sub={`${members.length} member${members.length!==1?"s":""} · ${gridRows.length} of ${allMatches.length} matches played`} />

      {/* Top row */}
      <div style={{ display:"flex", gap:16, flexWrap:"wrap", marginBottom:32 }}>
        {/* Group identity */}
        <div style={{ flex:"1 1 300px", minWidth:280, background:C.surface, borderRadius:16, overflow:"hidden",
                      border:`1px solid ${C.line}` }}>
          {/* your place in the group, set on the same copper plate as Up Next */}
          <div style={{ background:PLATE, padding:"18px 20px 16px", color:PLATE_INK }}>
            <div style={{ fontSize:13, fontWeight:600, fontFamily:F.main, letterSpacing:0.6, textTransform:"uppercase", opacity:0.75 }}>Your position</div>
            <div style={{ display:"flex", alignItems:"baseline", gap:12, marginTop:4, flexWrap:"wrap" }}>
              <div style={{ ...NUM, fontSize:64, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main }}>{me ? ord(myIdx+1) : "—"}</div>
              {me&&<div style={{ ...NUM, fontSize:28, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main }}>
                {me.score}<span style={{ fontSize:14, fontStyle:"normal", fontWeight:600, fontFamily:F.body, marginLeft:4 }}>pts</span></div>}
            </div>
            <div style={{ fontSize:14, fontWeight:500, fontFamily:F.body, marginTop:6, opacity:0.85 }}>
              {me
                ? <>Of {rows.length}{behind > 0 ? ` · ${behind} point${behind!==1?"s":""} behind the lead` : myIdx===0 ? " · leading the group" : ""}</>
                : <>{rows.length} member{rows.length!==1?"s":""}</>}
            </div>
          </div>
          <TornEdge color="#D46A22" height={8} />
          <div style={{ padding:"12px 20px 20px" }}>
          <div style={{ fontSize:13, fontWeight:500, fontFamily:F.body, color:C.dim, marginBottom:8 }}>Invite link</div>
          <div style={{ display:"flex", gap:8 }}>
            <div style={{ flex:1, minWidth:0, background:C.bgDeep, border:`1px solid ${C.line}`, borderRadius:8,
                          padding:"0 12px", height:40, lineHeight:"40px", fontSize:13, fontFamily:"ui-monospace, monospace", color:C.muted,
                          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
              {link || "No invite token yet. Run the invite-token migration"}
            </div>
            <button disabled={!link}
              onMouseEnter={()=>setHoverCopy(true)} onMouseLeave={()=>setHoverCopy(false)}
              onClick={()=>{ if(!link) return; navigator.clipboard.writeText(link); setCopied(true); setTimeout(()=>setCopied(false),2000); }}
              style={{ ...BTN.primary, background: hoverCopy && link ? C.goldLight : C.gold, cursor: link?"pointer":"default", opacity: link?1:0.4 }}>
              {copied ? <><Icon name="check" />Copied</> : <><Icon name="link" />Copy</>}
            </button>
          </div>
          </div>
        </div>

        {/* Your run so far */}
        <div style={{ flex:"1 1 300px", minWidth:280, background:C.surface, borderRadius:16, padding:20,
                      border:`1px solid ${C.line}` }}>
          <div style={{ fontSize:13, fontWeight:500, fontFamily:F.body, color:C.dim }}>Your run so far</div>
          <div style={{ display:"flex", gap:26, marginTop:14, flexWrap:"wrap" }}>
            <StatBlock n={exact}  label="Exact, +3"  color={C.green} />
            <StatBlock n={winner} label="Winner, +1" color={C.goldLight} />
            <StatBlock n={missed} label="Missed"  color={C.muted} />
          </div>
          <div style={{ height:1, background:C.lineSoft, margin:"16px 0" }} />
          <div style={{ ...NUM, fontSize:13, fontWeight:500, fontFamily:F.body, color:C.dim, marginBottom:8 }}>
            Hit rate · {predCount} of {allMatches.length} predicted
          </div>
          <div style={{ height:8, borderRadius:4, overflow:"hidden", display:"flex", gap:2, background:"rgba(255,255,255,0.05)" }}>
            <div style={{ width:`${pct(exact)}%`,  background:C.green }} />
            <div style={{ width:`${pct(winner)}%`, background:C.gold }} />
            <div style={{ width:`${pct(missed)}%`, background:"rgba(255,255,255,0.10)" }} />
          </div>
        </div>
      </div>

      {/* Group standings */}
      <h3 style={{ ...SECTION_TITLE, marginBottom:12 }}>Group standings</h3>
      <div style={{ marginBottom:32 }}>
        <StandingsList rows={rows} authId={authId} tintMe
          predCountFor={(p)=>allMatches.filter(m=>predictions[p.id]?.[m.id]).length} totalMatches={allMatches.length} />
      </div>

      {/* Per-match breakdown */}
      <h3 style={SECTION_TITLE}>Per-match breakdown</h3>
      <div style={{ ...NUM, fontSize:13, fontFamily:F.body, color:C.dim, marginBottom:12 }}>Latest result first ·{" "}
        <span style={{ color:C.green, fontWeight:600 }}>+3</span> exact ·{" "}
        <span style={{ color:C.goldLight, fontWeight:600 }}>+1</span> winner ·{" "}
        <span style={{ color:C.muted, fontWeight:600 }}>0</span> missed ·{" "}
        <span style={{ color:C.dimmer, fontWeight:600 }}>—</span> no pick
      </div>

      {gridRows.length === 0 ? (
        <div style={{ background:C.surface, border:`1px solid ${C.line}`, borderRadius:12, padding:32,
                      textAlign:"center", color:C.dim, fontFamily:F.body, fontSize:14 }}>
          No matches played yet
        </div>
      ) : (
        <div style={{ overflowX:"auto", border:`1px solid ${C.line}`, borderRadius:12, background:C.surface }}>
          <div style={{ minWidth:660, display:"grid",
                        gridTemplateColumns:`1fr repeat(${members.length}, 74px)`, alignItems:"center" }}>
            {/* header */}
            <div style={{ background:"rgba(0,0,0,0.28)", borderBottom:`1px solid ${C.line}`, padding:"10px 14px" }}>
              <span style={{ fontSize:13, fontWeight:500, fontFamily:F.body, color:C.dim }}>Match</span>
            </div>
            {members.map(mem => (
              <div key={mem.id} style={{ background:"rgba(0,0,0,0.28)", borderBottom:`1px solid ${C.line}`, padding:"10px 0", textAlign:"center" }}>
                <span style={{ fontSize:13, fontWeight:500, fontFamily:F.body,
                               color: mem.id===authId ? C.blue : C.dim }}>
                  {mem.id===authId ? "You" : mem.nickname}
                </span>
              </div>
            ))}

            {/* body */}
            {gridRows.map((m, ri) => {
              const rs   = results[m.id];
              const live = !rs && liveOf(m);
              const last = ri === gridRows.length-1;
              return (
                <Fragment key={m.id}>
                  <div style={{ padding:"11px 14px", minWidth:0,
                                borderBottom: last ? "none" : `1px solid ${C.lineSoft}`,
                                background: live ? "rgba(239,91,63,0.04)" : "transparent" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, minWidth:0 }}>
                      <span style={{ fontSize:13, fontWeight:600, fontFamily:F.main, color:C.white,
                                     whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                        {m.team1} <span style={{ color:C.dim }}>{rs ? `${rs.score1}–${rs.score2}` : "vs"}</span> {m.team2}
                      </span>
                      {live && (
                        <span style={{ ...chip(C.orange, "rgba(239,91,63,0.12)", "rgba(239,91,63,0.4)"), height:20, fontFamily:F.main, fontWeight:600, letterSpacing:0.6 }}>
                          <span style={{ width:5, height:5, borderRadius:"50%", background:C.orange, animation:"ewcPulse 1.4s ease-in-out infinite" }} />
                          LIVE
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize:12, fontFamily:F.body, color:C.dim, marginTop:4 }}>
                      {m.label}{m.group?` · Group ${m.group}`:""} · {new Date(m.startTime).toLocaleDateString("en-US",{ timeZone:"Asia/Riyadh", month:"short", day:"numeric" })}
                    </div>
                  </div>
                  {members.map(mem => {
                    const pr = predictions[mem.id]?.[m.id];
                    const mine = mem.id===authId;
                    if (live) {
                      return (
                        <div key={mem.id} style={{ padding:"11px 0", textAlign:"center",
                                                   borderBottom: last ? "none" : `1px solid ${C.lineSoft}`,
                                                   background:"rgba(239,91,63,0.04)" }}>
                          <span style={{ fontSize:11, fontFamily:F.main, fontWeight:600,
                                         color: mine ? C.blue : C.dim }}>
                            {pr ? teamStyle(pr.winner).abbr : "—"}
                          </span>
                        </div>
                      );
                    }
                    const sc = pr && rs ? calcScore(pr, rs) : null;
                    const tint = mine ? (sc===3 ? "rgba(76,195,138,0.07)" : "rgba(59,164,232,0.05)") : "transparent";
                    return (
                      <div key={mem.id} style={{ padding:"11px 0", textAlign:"center", background:tint,
                                                 borderBottom: last ? "none" : `1px solid ${C.lineSoft}` }}>
                        {sc === null
                          ? <span style={{ fontSize:15, fontFamily:F.main, fontWeight:600, color:C.dimmer }}>—</span>
                          : <span style={{ ...NUM, fontSize:15, fontFamily:F.main, fontWeight:600,
                                           color: sc===3?C.green : sc===1?C.goldLight : C.dim }}>{sc===0?"0":`+${sc}`}</span>}
                      </div>
                    );
                  })}
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── OTHERS' PICKS ───────────────────────────────────────────────────────────
function PlayerChip({ p, selected, points, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button onClick={onClick} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
      aria-pressed={selected}
      style={{ display:"flex", alignItems:"center", gap:8, height:40, padding:"0 14px 0 8px", borderRadius:10,
               cursor:"pointer", transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}`,
               border:`1px solid ${selected ? C.gold : hover ? C.lineStrong : C.line}`,
               background: selected ? "rgba(224,118,43,0.12)" : hover ? C.surfaceHi : C.surface }}>
      <span style={{ width:24, height:24, borderRadius:6, display:"flex", alignItems:"center", justifyContent:"center",
                     background: selected ? "rgba(224,118,43,0.22)" : "rgba(255,255,255,0.06)",
                     fontFamily:F.main, fontWeight:600, fontSize:14,
                     color: selected ? C.goldLight : C.muted }}>
        {p.nickname[0].toUpperCase()}
      </span>
      <span style={{ fontFamily:F.body, fontWeight:500, fontSize:14, color:C.white }}>{p.nickname}</span>
      <span style={{ ...NUM, fontFamily:F.body, fontWeight:500, fontSize:13, color:C.dim }}>{points} pts</span>
    </button>
  );
}

// A locked match with someone else's pick on it.
function PickCard({ match, result, pred, now }) {
  const score = pred && result ? calcScore(pred, result) : null;
  const predLine = pred
    ? (pred.score1 != null ? `Predicted ${pred.score1}–${pred.score2}` : `Predicted ${pred.winner}`)
    : "No prediction";
  const border = score===3 ? "1px solid rgba(76,195,138,0.4)"
               : score===1 ? "1px solid rgba(224,118,43,0.4)"
               : `1px solid ${C.line}`;
  return (
    <div style={{ width:300, background:C.surface, border, borderRadius:12, overflow:"hidden" }}>
      <div style={{ padding:"0 12px", background:C.bgDeep, borderBottom:`1px solid ${C.lineSoft}`,
                    display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, height:34 }}>
        <span style={{ fontSize:15, color:C.white, fontFamily:F.main, fontWeight:700, fontStyle:"italic",
                       textTransform:"uppercase", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
          {shortLabel(match)}
        </span>
        {score !== null && <ScoreChip score={score} />}
        {score === null && !result && (
          <CountdownPill lockTime={getLockTime(match).toISOString()} now={now} startTime={match.startTime} />
        )}
      </div>
      <BracketTeamRow name={match.team1} score={result?.score1} isWinner={result?.winner===match.team1}
        isPick={pred?.winner===match.team1} hasResult={!!result} pickLabel="Their pick" />
      <BracketTeamRow name={match.team2} score={result?.score2} isWinner={result?.winner===match.team2}
        isPick={pred?.winner===match.team2} hasResult={!!result} pickLabel="Their pick" last />
      <div style={{ ...NUM, padding:"8px 12px", borderTop:`1px solid ${C.lineSoft}`, fontSize:13, fontFamily:F.body,
                    color: pred ? C.muted : C.dim, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{predLine}</div>
    </div>
  );
}

function HiddenPickCard({ match, now }) {
  const ms = getLockTime(match).getTime() - now;
  const h = Math.floor(ms / 3600000), mi = Math.floor((ms % 3600000) / 60000);
  const left = ms <= 0 ? "locking now" : h > 0 ? `locks in ${h}h ${String(mi).padStart(2,"0")}m` : `locks in ${mi}m`;
  return (
    <div style={{ width:300, minHeight:158, background:C.bgDeep, border:`1px dashed ${C.lineStrong}`,
                  borderRadius:12, display:"flex", flexDirection:"column", alignItems:"center",
                  justifyContent:"center", gap:6, padding:"14px 16px", textAlign:"center" }}>
      <div style={{ fontSize:18, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.white, textTransform:"uppercase" }}>
        {shortLabel(match)}
      </div>
      <div style={{ fontSize:14, fontWeight:500, fontFamily:F.body, color:C.muted, display:"flex", alignItems:"center", gap:6 }}>
        <Icon name="lock" size={14} />Hidden until lock
      </div>
      <div style={{ fontSize:13, fontFamily:F.body, color:C.dim }}>{left[0].toUpperCase()+left.slice(1)}</div>
    </div>
  );
}

function OthersPicksPage({ players, authId, predictions, results, allMatches, now, totalFor, search, setSearch, selectedId, setSelectedId }) {
  const candidates = players.filter(p => p.id !== authId &&
    (!search || p.nickname.toLowerCase().includes(search.toLowerCase())));
  const viewing = players.find(p => p.id === selectedId);

  const predictable = allMatches.filter(m => !hasTBD(m));
  const visible = predictable.filter(m => isLocked(m, now));
  const hidden  = predictable.filter(m => !isLocked(m, now));
  const shown   = visible.filter(m => predictions[selectedId]?.[m.id]);

  return (
    <div>
      <PageHead title="Others' picks" sub="Browse a player's predictions" hint="Picks show once a match locks" />

      <input value={search} onChange={e=>{ setSearch(e.target.value); setSelectedId(null); }}
        placeholder="Search players"
        style={{ ...inputStyle({ width:"100%", padding:"9px 14px", fontSize:13, marginBottom:14,
                                 boxSizing:"border-box", borderRadius:10, height:44 }) }} />

      <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:22 }}>
        {candidates.map(p => (
          <PlayerChip key={p.id} p={p} selected={selectedId===p.id} points={totalFor(p.id)}
            onClick={()=>setSelectedId(selectedId===p.id?null:p.id)} />
        ))}
        {candidates.length===0 && <div style={{ color:C.dim, fontSize:14, fontFamily:F.body }}>No other players yet</div>}
      </div>

      {viewing ? (
        <>
          <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:16 }}>
            <span style={{ fontSize:20, fontWeight:600, fontFamily:F.main, color:C.white, letterSpacing:0.3, textTransform:"uppercase", flexShrink:0 }}>
              {viewing.nickname} · {shown.length} pick{shown.length!==1?"s":""} visible
            </span>
            <div style={{ height:1, flex:1, background:C.lineSoft }} />
            <span style={{ fontSize:13, fontFamily:F.body, color:C.dim, flexShrink:0 }}>
              {hidden.length} hidden until lock
            </span>
          </div>

          <div style={{ display:"flex", flexWrap:"wrap", gap:14 }}>
            {shown.map(m => (
              <PickCard key={m.id} match={m} result={results[m.id]} pred={predictions[selectedId][m.id]} now={now} />
            ))}
            {/* Privacy shown, not just enforced — the absence is the rule made visible. */}
            {hidden.map(m => <HiddenPickCard key={m.id} match={m} now={now} />)}
          </div>

          {shown.length===0 && hidden.length===0 && (
            <div style={{ padding:32, textAlign:"center", color:C.dim, fontFamily:F.body, fontSize:14 }}>
              Nothing to show yet
            </div>
          )}
        </>
      ) : (
        <div style={{ padding:40, textAlign:"center", color:C.dim, fontFamily:F.body, fontSize:14 }}>
          Pick a player above to see their calls
        </div>
      )}
    </div>
  );
}

// ─── UP NEXT — the landing page ──────────────────────────────────────────────
// One match at a time, opened on the soonest one you can still predict, so
// there is nothing to find and nothing to navigate. Swiping moves between
// matches; it's native scroll-snap rather than a gesture library, so touch,
// trackpad and the arrow buttons all drive the same thing.

const PLATE = "linear-gradient(180deg, #E8813A 0%, #D46A22 100%)";  // one hue, tone shift only
const PLATE_INK = "#1A0F07";
const PICK_INK = "#06151F";   // dark text on the electric-blue "your pick" fill

function SlideTeam({ name, winner, hasResult, score }) {
  const [imgErr, setImgErr] = useState(false);
  const t = teamStyle(name);
  const tbd = isTBDTeam(name);
  const lost = hasResult && !winner;
  return (
    <div style={{ flex:1, minWidth:0, display:"flex", flexDirection:"column", alignItems:"center", gap:10, opacity: lost ? 0.6 : 1 }}>
      <div style={{ width:64, height:64, borderRadius:12, background: tbd ? "rgba(26,15,7,0.12)" : t.bg,
                    border: tbd ? "1.5px dashed rgba(26,15,7,0.35)" : "none",
                    display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden" }}>
        {t.logo && !imgErr && !tbd
          ? <img src={t.logo} style={{ width:"82%", height:"82%", objectFit:"contain" }} onError={()=>setImgErr(true)} alt="" />
          : <span style={{ fontSize:16, fontWeight:600, color: tbd ? PLATE_INK : t.color, fontFamily:F.main }}>{tbd ? "?" : t.abbr}</span>}
      </div>
      <div style={{ fontSize:20, fontWeight:700, fontStyle:"italic", fontFamily:F.main, textTransform:"uppercase", textAlign:"center",
                    color:PLATE_INK, opacity: tbd ? 0.55 : 1, lineHeight:1.05, wordBreak:"break-word" }}>
        {tbd ? "TBD" : name}
      </div>
      {hasResult && (
        <div style={{ ...NUM, fontSize:40, fontWeight:700, fontStyle:"italic", fontFamily:F.main, lineHeight:1, color:PLATE_INK }}>{score}</div>
      )}
    </div>
  );
}

function MatchSlide({ match, result, pred, playerId, onPredict, now }) {
  const cap = maxWins(match);
  const [s1, setS1] = useState(pred?.score1 ?? "");
  const [s2, setS2] = useState(pred?.score2 ?? "");
  useEffect(() => { setS1(pred?.score1 ?? ""); setS2(pred?.score2 ?? ""); }, [pred?.score1, pred?.score2]);

  const open   = isPredictable(match, result, now) && !!playerId;
  const locked = isLocked(match, now);
  const live   = !match.timeTbd && !result && locked && now >= new Date(match.startTime).getTime();
  const score  = pred && result ? calcScore(pred, result) : null;

  const save = (winner, a, b) => onPredict(match.id, { winner, score1:numOrNull(a), score2:numOrNull(b) });
  const onScore = (side, raw) => {
    const [a, b] = applyScore(match, side, raw, s1, s2);
    setS1(a); setS2(b);
    const w = impliedWinner(match, a, b);
    if (w) save(w, a, b);
  };
  const pick = (team) => {
    let a = s1, b = s2;
    const w = impliedWinner(match, a, b);
    if (w && w !== team) { [a, b] = [b, a]; setS1(a); setS2(b); }
    save(team, a, b);
  };
  const liveWinner = impliedWinner(match, s1, s2) || pred?.winner || null;
  const scoreInput = (side, val, team) => (
    <input type="number" inputMode="numeric" min={0} max={cap} value={val} onChange={e=>onScore(side, e.target.value)} placeholder="–"
      aria-label={`${team} score`}
      style={{ ...inputStyle({ ...NUM, width:64, height:56, textAlign:"center", fontSize:28, fontWeight:600, fontFamily:F.main,
        borderRadius:10, background:C.bgDeep,
        border:`1.5px solid ${liveWinner===team?C.blue:C.line}` }) }} />
  );

  return (
    <div style={{ borderRadius:16, overflow:"hidden", background:C.surface,
                  border:`1px solid ${live ? C.orange : C.line}` }}>
      {/* the plate — the event's copper, the one loud surface in the app */}
      <div style={{ background:PLATE, padding:"16px 20px 24px", color:PLATE_INK }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, marginBottom:20 }}>
          <span style={{ fontSize:14, fontWeight:600, fontFamily:F.main, letterSpacing:0.4, textTransform:"uppercase" }}>
            {match.label}
          </span>
          <span style={{ fontSize:14, fontWeight:600, fontFamily:F.main, letterSpacing:0.4, textTransform:"uppercase", opacity:0.7 }}>
            Best of {match.bo || 5}
          </span>
        </div>
        <div style={{ display:"flex", alignItems:"flex-start", gap:12 }}>
          <SlideTeam name={match.team1} winner={result?.winner===match.team1} hasResult={!!result} score={result?.score1} />
          <div style={{ paddingTop:20, fontSize:22, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:PLATE_INK, opacity:0.45 }}>VS</div>
          <SlideTeam name={match.team2} winner={result?.winner===match.team2} hasResult={!!result} score={result?.score2} />
        </div>
      </div>
      <TornEdge color="#D46A22" height={10} />

      <div style={{ padding:"12px 20px 20px", display:"flex", flexDirection:"column", gap:16 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, flexWrap:"wrap" }}>
          <span style={{ ...NUM, fontSize:14, color:C.muted, fontFamily:F.body }}>
            {fmtMatchTime(match)}
            {!match.timeTbd && !locked && <span style={{ color:C.dim }}> · locks {fmtTime(getLockTime(match).toISOString())}</span>}
          </span>
          {score !== null ? <ScoreChip score={score} />
            : !result && match.timeTbd ? <TimeTbdTag text="Open" />
            : !result ? <CountdownPill lockTime={getLockTime(match).toISOString()} now={now} startTime={match.startTime} />
            : null}
        </div>

        {open ? (
          <>
            <div style={{ display:"flex", alignItems:"center", gap:12, justifyContent:"center" }}>
              {scoreInput(1, s1, match.team1)}
              <span style={{ color:C.dim, fontSize:20, fontFamily:F.main }}>:</span>
              {scoreInput(2, s2, match.team2)}
            </div>
            <div style={{ textAlign:"center", fontSize:14, fontFamily:F.body,
                          color: impliedWinner(match, s1, s2) ? C.blue : C.dim, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}>
              {impliedWinner(match, s1, s2)
                ? <><Icon name="check" size={14} />{impliedWinner(match, s1, s2)} wins · saved</>
                : `First to ${cap} wins the series`}
            </div>
            <div style={{ display:"flex", gap:8 }}>
              {[match.team1, match.team2].map(team => (
                <button key={team} onClick={()=>pick(team)} aria-pressed={liveWinner===team} style={{
                  flex:1, minHeight:44, padding:"10px 12px", borderRadius:10, cursor:"pointer", fontFamily:F.main, fontWeight:600,
                  fontSize:16, letterSpacing:0.3, textTransform:"uppercase", minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                  border:`1px solid ${liveWinner===team?C.blue:C.line}`,
                  background: liveWinner===team ? C.blue : C.surfaceHi,
                  color: liveWinner===team ? PICK_INK : C.white,
                  transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}, color 0.15s ${EASE}`,
                }}>{team}</button>
              ))}
            </div>
          </>
        ) : (
          <div style={{ textAlign:"center", fontSize:14, fontFamily:F.body, color:C.muted, padding:"4px 0" }}>
            {!playerId ? "Log in as a player to predict"
              : hasTBD(match) ? "Teams are decided by earlier matches"
              : result ? (pred ? <>Your pick: <span style={{ color:C.blue }}>{pred.winner}{pred.score1!=null?` ${pred.score1}–${pred.score2}`:""}</span></> : "No prediction")
              : pred ? <>Locked in: <span style={{ color:C.blue }}>{pred.winner}{pred.score1!=null?` ${pred.score1}–${pred.score2}`:""}</span></>
              : "Locked · no prediction made"}
          </div>
        )}
      </div>
    </div>
  );
}

function UpNextPage({ matches, predictions, results, playerId, onPredict, now, onOpenSchedule }) {
  // Only what is still ahead. Finished matches are history and belong on the
  // schedule and breakdown screens, not in the strip you swipe to place a bet.
  // Show every remaining match on the active event day, including later rounds
  // whose teams are still TBD. Realtime results replace those slots with the
  // advancing teams, so the same card becomes predictable without disappearing.
  const list = useMemo(() => {
    const sorted = [...matches].sort((a, b) => Number(Boolean(a.timeTbd)) - Number(Boolean(b.timeTbd)) || new Date(a.startTime) - new Date(b.startTime));
    const upcoming = sorted.filter(m => !results[m.id]);
    if (upcoming.length === 0) return [];
    const today = ksaEventDay(now);
    const activeDay = upcoming.some(m => ksaEventDay(m.startTime) === today)
      ? today
      : ksaEventDay(upcoming[0].startTime);
    return upcoming.filter(m => ksaEventDay(m.startTime) === activeDay);
  }, [matches, results, now]);

  // The one to open on: soonest still-predictable match, else soonest unplayed,
  // else the most recent result.
  const initial = useMemo(() => {
    const i = list.findIndex(m => isPredictable(m, results[m.id], now));
    if (i >= 0) return i;
    const j = list.findIndex(m => !results[m.id]);
    if (j >= 0) return j;
    return Math.max(0, list.length - 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  const scroller = useRef(null);
  const [idx, setIdx] = useState(initial);

  // Jump to the opening match once, without animating past everything before it.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !el.children[initial]) return;
    el.scrollTo({ left: el.children[initial].offsetLeft - el.offsetLeft, behavior:"auto" });
    setIdx(initial);
  }, [initial]);

  const go = (delta) => {
    const el = scroller.current;
    if (!el) return;
    const next = Math.min(list.length - 1, Math.max(0, idx + delta));
    const child = el.children[next];
    if (child) el.scrollTo({ left: child.offsetLeft - el.offsetLeft, behavior:"smooth" });
    setIdx(next);
  };

  // Keep the counter honest when the user swipes rather than using the buttons.
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    let best = 0, bestDist = Infinity;
    [...el.children].forEach((c, i) => {
      const d = Math.abs((c.offsetLeft - el.offsetLeft) - el.scrollLeft);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    if (best !== idx) setIdx(best);
  };

  if (list.length === 0) {
    return <div style={{ padding:40, textAlign:"center", color:C.dim, fontFamily:F.body, fontSize:14 }}>Every match has been played</div>;
  }

  const cur = list[idx];
  const arrow = (dir, disabled) => (
    <button onClick={()=>go(dir)} disabled={disabled} aria-label={dir < 0 ? "Previous match" : "Next match"} style={{
      width:40, height:40, borderRadius:10, flexShrink:0, cursor: disabled ? "default" : "pointer",
      display:"flex", alignItems:"center", justifyContent:"center",
      border:`1px solid ${disabled ? C.lineSoft : C.line}`, background:C.surface,
      color: disabled ? C.dimmer : C.white,
    }}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={dir < 0 ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} /></svg></button>
  );

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:14, flexWrap:"wrap" }}>
        <div>
          <h2 style={PAGE_TITLE}>Up next</h2>
          <div style={{ ...NUM, fontSize:14, color:C.dim, fontFamily:F.body, marginTop:4 }}>
            {idx + 1} of {list.length} still to play today
          </div>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          {arrow(-1, idx === 0)}
          {arrow(1, idx === list.length - 1)}
          <button onClick={()=>onOpenSchedule(cur)} style={{
            height:40, padding:"0 14px", borderRadius:10, cursor:"pointer", border:`1px solid ${C.line}`,
            background:C.surface, color:C.white, fontFamily:F.body, fontWeight:500, fontSize:14 }}>Open in bracket</button>
        </div>
      </div>

      <div ref={scroller} onScroll={onScroll} style={{
        display:"flex", gap:14, overflowX:"auto", scrollSnapType:"x mandatory",
        paddingBottom:10, scrollbarWidth:"none",
      }}>
        {list.map(m => (
          <div key={m.id} style={{ flex:"0 0 100%", maxWidth:480, scrollSnapAlign:"start", minWidth:0 }}>
            <MatchSlide match={m} result={results[m.id]} pred={predictions[playerId]?.[m.id]}
              playerId={playerId} onPredict={onPredict} now={now} />
          </div>
        ))}
      </div>

      {/* position dots — capped so a 28-match run doesn't become a smear */}
      <div style={{ display:"flex", gap:4, marginTop:8, flexWrap:"wrap", maxWidth:480, justifyContent:"center" }}>
        {list.map((m, i) => (
          Math.abs(i - idx) > 6 ? null : (
            <span key={m.id} style={{
              width: i === idx ? 16 : 5, height:5, borderRadius:3,
              background: i === idx ? C.gold : results[m.id] ? C.lineStrong : C.lineSoft,
              transition:`background-color 0.18s ${EASE}`,
            }} />
          )
        ))}
      </div>

      <div style={{ marginTop:12, fontSize:13, color:C.dim, fontFamily:F.body }}>
        {matchStageLabel(cur)} · {new Date(cur.startTime).toLocaleDateString("en-US", { timeZone:"Asia/Riyadh", weekday:"long", month:"short", day:"numeric" })}
      </div>
    </div>
  );
}

// ─── TEAMS PAGE — every participant and its roster ───────────────────────────
// A team is out once it loses a Lower Bracket match or the Grand Final.
function TeamsPage({ matches, results }) {
  const out = new Set();
  for (const m of matches) {
    const r = results[m.id];
    if (!r?.winner || !(m.round?.startsWith("LB") || m.round === "GF")) continue;
    const loser = r.winner === m.team1 ? m.team2 : r.winner === m.team2 ? m.team1 : null;
    if (loser) out.add(loser);
  }
  const names = Object.keys(TEAMS);
  const groups = [
    { title:"Top 8 seeds", sub:"Bye to UB Round 2", teams:names.filter(n=>TOP_SEEDS.includes(n)) },
    { title:"Seeds 9–24",  sub:"Start in UB Round 1", teams:names.filter(n=>!TOP_SEEDS.includes(n)) },
  ];
  const tag = (text, color) => (
    <span style={{ fontSize:12, fontWeight:500, fontFamily:F.body, color, marginLeft:8, textTransform:"uppercase", letterSpacing:0.4 }}>{text}</span>
  );
  return (
    <div>
      <PageHead eyebrow="Dec 9–13 · London" title="Teams" sub={`${names.length} teams · ${names.length - out.size} still in`} />
      {groups.map(g=>(
        <section key={g.title} style={{ marginBottom:32 }}>
          <div style={{ display:"flex", alignItems:"baseline", gap:10, marginBottom:12 }}>
            <h3 style={{ ...SECTION_TITLE, fontSize:26, margin:0 }}>{g.title}</h3>
            <span style={{ fontSize:14, color:C.gold, fontFamily:F.body, fontWeight:500 }}>{g.sub}</span>
          </div>
          <div style={{ display:"grid", gap:12, gridTemplateColumns:"repeat(auto-fill, minmax(min(100%, 280px), 1fr))" }}>
            {g.teams.map(name=>{
              const r = ROSTERS[name] || { players:[] };
              const t = teamStyle(name);
              const isOut = out.has(name);
              const openQ = r.qual?.includes("Qualifier");
              return (
                <div key={name} style={{ background:C.surface, borderRadius:12, overflow:"hidden",
                                         border:`1px solid ${C.line}`, opacity:isOut?0.5:1 }}>
                  {/* header band: the team's own dark tint, its colour as one line under it */}
                  <div style={{ display:"flex", alignItems:"center", gap:14, padding:"14px 16px", background:t.bg,
                                borderBottom:`2px solid ${t.color}` }}>
                    <LogoTile name={name} size={52} />
                    <div style={{ minWidth:0, flex:1 }}>
                      <div style={{ fontSize:22, lineHeight:1.05, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.white,
                                    textTransform:"uppercase", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{name}</div>
                      <div style={{ fontSize:13, fontFamily:F.body, marginTop:4, color:openQ?C.goldLight:"rgba(237,237,236,0.62)" }}>{r.qual}</div>
                    </div>
                    {isOut&&<span style={chip(C.red, "rgba(229,72,77,0.1)", "rgba(229,72,77,0.35)")}>Out</span>}
                  </div>
                  <div style={{ padding:"12px 16px 14px", display:"grid", gap:2 }}>
                    {r.players.map(p=>(
                      <div key={p} style={{ display:"flex", alignItems:"center", minHeight:28, fontSize:15, fontWeight:500, color:C.white, fontFamily:F.body }}>{p}</div>
                    ))}
                    {((r.subs||[]).length>0||r.coach)&&<div style={{ height:1, background:C.lineSoft, margin:"6px 0" }} />}
                    {(r.subs||[]).map(p=>(
                      <div key={"s"+p} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", minHeight:26, fontSize:14, color:C.muted, fontFamily:F.body }}>{p}{tag("Sub", C.dim)}</div>
                    ))}
                    {r.coach&&(
                      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", minHeight:26, fontSize:14, color:C.muted, fontFamily:F.body }}>{r.coach}{tag("Coach", C.dim)}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <div style={{ fontSize:13, color:C.dim, fontFamily:F.body, marginTop:8 }}>Rosters from Liquipedia</div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [loading,        setLoading]        = useState(true);
  const [players,        setPlayers]        = useState([]);
  const [predictions,    setPredictions]    = useState({});
  const [results,        setResults]        = useState({});
  const [bonusPoints,    setBonusPoints]    = useState([]);
  // Only the manually-seeded slots live in state; the rest of the bracket is
  // derived from results, so a corrected score fixes everything after it.
  const [bracketOverrides, setBracketOverrides] = useState({});
  const kickoffMatches = useMemo(() => resolveBracket(DEFAULT_KICKOFF, results, bracketOverrides), [results, bracketOverrides]);
  const [adminHash,      setAdminHash]      = useState(ADMIN_PASSWORD_HASH);
  const [authId,         setAuthId]         = useState(()=>localStorage.getItem("rlcs_auth")||null);
  const [isAdmin,        setIsAdmin]        = useState(()=>localStorage.getItem("rlcs_admin")==="1");
  const [page,           setPage]           = useState("next");
  const [filterGroup,    setFilterGroup]    = useState("all");
  const [viewingPlayer,  setViewingPlayer]  = useState(null);
  const [newNick,        setNewNick]        = useState("");
  const [editNick,       setEditNick]       = useState({});
  const [adminTab,       setAdminTab]       = useState("players");
  const [lbSearch,       setLbSearch]       = useState("");
  const [othersSearch,   setOthersSearch]   = useState("");
  const [adminSearch,    setAdminSearch]    = useState("");
  const [pwCurrent,      setPwCurrent]      = useState("");
  const [pwNew,          setPwNew]          = useState("");
  const [pwConfirm,      setPwConfirm]      = useState("");
  const [pwMsg,          setPwMsg]          = useState(null); // {ok, text}
  // Groups
  const [groups,           setGroups]           = useState([]);
  const [changeGroupModal, setChangeGroupModal] = useState(false);
  const [cgCode,           setCgCode]           = useState("");
  const [cgPass,           setCgPass]           = useState("");
  const [cgMsg,            setCgMsg]            = useState(null);
  const [cgLoading,        setCgLoading]        = useState(false);
  // Admin groups
  const [newGrpName,       setNewGrpName]       = useState("");
  const [newGrpCode,       setNewGrpCode]       = useState("");
  const [newGrpPass,       setNewGrpPass]       = useState("");
  const [newGrpMsg,        setNewGrpMsg]        = useState(null);
  const [expandedGrp,      setExpandedGrp]      = useState(null);
  // Toasts
  const [toasts,           setToasts]           = useState([]);
  const [dayPodiumOpen,    setDayPodiumOpen]    = useState(false);
  // Admin players sub-tab
  const [playerSort,       setPlayerSort]       = useState("score");
  const [moveGrpOpen,      setMoveGrpOpen]      = useState(null);
  // Admin activity sub-tab
  const [activityFeed,     setActivityFeed]     = useState([]);
  const [recentRegs,       setRecentRegs]       = useState([]);
  // Invite-link join flow — token parsed from URL synchronously so it survives login
  const [pendingJoinToken, setPendingJoinToken] = useState(()=>{
    const m = window.location.pathname.match(INVITE_TOKEN_RE);
    if (m) { sessionStorage.setItem("rlcs_pending_join", m[1]); window.history.replaceState({}, "", "/"); return m[1]; }
    return sessionStorage.getItem("rlcs_pending_join") || null;
  });
  const [joinGroup,        setJoinGroup]        = useState(null); // group row from Supabase
  const [joinLoading,      setJoinLoading]      = useState(false);

  const myIdRef = useRef(authId);
  useEffect(()=>{ myIdRef.current=authId; },[authId]);

  // ── Shared countdown clock — ONE interval for all match cards ──
  const [now, setNow] = useState(()=>Date.now());
  useEffect(()=>{ const iv=setInterval(()=>setNow(Date.now()),1000); return()=>clearInterval(iv); },[]);

  const pillRef = useRef(null);
  const [pillOpen,      setPillOpen]      = useState(false);
  const [cgShowPass,    setCgShowPass]    = useState(false);
  const [pwShowCurrent, setPwShowCurrent] = useState(false);
  const [pwShowNew,     setPwShowNew]     = useState(false);
  const [pwShowConfirm, setPwShowConfirm] = useState(false);

  // Click-outside to close profile pill
  useEffect(()=>{
    if(!pillOpen)return;
    const h=(e)=>{ if(pillRef.current&&!pillRef.current.contains(e.target))setPillOpen(false); };
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[pillOpen]);

  const toast = (msg, type="info") => { const id=Date.now(); setToasts(t=>[...t,{id,msg,type}]); setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4000); };
  const showDayPodium = useCallback((result) => {
    if (result?.match_id !== END_OF_DAY_MATCH_ID) return;
    const marker = result.set_at || `${result.winner}:${result.score1}-${result.score2}`;
    const storageKey = `rlcs_day_podium_${END_OF_DAY_MATCH_ID}`;
    if (localStorage.getItem(storageKey) === marker) return;
    localStorage.setItem(storageKey, marker);
    setDayPodiumOpen(true);
  }, []);

  // ── Activity feed (admin only) ──
  useEffect(()=>{
    if(adminTab!=="activity"||!isAdmin)return;
    const fetch=async()=>{
      const [{data:preds},{data:newPlayers}]=await Promise.all([
        supabase.from("predictions").select("*, players(nickname)").order("updated_at",{ascending:false}).limit(50),
        supabase.from("players").select("*").order("joined_at",{ascending:false}).limit(20),
      ]);
      setActivityFeed(preds||[]);
      setRecentRegs(newPlayers||[]);
    };
    fetch();
    const iv=setInterval(fetch,30000);
    return()=>clearInterval(iv);
  },[adminTab,isAdmin]);

  // ── Resolve pending invite token once auth + data are ready ──
  useEffect(()=>{
    if(!pendingJoinToken||loading||!authId)return;
    (async()=>{
      const{data:grp}=await supabase.from("groups").select("*").eq("invite_token",pendingJoinToken).single();
      if(grp){ setJoinGroup(grp); }
      else{ toast("Invite link is invalid or has been regenerated","error"); sessionStorage.removeItem("rlcs_pending_join"); setPendingJoinToken(null); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[pendingJoinToken,loading,authId]);

  // ── Load all data ──
  useEffect(()=>{
    (async()=>{
      const [{ data:pls },{ data:preds },{ data:res },{ data:bon },{ data:bracket },{ data:settings },{ data:grps }] = await Promise.all([
        supabase.from("players").select("*").order("created_at"),
        supabase.from("predictions").select("*"),
        supabase.from("results").select("*"),
        supabase.from("bonus_points").select("*").order("created_at"),
        supabase.from("results").select("*").like("match_id","bracket_%"),
        supabase.from("app_settings").select("value").eq("key","admin_password_hash").single(),
        supabase.from("groups").select("*").order("created_at"),
      ]);
      if(settings?.value)setAdminHash(settings.value);
      setGroups(grps||[]);
      setPlayers(pls||[]);
      const predMap={};
      (preds||[]).forEach(p=>{
        if(!predMap[p.player_id])predMap[p.player_id]={};
        predMap[p.player_id][p.match_id]={winner:p.winner,score1:p.score1,score2:p.score2};
      });
      setPredictions(predMap);
      const myId=localStorage.getItem("rlcs_auth");
      if(myId){
        const{data:verifiedPlayer}=await supabase.from("players").select("id").eq("id",myId).single();
        if(!verifiedPlayer){
          localStorage.removeItem("rlcs_auth"); localStorage.removeItem("rlcs_admin");
          setAuthId(null); setIsAdmin(false);
        } else {
          await supabase.from("players").update({last_seen:new Date().toISOString()}).eq("id",myId);
          if(predMap[myId])localStorage.setItem(`rlcs_preds_${myId}`,JSON.stringify(predMap[myId]));
        }
      }
      const resMap={};
      (res||[]).forEach(r=>{ resMap[r.match_id]={winner:r.winner,score1:r.score1,score2:r.score2,set_at:r.set_at}; });
      setResults(resMap);
      setBonusPoints(bon||[]);
      await loadBracketTeams();
      setLoading(false);
    })();
  },[]);

  const loadBracketTeams = async () => {
    const { data } = await supabase.from("bracket_teams").select("*");
    if (data && data.length > 0) {
      const overrides = {};
      data.forEach(row => { overrides[row.match_id] = { team1: row.team1, team2: row.team2 }; });
      setBracketOverrides(overrides);
    }
  };

  // ── Realtime ──
  useEffect(()=>{
    const ch=supabase.channel("rlcs-live")
      .on("postgres_changes",{event:"*",schema:"public",table:"players"},({eventType:et,new:n,old:o})=>{
        setPlayers(prev=>et==="INSERT"?[...prev,n]:et==="UPDATE"?prev.map(p=>p.id===n.id?n:p):prev.filter(p=>p.id!==o.id));
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"predictions"},({eventType:et,new:p})=>{
        if((et==="INSERT"||et==="UPDATE")&&p.player_id!==myIdRef.current){
          setPredictions(prev=>({...prev,[p.player_id]:{...(prev[p.player_id]||{}),[p.match_id]:{winner:p.winner,score1:p.score1,score2:p.score2}}}));
        }
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"results"},({eventType:et,new:r,old:o})=>{
        if(et==="INSERT"||et==="UPDATE"){
          setResults(prev=>({...prev,[r.match_id]:{winner:r.winner,score1:r.score1,score2:r.score2,set_at:r.set_at}}));
          showDayPodium(r);
        }
        else setResults(prev=>{const n={...prev};delete n[o.match_id];return n;});
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"bonus_points"},({eventType:et,new:b,old:o})=>{
        if(et==="INSERT")setBonusPoints(prev=>[...prev,b]);
        else if(et==="DELETE")setBonusPoints(prev=>prev.filter(x=>x.id!==o.id));
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"bracket_teams"},({eventType:et,new:r})=>{
        if(et==="INSERT"||et==="UPDATE"){
          setBracketOverrides(prev=>({...prev,[r.match_id]:{team1:r.team1,team2:r.team2}}));
        }
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"groups"},({eventType:et,new:g,old:o})=>{
        setGroups(prev=>et==="INSERT"?[...prev,g]:et==="UPDATE"?prev.map(x=>x.id===g.id?g:x):prev.filter(x=>x.id!==o.id));
      })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"app_settings"},({new:r})=>{
        if(r.key==="admin_password_hash")setAdminHash(r.value);
      })
      .subscribe();
    return()=>supabase.removeChannel(ch);
  },[showDayPodium]);

  useEffect(()=>{ if(authId)localStorage.setItem("rlcs_auth",authId); else localStorage.removeItem("rlcs_auth"); },[authId]);
  useEffect(()=>{ if(isAdmin)localStorage.setItem("rlcs_admin","1"); else localStorage.removeItem("rlcs_admin"); },[isAdmin]);

  useEffect(()=>{
    if(!authId||loading)return;
    const backup=localStorage.getItem(`rlcs_preds_${authId}`);
    if(!backup)return;
    try{
      const bp=JSON.parse(backup);
      setPredictions(prev=>({...prev,[authId]:{...bp,...(prev[authId]||{})}}));
    }catch{}
  },[authId,loading]);

  const logout=()=>{
    if(authId)localStorage.removeItem(`rlcs_preds_${authId}`);
    localStorage.removeItem("rlcs_auth");
    localStorage.removeItem("rlcs_admin");
    setAuthId(null); setIsAdmin(false); setPage("next");
  };

  const handlePredict=useCallback(async(matchId,pred)=>{
    if(!authId)return;
    setPredictions(prev=>{ const u={...prev,[authId]:{...(prev[authId]||{}),[matchId]:pred}}; localStorage.setItem(`rlcs_preds_${authId}`,JSON.stringify(u[authId])); return u; });
    await supabase.from("predictions").upsert({player_id:authId,match_id:matchId,winner:pred.winner,score1:pred.score1,score2:pred.score2,updated_at:new Date().toISOString()},{onConflict:"player_id,match_id"});
  },[authId]);

  const handleSetResult=useCallback(async(matchId,result)=>{
    if(result===null){ setResults(prev=>{const n={...prev};delete n[matchId];return n;}); await supabase.from("results").delete().eq("match_id",matchId); toast("Result cleared","info"); }
    else{
      const c={winner:result.winner,score1:result.score1,score2:result.score2,set_at:new Date().toISOString()};
      setResults(prev=>({...prev,[matchId]:c}));
      await supabase.from("results").upsert({match_id:matchId,...c},{onConflict:"match_id"});
      showDayPodium({match_id:matchId,...c});
      toast(`Result set: ${result.score1}–${result.score2}`,"success");
    }
  },[toast,showDayPodium]);

  const handleUpdateBracketTeams=async(matchId,team1,team2)=>{
    setBracketOverrides(prev=>({...prev,[matchId]:{team1,team2}}));
    await supabase.from("bracket_teams").upsert({match_id:matchId,team1,team2},{onConflict:"match_id"});
  };

  const handleAddBonus=async(playerId,amount,reason)=>{ const cleanReason=sanitize(reason||"",200)||null; const{data,error}=await supabase.from("bonus_points").insert({player_id:playerId,amount,reason:cleanReason}).select().single(); if(!error&&data){setBonusPoints(prev=>[...prev,data]);toast(`Bonus ${amount>0?"+":""}${amount} pts added`,"success");}else if(error)toast("Failed to add bonus: "+error.message,"error"); };
  const handleDeleteBonus=async(id)=>{ setBonusPoints(prev=>prev.filter(b=>b.id!==id)); await supabase.from("bonus_points").delete().eq("id",id); };
  const handleAddPlayer=async()=>{ const nick=sanitize(newNick.trim(),20);if(!nick)return; const id=`p_${Date.now()}_${Math.random().toString(36).slice(2,6)}`; const{error}=await supabase.from("players").insert({id,nickname:nick}); if(!error){setNewNick("");toast(`Player "${nick}" added`,"success");}else toast("Failed to add player: "+error.message,"error"); };
  const handleDeletePlayer=async(id)=>{ if(!window.confirm("Delete player?"))return; const p=players.find(x=>x.id===id); await supabase.from("players").delete().eq("id",id); toast(`Player "${p?.nickname}" deleted`,"info"); };
  const handleRename=async(id,nickname)=>{ const cleanNick=sanitize(nickname,20); setPlayers(prev=>prev.map(p=>p.id===id?{...p,nickname:cleanNick}:p)); await supabase.from("players").update({nickname:cleanNick}).eq("id",id); setEditNick(n=>{const c={...n};delete c[id];return c;}); toast(`Renamed to "${cleanNick}"`,"success"); };
  const handleMoveToGroup=async(playerId,groupId)=>{ setPlayers(prev=>prev.map(p=>p.id===playerId?{...p,group_id:groupId}:p)); await supabase.from("players").update({group_id:groupId}).eq("id",playerId); setMoveGrpOpen(null); const grpName=groupId==="public"?"Public":groups.find(g=>g.id===groupId)?.name||groupId; toast(`Moved to group: ${grpName}`,"success"); };

  const handleChangeAdminPassword=async()=>{
    setPwMsg(null);
    if(!pwNew||pwNew.length<8){setPwMsg({ok:false,text:"New password must be at least 8 characters."});return;}
    if(pwNew!==pwConfirm){setPwMsg({ok:false,text:"New passwords do not match."});return;}
    const currentHash=await hashPassword(pwCurrent);
    if(currentHash!==adminHash){setPwMsg({ok:false,text:"Current password is incorrect."});return;}
    const newHash=await hashPassword(pwNew);
    const{error}=await supabase.from("app_settings").upsert({key:"admin_password_hash",value:newHash},{onConflict:"key"});
    if(error){setPwMsg({ok:false,text:"Failed to save: "+error.message});return;}
    setAdminHash(newHash);
    setPwCurrent(""); setPwNew(""); setPwConfirm("");
    setPwMsg({ok:true,text:"Password updated successfully."});
  };

  const handleChangeGroup = async () => {
    setCgMsg(null);
    if (!cgCode.trim()) { setCgMsg({ ok:false, text:"Enter a group code." }); return; }
    setCgLoading(true);
    const { data:grp } = await supabase.from("groups").select("*").ilike("id", cgCode.trim()).single();
    if (!grp) { setCgMsg({ ok:false, text:"Group not found." }); setCgLoading(false); return; }
    const gHash = await hashPassword(cgPass);
    if (gHash !== grp.password_hash) { setCgMsg({ ok:false, text:"Wrong group password." }); setCgLoading(false); return; }
    await supabase.from("players").update({ group_id:grp.id }).eq("id", authId);
    setPlayers(prev => prev.map(p => p.id===authId ? { ...p, group_id:grp.id } : p));
    setCgLoading(false); setChangeGroupModal(false); setCgCode(""); setCgPass("");
  };

  const handleCreateGroup = async () => {
    setNewGrpMsg(null);
    const cleanName = sanitize(newGrpName.trim(), 30);
    const cleanCode = sanitize(newGrpCode.trim(), 20).toLowerCase();
    if (!cleanName) { setNewGrpMsg({ ok:false, text:"Enter a group name." }); return; }
    if (!cleanCode) { setNewGrpMsg({ ok:false, text:"Enter a group code." }); return; }
    if (newGrpPass.length < 4) { setNewGrpMsg({ ok:false, text:"Password must be at least 4 characters." }); return; }
    const hash = await hashPassword(newGrpPass);
    const { error } = await supabase.from("groups").insert({ id:cleanCode, name:cleanName, password_hash:hash, is_private:true });
    if (error) { setNewGrpMsg({ ok:false, text:error.code==="23505"?"Code already in use.":"Error: "+error.message }); return; }
    setNewGrpName(""); setNewGrpCode(""); setNewGrpPass("");
    setNewGrpMsg({ ok:true, text:"Group created!" });
    toast(`Group "${cleanName}" created`,"success");
  };

  const handleDeleteGroup = async (groupId) => {
    const grpName=groups.find(g=>g.id===groupId)?.name||groupId;
    if (!window.confirm(`Delete group "${grpName}"? All members will be moved to Public.`)) return;
    await supabase.from("players").update({ group_id:"public" }).eq("group_id", groupId);
    setPlayers(prev => prev.map(p => p.group_id===groupId ? { ...p, group_id:"public" } : p));
    await supabase.from("groups").delete().eq("id", groupId);
    toast(`Group "${grpName}" deleted`,"info");
  };

  const handleJoinByToken = async () => {
    if(!joinGroup||!authId)return;
    setJoinLoading(true);
    await supabase.from("players").update({group_id:joinGroup.id}).eq("id",authId);
    setPlayers(prev=>prev.map(p=>p.id===authId?{...p,group_id:joinGroup.id}:p));
    const name=joinGroup.name;
    setJoinGroup(null); setPendingJoinToken(null); sessionStorage.removeItem("rlcs_pending_join");
    setJoinLoading(false);
    toast(`Joined "${name}"!`,"success");
    setPage("mygroup");
  };

  const handleRegenerateInviteToken = async (groupId) => {
    const newToken = crypto.randomUUID();
    const{error}=await supabase.from("groups").update({invite_token:newToken}).eq("id",groupId);
    if(!error){ setGroups(prev=>prev.map(g=>g.id===groupId?{...g,invite_token:newToken}:g)); toast("Invite link regenerated","success"); }
  };

  const resolvedMatches = kickoffMatches;
  // Only matches with two known teams belong in counts and scoring. A result
  // must also name one of those teams, which prevents stale rows left behind
  // under reused match IDs from awarding points in the current tournament.
  const scorableMatches = useMemo(() => resolvedMatches.filter(m=>!hasTBD(m)), [resolvedMatches]);
  const scorableMatchIds = useMemo(() => new Set(scorableMatches.map(m=>m.id)), [scorableMatches]);
  const scorableResults = useMemo(() => Object.fromEntries(scorableMatches.flatMap(m => {
    const r = results[m.id];
    return r && (r.winner===m.team1 || r.winner===m.team2) ? [[m.id,r]] : [];
  })), [scorableMatches, results]);
  const getPredCount=(pid)=>Object.keys(predictions[pid]||{}).filter(id=>scorableMatchIds.has(id)).length;
  const getPredScore =(pid)=>scorableMatches.reduce((t,m)=>t+calcScore(predictions[pid]?.[m.id],scorableResults[m.id]),0);
  const getBonusTotal=(pid)=>bonusPoints.filter(b=>b.player_id===pid).reduce((t,b)=>t+b.amount,0);
  const getTotalScore=(pid)=>getPredScore(pid)+getBonusTotal(pid);
  const leaderboard=[...players].map(p=>({...p,score:getTotalScore(p.id),predScore:getPredScore(p.id),bonus:getBonusTotal(p.id)})).sort((a,b)=>b.score-a.score);
  const myPlayer=players.find(p=>p.id===authId);
  const myGroup=myPlayer?.group_id&&myPlayer.group_id!=="public"?groups.find(g=>g.id===myPlayer.group_id)||null:null;

  if(loading)return <LoadingScreen />;
  if(!authId&&!isAdmin)return <LoginScreen players={players} onLogin={id=>{setAuthId(id);setIsAdmin(false);}} onAdminLogin={()=>{setIsAdmin(true);setAuthId(null);}} adminHash={adminHash} />;

  const NAV=[
    {id:"next",        label:"Up Next"},
    {id:"upper",       label:"Upper Bracket"},
    {id:"lower",       label:"Lower Bracket"},
    {id:"schedule",    label:"Schedule"},
    {id:"teams",       label:"Teams"},
    ...(myGroup&&!isAdmin?[{id:"mygroup",label:"My Group"}]:[]),
    {id:"leaderboard", label:"Standings"},
    {id:"others",      label:"Others' Picks"},
    {id:"halloffame",  label:"Hall of Fame"},
    ...(isAdmin?[{id:"admin",label:"Admin"}]:[]),
  ];

  return (
    <div style={{ minHeight:"100vh", background:PAGE_BG, color:C.white, fontFamily:F.body, position:"relative" }}>

      {/* HEADER */}
      <header style={{ position:"sticky",top:0,zIndex:100,background:HEADER_BG,padding:"16px 20px 0" }}>
        <div style={{ maxWidth:1440,margin:"0 auto" }}>
          <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12,flexWrap:"wrap",gap:12 }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:24,lineHeight:1,fontWeight:700,fontStyle:"italic",fontFamily:F.main,color:C.white,letterSpacing:0.2,textTransform:"uppercase" }}>
                RLCS Club Championship <span style={{ color:C.gold }}>Kick-Off</span>
              </div>
              <div style={{ ...NUM,fontSize:12,color:C.dim,fontFamily:F.body,marginTop:6 }}>Dec 9–13 · Copper Box Arena, London · $300,000 · 24 teams</div>
            </div>
            {/* Profile Pill Dropdown */}
            <div ref={pillRef} style={{ position:"relative" }}>
              <button onClick={()=>setPillOpen(v=>!v)} aria-expanded={pillOpen} style={{ display:"flex",alignItems:"center",gap:8,background:C.surface,border:`1px solid ${C.line}`,borderRadius:8,padding:"4px 10px 4px 4px",cursor:"pointer",userSelect:"none",color:C.white }}>
                <div style={{ width:26,height:26,borderRadius:6,background:isAdmin?"rgba(224,118,43,0.16)":"rgba(59,164,232,0.16)",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:600,fontSize:14,color:isAdmin?C.gold:C.blue,fontFamily:F.main }}>{isAdmin?"A":myPlayer?.nickname[0].toUpperCase()}</div>
                <span style={{ fontSize:14,fontFamily:F.main,fontWeight:600,color:C.white,letterSpacing:0.3 }}>{isAdmin?"Admin":myPlayer?.nickname}</span>
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={C.dim} strokeWidth="2" strokeLinecap="round" style={{ transform:pillOpen?"rotate(180deg)":"none",transition:`transform 0.15s ${EASE}` }}><path d="m6 9 6 6 6-6"/></svg>
              </button>
              {pillOpen&&(
                <div style={{ position:"absolute",top:"calc(100% + 6px)",right:0,background:C.surface,border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,padding:8,minWidth:200,boxShadow:"0 8px 30px rgba(0,0,0,0.6)",zIndex:999 }}>
                  {/* User info */}
                  <div style={{ padding:"10px 12px",borderBottom:"1px solid rgba(255,255,255,0.06)",marginBottom:6 }}>
                    <div style={{ display:"flex",alignItems:"center",gap:10 }}>
                      <div style={{ width:36,height:36,borderRadius:8,background:isAdmin?"rgba(224,118,43,0.2)":"rgba(59,164,232,0.15)",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:600,fontSize:16,color:isAdmin?C.gold:C.blue,fontFamily:F.main,flexShrink:0 }}>{isAdmin?"A":myPlayer?.nickname[0].toUpperCase()}</div>
                      <div>
                        <div style={{ fontSize:13,fontWeight:600,fontFamily:F.main,color:C.white,letterSpacing:0.5 }}>{isAdmin?"Admin":myPlayer?.nickname}</div>
                        {isAdmin
                          ? <div style={{ fontSize:12,color:C.dim,fontFamily:F.body,marginTop:2 }}>Full access</div>
                          : <div style={{ fontSize:12,color:C.dim,fontFamily:F.body,marginTop:2,display:"flex",alignItems:"center",gap:4 }}>{myGroup?<><Icon name="home" size={12} />{myGroup.name}</>:"Public league"}</div>
                        }
                      </div>
                      {!isAdmin&&(
                        <div style={{ marginLeft:"auto",background:"rgba(59,164,232,0.15)",border:"1px solid rgba(59,164,232,0.3)",borderRadius:6,padding:"2px 8px",fontSize:11,fontWeight:600,fontFamily:F.main,color:C.blue }}>{getTotalScore(authId)} pts</div>
                      )}
                    </div>
                  </div>
                  {/* Actions */}
                  {!isAdmin&&(
                    <button onClick={()=>{ setPillOpen(false); setCgCode(""); setCgPass(""); setCgShowPass(false); setCgMsg(null); setChangeGroupModal(true); }} style={{ width:"100%",textAlign:"left",display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"none",border:"none",color:C.muted,fontFamily:F.main,fontWeight:600,fontSize:12,cursor:"pointer",borderRadius:7,transition:"background 0.1s" }}
                      onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.05)"} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                      <Icon name="home" /> Change group
                    </button>
                  )}
                  <button onClick={()=>{ setPillOpen(false); logout(); }} style={{ width:"100%",textAlign:"left",display:"flex",alignItems:"center",gap:8,padding:"8px 12px",background:"none",border:"none",color:C.red,fontFamily:F.main,fontWeight:600,fontSize:12,cursor:"pointer",borderRadius:7,transition:"background 0.1s" }}
                    onMouseEnter={e=>e.currentTarget.style.background="rgba(224,118,43,0.08)"} onMouseLeave={e=>e.currentTarget.style.background="none"}>
                    <Icon name="logout" /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
          <nav style={{ display:"flex",gap:4,flexWrap:"wrap",marginLeft:-12 }}>
            {NAV.map(n=>(
              <button key={n.id} onClick={()=>setPage(n.id)} aria-current={page===n.id?"page":undefined} style={{ padding:"8px 12px 10px",border:"none",cursor:"pointer",background:"transparent",color:page===n.id?C.white:C.muted,fontFamily:F.main,fontWeight:600,fontSize:14,letterSpacing:0.4,textTransform:"uppercase",borderBottom:page===n.id?`2px solid ${C.gold}`:"2px solid transparent",transition:`color 0.15s ${EASE}, border-color 0.15s ${EASE}` }}>{n.label}</button>
            ))}
          </nav>
        </div>
        <TornEdge color={HEADER_BG} style={{ position:"absolute",left:0,right:0,bottom:-9 }} />
      </header>

      {/* MOMENTUM STRIP */}
      {!scorableResults[GRAND_FINAL_ID]?.winner && <MomentumStrip now={now} results={scorableResults} totalMatches={scorableMatches.length} />}

      {/* PAGE CONTENT */}
      <div style={{ position:"relative",zIndex:1,maxWidth:1440,margin:"0 auto",padding:"24px 20px 40px" }}>

        {/* UP NEXT */}
        {page==="next"&&(
          <UpNextPage matches={resolvedMatches} predictions={predictions} results={scorableResults}
            playerId={isAdmin?null:authId} onPredict={handlePredict} now={now}
            onOpenSchedule={(match)=>{
              setPage(match.round?.startsWith("LB") ? "lower" : "upper");
            }} />
        )}

        {/* UPPER BRACKET */}
        {page==="upper"&&(
          <UpperBracketPage matches={kickoffMatches} predictions={predictions} results={scorableResults}
            playerId={isAdmin?null:authId} onPredict={handlePredict} now={now} isAdmin={isAdmin} />
        )}

        {/* LOWER BRACKET */}
        {page==="lower"&&(
          <LowerBracketPage matches={kickoffMatches} predictions={predictions} results={scorableResults}
            playerId={isAdmin?null:authId} onPredict={handlePredict} now={now} isAdmin={isAdmin} />
        )}

        {/* SCHEDULE */}
        {page==="schedule"&&(
          <KickoffSchedulePage matches={kickoffMatches} predictions={predictions} results={scorableResults}
            playerId={isAdmin?null:authId} onPredict={handlePredict} now={now} />
        )}

        {/* TEAMS */}
        {page==="teams"&&<TeamsPage matches={kickoffMatches} results={scorableResults} />}

        {/* MY GROUP */}
        {page==="mygroup"&&myGroup&&(()=>{
          const grpMembers=players.filter(p=>p.group_id===myGroup.id);
          const grpLb=[...grpMembers].map(p=>({...p,score:getTotalScore(p.id),predScore:getPredScore(p.id),bonus:getBonusTotal(p.id)})).sort((a,b)=>b.score-a.score);
          return (
            <MyGroupPage myGroup={myGroup} members={grpMembers} rows={grpLb} authId={authId}
              predictions={predictions} results={scorableResults}
              allMatches={scorableMatches} now={now} inviteBase={INVITE_BASE} />
          );
        })()}


        {/* LEADERBOARD */}
        {page==="leaderboard"&&(
          <div>
            <PageHead eyebrow="Kick-Off leaderboard" title="Standings" sub={`${players.length} player${players.length!==1?"s":""} · Updates live`} />
            <input value={lbSearch} onChange={e=>setLbSearch(e.target.value)} placeholder="Search players"
              style={{ ...inputStyle({ width:"100%", padding:"0 14px", height:44, fontSize:14, marginBottom:16, boxSizing:"border-box", borderRadius:10 }) }} />
            <StandingsList
              rows={leaderboard.filter(p=>!lbSearch||p.nickname.toLowerCase().includes(lbSearch.toLowerCase()))}
              authId={authId}
              groupLabelFor={(p)=>{ const g=p.group_id&&p.group_id!=="public"?groups.find(x=>x.id===p.group_id):null;
                                    return g ? (isAdmin||p.group_id===myGroup?.id ? g.name : "Private") : null; }}
              predCountFor={(p)=>getPredCount(p.id)}
              totalMatches={scorableMatches.length}
              showPodium={!lbSearch} />
            {isAdmin&&Object.keys(scorableResults).length>0&&(
              <div style={{ marginTop:28 }}>
                <h3 style={SECTION_TITLE}>Match breakdown</h3>
                <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginBottom:12 }}>Latest result first</div>
                <div style={{ overflowX:"auto",background:C.surface,border:`1px solid ${C.line}`,borderRadius:12 }}>
                  <table style={{ ...NUM,width:"100%",borderCollapse:"collapse",fontSize:13,fontFamily:F.body }}>
                    <thead><tr style={{ borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
                      <th style={{ textAlign:"left",padding:"8px 12px",color:C.muted,letterSpacing:1 }}>Match</th>
                      <th style={{ textAlign:"center",padding:"8px 12px",color:C.muted,letterSpacing:1 }}>Score</th>
                      {players.map(p=><th key={p.id} style={{ textAlign:"center",padding:"8px 12px",color:p.id===authId?C.blue:C.muted,letterSpacing:0.5 }}>{p.nickname}</th>)}
                    </tr></thead>
                    <tbody>
                      {scorableMatches
                        .filter(m=>scorableResults[m.id])
                        .sort((a,b)=>resultRecordedAt(b,scorableResults[b.id])-resultRecordedAt(a,scorableResults[a.id]))
                        .map(m=>(
                        <tr key={m.id} style={{ borderBottom:"1px solid rgba(255,255,255,0.04)" }}>
                          <td style={{ padding:"8px 12px",color:C.dim,whiteSpace:"nowrap" }}>
                            {m.team1} vs {m.team2}
                            <span style={{ color:C.dim,marginLeft:8,fontSize:12 }}>{m.group?`${m.group} · `:""}{m.label}</span>
                          </td>
                          <td style={{ textAlign:"center",padding:"8px 12px",color:C.muted }}>{scorableResults[m.id].score1}–{scorableResults[m.id].score2}</td>
                          {players.map(p=>{const s=calcScore(predictions[p.id]?.[m.id],scorableResults[m.id]);const has=!!predictions[p.id]?.[m.id];return<td key={p.id} style={{ textAlign:"center",padding:"8px 12px",fontWeight:600,color:!has?"rgba(255,255,255,0.1)":s===3?C.green:s===1?C.goldLight:"rgba(255,255,255,0.25)" }}>{has?`+${s}`:"—"}</td>;})}
                        </tr>
                      ))}
                      {players.some(p=>getBonusTotal(p.id)!==0)&&(
                        <tr style={{ borderTop:`2px solid rgba(255,255,255,0.08)` }}>
                          <td colSpan={2} style={{ padding:"8px 12px",color:C.muted }}>Bonus</td>
                          {players.map(p=>{const b=getBonusTotal(p.id);return<td key={p.id} style={{ textAlign:"center",padding:"8px 12px",fontWeight:600,color:b>0?C.green:b<0?C.red:C.dim,fontFamily:F.main }}>{b!==0?(b>0?"+":"")+b:"—"}</td>;})}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* OTHERS' PICKS */}
        {page==="others"&&(
          <OthersPicksPage players={players} authId={authId} predictions={predictions} results={scorableResults}
            allMatches={resolvedMatches} now={now} totalFor={getTotalScore}
            search={othersSearch} setSearch={setOthersSearch}
            selectedId={viewingPlayer} setSelectedId={setViewingPlayer} />
        )}

        {/* HALL OF FAME */}
        {page==="halloffame"&&(
          <div>
            <PageHead eyebrow="Past events" title="Hall of fame" sub="Champions and top predictors from past events" />
            <div style={{ display:"grid", gap:16, gridTemplateColumns:"repeat(auto-fill, minmax(min(100%, 340px), 1fr))" }}>
              {HALL_OF_FAME.map(h=>{
                const t = teamStyle(h.team);
                return (
                  <div key={h.event} style={{ background:C.surface, borderRadius:16, overflow:"hidden", border:`1px solid ${C.line}` }}>
                    {/* champion: the team's own tint, its logo large */}
                    <div style={{ background:t.bg, borderBottom:`2px solid ${t.color}`, padding:"18px 20px", display:"flex", alignItems:"center", gap:16 }}>
                      <LogoTile name={h.team} size={72} />
                      <div style={{ minWidth:0 }}>
                        <div style={{ fontSize:13, fontWeight:600, fontFamily:F.main, color:C.goldLight, letterSpacing:0.6, textTransform:"uppercase" }}>{h.event}</div>
                        <div style={{ fontSize:30, lineHeight:1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.white, textTransform:"uppercase", marginTop:6 }}>{h.team}</div>
                        <div style={{ fontSize:13, fontFamily:F.body, color:"rgba(237,237,236,0.62)", marginTop:4 }}>Champion</div>
                      </div>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:12, padding:"14px 20px" }}>
                      <div style={{ width:40, height:40, borderRadius:8, background:C.goldDeep, color:C.goldLight, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><Icon name="trophy" size={20} /></div>
                      <div>
                        <div style={{ fontSize:13, color:C.dim, fontFamily:F.body }}>Top predictor</div>
                        <div style={{ fontSize:22, lineHeight:1.1, fontWeight:700, fontStyle:"italic", fontFamily:F.main, color:C.goldLight }}>{h.predictor}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ADMIN */}
        {page==="admin"&&isAdmin&&(
          <div>
            {/* Stats bar */}
            <PageHead eyebrow="Kick-Off · Admin only" title="Admin" />
            <div style={{ display:"flex",gap:8,marginBottom:24,flexWrap:"wrap" }}>
              {[
                {label:"Players",  val:players.length},
                {label:"Private groups", val:groups.filter(g=>g.id!=="public").length},
                {label:"Predictions",val:players.reduce((t,p)=>t+getPredCount(p.id),0)},
                {label:"Results set",    val:Object.keys(scorableResults).length},
              ].map(({label,val})=>(
                <div key={label} style={{ background:C.surface,border:`1px solid ${C.line}`,borderRadius:12,padding:16,flex:1,minWidth:120 }}>
                  <div style={{ ...NUM,fontSize:36,lineHeight:1,fontWeight:700,fontStyle:"italic",fontFamily:F.main,color:C.white }}>{val}</div>
                  <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginTop:6 }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Sub-tabs */}
            <div style={{ display:"flex",gap:4,marginBottom:24,background:C.surface,border:"1px solid rgba(255,255,255,0.06)",borderRadius:10,padding:4,flexWrap:"wrap" }}>
              {[{id:"players",label:"Players",icon:"users"},{id:"groups",label:"Groups",icon:"home"},{id:"bracket",label:"Bracket",icon:"trophy"},{id:"results",label:"Results",icon:"target"},{id:"bonus",label:"Bonus",icon:"star"},{id:"activity",label:"Activity",icon:"chart"}].map(t=>(
                <button key={t.id} onClick={()=>setAdminTab(t.id)} aria-pressed={adminTab===t.id} style={{ flex:1,height:36,display:"flex",alignItems:"center",justifyContent:"center",gap:6,borderRadius:6,border:"none",cursor:"pointer",background:adminTab===t.id?C.surfaceHi:"transparent",boxShadow:adminTab===t.id?`inset 0 0 0 1px ${C.line}`:"none",color:adminTab===t.id?C.white:C.muted,fontFamily:F.body,fontWeight:500,fontSize:14,transition:`background-color 0.15s ${EASE}, color 0.15s ${EASE}`,minWidth:96 }}><Icon name={t.icon} />{t.label}</button>
              ))}
            </div>

            {/* Players */}
            {adminTab==="players"&&(()=>{
              const filtered=players.filter(p=>!adminSearch||p.nickname.toLowerCase().includes(adminSearch.toLowerCase()));
              const sorted=[...filtered].sort((a,b)=>
                playerSort==="name"   ? a.nickname.localeCompare(b.nickname) :
                playerSort==="joined" ? new Date(b.joined_at||0)-new Date(a.joined_at||0) :
                playerSort==="seen"   ? new Date(b.last_seen||0)-new Date(a.last_seen||0) :
                getTotalScore(b.id)-getTotalScore(a.id)
              );
              return (
                <div>
                  <div style={{ display:"flex",gap:8,marginBottom:10,flexWrap:"wrap" }}>
                    <input value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder="Search players"
                      style={{ ...inputStyle({ flex:1, padding:"9px 14px", fontSize:13, boxSizing:"border-box", minWidth:160 }) }} />
                    <select value={playerSort} onChange={e=>setPlayerSort(e.target.value)}
                      style={{ ...inputStyle({ padding:"9px 12px", fontSize:12, cursor:"pointer" }) }}>
                      <option value="score">By score</option>
                      <option value="name">By name</option>
                      <option value="joined">By join date</option>
                      <option value="seen">By last seen</option>
                    </select>
                  </div>
                  <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginBottom:8 }}>{sorted.length} player{sorted.length!==1?"s":""} total</div>
                  {sorted.map(p=>{
                    const pGrpObj=p.group_id&&p.group_id!=="public"?groups.find(g=>g.id===p.group_id):null;
                    const predCount=getPredCount(p.id);
                    return (
                      <div key={p.id} style={{ background:C.surface,border:"1px solid rgba(255,255,255,0.07)",borderRadius:10,padding:"10px 14px",marginBottom:8 }}>
                        <div style={{ display:"flex",alignItems:"center",gap:10,flexWrap:"wrap" }}>
                          <div style={{ width:32,height:32,borderRadius:8,background:C.surfaceHi,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:600,fontSize:15,color:C.muted,fontFamily:F.main,flexShrink:0 }}>{p.nickname[0].toUpperCase()}</div>
                          <div style={{ flex:1,minWidth:120 }}>
                            <div style={{ display:"flex",alignItems:"center",gap:6,flexWrap:"wrap" }}>
                              <span style={{ fontSize:16,fontWeight:600,fontFamily:F.main,color:C.white }}>{p.nickname}</span>
                              {pGrpObj&&<Badge text={pGrpObj.name} color={C.goldLight} fill="rgba(224,118,43,0.12)" line="rgba(224,118,43,0.3)" />}
                            </div>
                            <div style={{ ...NUM,fontSize:13,color:C.dim,fontFamily:F.body,marginTop:2,display:"flex",gap:12,flexWrap:"wrap" }}>
                              <span style={{ color:C.muted }}>{getTotalScore(p.id)} pts</span>
                              <span>{predCount}/{scorableMatches.length} preds</span>
                              {p.joined_at&&<span>Joined {timeAgo(p.joined_at)}</span>}
                              {p.last_seen&&<span>Seen {timeAgo(p.last_seen)}</span>}
                            </div>
                          </div>
                          {editNick[p.id]!==undefined?(
                            <div style={{ display:"flex",gap:6 }}>
                              <input value={editNick[p.id]} onChange={e=>setEditNick(n=>({...n,[p.id]:e.target.value}))} autoFocus onKeyDown={e=>{if(e.key==="Enter")handleRename(p.id,editNick[p.id]||p.nickname);}}
                                style={{ ...inputStyle({ padding:"5px 10px", fontSize:13, width:130 }) }} />
                              <button onClick={()=>handleRename(p.id,editNick[p.id]||p.nickname)} aria-label="Save name" style={{ ...BTN.primarySm, padding:"0 8px", lineHeight:0 }}><Icon name="check" /></button>
                              <button onClick={()=>setEditNick(n=>{const c={...n};delete c[p.id];return c;})} aria-label="Cancel" style={{ ...BTN.secondarySm, padding:"0 8px", lineHeight:0 }}><Icon name="x" /></button>
                            </div>
                          ):(
                            <div style={{ display:"flex",gap:6,alignItems:"center",flexWrap:"wrap" }}>
                              {moveGrpOpen===p.id?(
                                <select autoFocus onChange={e=>handleMoveToGroup(p.id,e.target.value)} onBlur={()=>setMoveGrpOpen(null)}
                                  style={{ ...inputStyle({ padding:"4px 8px", fontSize:12, cursor:"pointer" }) }} defaultValue="">
                                  <option value="" disabled>Move to…</option>
                                  <option value="public">Public</option>
                                  {groups.filter(g=>g.id!=="public").map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
                                </select>
                              ):(
                                <button onClick={()=>setMoveGrpOpen(p.id)} style={BTN.secondarySm}><Icon name="home" size={14} />Group</button>
                              )}
                              <button onClick={()=>setEditNick(n=>({...n,[p.id]:p.nickname}))} style={BTN.secondarySm}>Rename</button>
                              <button onClick={()=>handleDeletePlayer(p.id)} style={BTN.dangerSm}>Delete</button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ display:"flex",gap:8,marginTop:10 }}>
                    <input value={newNick} onChange={e=>setNewNick(e.target.value)} placeholder="New player nickname" onKeyDown={e=>{if(e.key==="Enter")handleAddPlayer();}}
                      style={{ ...inputStyle({ flex:1, height:40, padding:"0 14px", fontSize:14 }) }} />
                    <button onClick={handleAddPlayer} style={BTN.primary}>Add player</button>
                  </div>
                </div>
              );
            })()}

            {/* Groups */}
            {adminTab==="groups"&&(
              <div>
                {/* Stats */}
                <div style={{ display:"flex",gap:10,marginBottom:20,flexWrap:"wrap" }}>
                  {[
                    {label:"Private groups", val:groups.filter(g=>g.id!=="public").length},
                    {label:"Members in groups", val:players.filter(p=>p.group_id&&p.group_id!=="public").length},
                  ].map(({label,val})=>(
                    <div key={label} style={{ background:C.surface,border:`1px solid ${C.line}`,borderRadius:12,padding:16,flex:1,minWidth:120 }}>
                      <div style={{ ...NUM,fontSize:28,lineHeight:1,fontWeight:600,fontFamily:F.main,color:C.white }}>{val}</div>
                      <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginTop:6 }}>{label}</div>
                    </div>
                  ))}
                </div>

                {/* Group list */}
                {groups.filter(g=>g.id!=="public").length===0&&(
                  <div style={{ textAlign:"center",color:C.dim,padding:32,fontFamily:F.body,fontSize:14 }}>No private groups yet</div>
                )}
                {groups.filter(g=>g.id!=="public").map(g=>{
                  const members=players.filter(p=>p.group_id===g.id);
                  const isExpanded=expandedGrp===g.id;
                  return (
                    <div key={g.id} style={{ background:C.surface,border:"1px solid rgba(255,255,255,0.08)",borderRadius:12,padding:"14px 16px",marginBottom:10 }}>
                      <div style={{ display:"flex",alignItems:"center",gap:10,flexWrap:"wrap" }}>
                        <div onClick={()=>setExpandedGrp(isExpanded?null:g.id)} style={{ flex:1,cursor:"pointer" }}>
                          <div style={{ fontSize:18,fontWeight:600,fontFamily:F.main,color:C.white,letterSpacing:0.3 }}>{g.name}</div>
                          <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginTop:2 }}>
                            Code: <span style={{ color:C.white }}>{g.id}</span> · {members.length} member{members.length!==1?"s":""} · {new Date(g.created_at).toLocaleDateString()}
                          </div>
                        </div>
                        <button onClick={()=>{ navigator.clipboard.writeText(g.id); toast("Code copied","info"); }}
                          style={BTN.secondarySm}>
                          Copy code
                        </button>
                        {g.invite_token&&(
                          <button onClick={()=>{ navigator.clipboard.writeText(`${INVITE_BASE}/${g.invite_token}`); toast("Invite link copied","success"); }}
                            style={BTN.secondarySm}>
                            <Icon name="link" size={14} />Copy link
                          </button>
                        )}
                        <button onClick={()=>{ if(window.confirm(`Regenerate invite link for "${g.name}"?`))handleRegenerateInviteToken(g.id); }}
                          aria-label="Regenerate invite link" title="Regenerate invite link" style={{ ...BTN.secondarySm, padding:"0 8px", lineHeight:0 }}>
                          <Icon name="refresh" size={14} />
                        </button>
                        <button onClick={()=>handleDeleteGroup(g.id)}
                          style={BTN.dangerSm}>
                          Delete
                        </button>
                        <button onClick={()=>setExpandedGrp(isExpanded?null:g.id)}
                          aria-expanded={isExpanded} aria-label="Show members" style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",padding:6,lineHeight:0,borderRadius:6 }}>
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" style={{ transform:isExpanded?"rotate(180deg)":"none",transition:`transform 0.15s ${EASE}` }}><path d="m6 9 6 6 6-6"/></svg>
                        </button>
                      </div>
                      {isExpanded&&(
                        <div style={{ marginTop:12,paddingTop:12,borderTop:"1px solid rgba(255,255,255,0.06)" }}>
                          {members.length===0
                            ? <div style={{ color:C.dim,fontSize:14,fontFamily:F.body }}>No members</div>
                            : <div style={{ display:"flex",flexWrap:"wrap",gap:6 }}>
                                {members.map(m=>(
                                  <span key={m.id} style={{ padding:"2px 10px",borderRadius:6,background:C.surfaceHi,border:`1px solid ${C.line}`,color:C.white,fontSize:13,fontFamily:F.body }}>
                                    {m.nickname}
                                  </span>
                                ))}
                              </div>
                          }
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Create new group */}
                <div style={{ marginTop:24,paddingTop:20,borderTop:"1px solid rgba(255,255,255,0.06)" }}>
                  <h3 style={{ ...SECTION_TITLE, marginBottom:12 }}>Create a group</h3>
                  <div style={{ background:C.surface,border:"1px solid rgba(255,255,255,0.08)",borderRadius:12,padding:"16px 18px",display:"flex",flexDirection:"column",gap:12 }}>
                    <div>
                      <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group name</div>
                      <input value={newGrpName} onChange={e=>{ setNewGrpName(e.target.value); setNewGrpCode(e.target.value.toLowerCase().replace(/\s+/g,"-").replace(/[^a-z0-9-]/g,"")); setNewGrpMsg(null); }}
                        placeholder="e.g. The Squad"
                        style={{ ...inputStyle({ width:"100%", padding:"9px 12px", fontSize:13, boxSizing:"border-box" }) }} />
                    </div>
                    <div>
                      <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group code (editable)</div>
                      <input value={newGrpCode} onChange={e=>{ setNewGrpCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,"")); setNewGrpMsg(null); }}
                        placeholder="e.g. the-squad"
                        style={{ ...inputStyle({ width:"100%", padding:"9px 12px", fontSize:13, boxSizing:"border-box" }) }} />
                    </div>
                    <div>
                      <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group password (min 4 characters)</div>
                      <input type="password" value={newGrpPass} onChange={e=>{ setNewGrpPass(e.target.value); setNewGrpMsg(null); }}
                        placeholder="Shared group password"
                        style={{ ...inputStyle({ width:"100%", padding:"9px 12px", fontSize:13, boxSizing:"border-box" }) }} />
                    </div>
                    {newGrpMsg&&<div style={{ fontSize:14,fontFamily:F.body,color:newGrpMsg.ok?C.green:C.red,display:"flex",alignItems:"center",gap:6 }}><Icon name={newGrpMsg.ok?"check":"alert"} size={14} /> {newGrpMsg.text}</div>}
                    <button onClick={handleCreateGroup} style={{ ...BTN.primary, width:"100%" }}>
                      Create group
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Bracket Teams */}
            {adminTab==="bracket"&&(
              <BracketEditor matches={resolvedMatches} results={results} onUpdateTeams={handleUpdateBracketTeams} onSaved={()=>toast("Bracket teams saved","success")} />
            )}

            {/* Results */}
            {adminTab==="results"&&(
              <div>
                <div style={{ fontSize:14,color:C.dim,fontFamily:F.body,marginBottom:16 }}>Results can be changed after they are set.</div>
                <div style={{ display:"flex",gap:6,marginBottom:14,flexWrap:"wrap" }}>
                  {["all","Upper Bracket","Lower Bracket","Grand Final"].map(g=>(
                    <button key={g} onClick={()=>setFilterGroup(g)} style={{
                      height:32,padding:"0 12px",borderRadius:8,border:`1px solid ${filterGroup===g?C.gold:C.line}`,cursor:"pointer",fontFamily:F.body,fontWeight:500,fontSize:13,transition:`background-color 0.15s ${EASE}, border-color 0.15s ${EASE}`,
                      background:filterGroup===g?"rgba(224,118,43,0.12)":C.surface,
                      color:filterGroup===g?C.white:C.muted,
                    }}>
                      {g==="all"?"All":g}
                    </button>
                  ))}
                </div>
                <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                  {(filterGroup==="all" ? resolvedMatches
                    : resolvedMatches.filter(m=>matchStageLabel(m)===filterGroup)
                  ).map(m=>(
                    <MatchCard key={m.id} match={m} playerId={null} predictions={predictions}
                      results={results} onPredict={()=>{}} onSetResult={handleSetResult} isAdmin={true} readOnly={false} />
                  ))}
                </div>
              </div>
            )}

            {/* Bonus Points */}
            {adminTab==="bonus"&&(
              <BonusPointsPanel players={players} bonusPoints={bonusPoints} onAdd={handleAddBonus} onDelete={handleDeleteBonus} />
            )}

            {/* Activity */}
            {adminTab==="activity"&&(
              <div>
                <div style={{ display:"flex",gap:16,flexWrap:"wrap",alignItems:"flex-start" }}>
                  {/* Recent Predictions */}
                  <div style={{ flex:1,minWidth:280 }}>
                    <h3 style={{ ...SECTION_TITLE, marginBottom:12 }}>Recent predictions</h3>
                    {activityFeed.length===0&&<div style={{ color:C.dim,fontSize:14,fontFamily:F.body,padding:20,textAlign:"center" }}>No predictions yet</div>}
                    {activityFeed.map((pred,i)=>{
                      const match=resolvedMatches.find(m=>m.id===pred.match_id);
                      const nick=pred.players?.nickname||"Unknown";
                      return (
                        <div key={i} style={{ display:"flex",gap:10,alignItems:"flex-start",padding:"10px 12px",marginBottom:6,borderRadius:10,background:C.surface,border:`1px solid ${C.line}` }}>
                          <div style={{ width:28,height:28,borderRadius:6,background:C.surfaceHi,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:600,fontSize:14,color:C.muted,fontFamily:F.main,flexShrink:0 }}>{nick[0].toUpperCase()}</div>
                          <div style={{ flex:1,minWidth:0 }}>
                            <div style={{ fontSize:15,fontWeight:600,fontFamily:F.main,color:C.white }}>{nick}</div>
                            <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,marginTop:1 }}>
                              predicted <span style={{ color:C.white }}>{pred.winner}</span>{match?` in ${match.label}`:""}
                            </div>
                          </div>
                          <div style={{ fontSize:12,color:C.dim,fontFamily:F.body,flexShrink:0,marginTop:2 }}>{timeAgo(pred.updated_at)}</div>
                        </div>
                      );
                    })}
                  </div>
                  {/* Recent Registrations */}
                  <div style={{ flex:1,minWidth:260 }}>
                    <h3 style={{ ...SECTION_TITLE, marginBottom:12 }}>Recent registrations</h3>
                    {recentRegs.length===0&&<div style={{ color:C.dim,fontSize:14,fontFamily:F.body,padding:20,textAlign:"center" }}>No registrations yet</div>}
                    {recentRegs.map((p,i)=>{
                      const grpObj=p.group_id&&p.group_id!=="public"?groups.find(g=>g.id===p.group_id):null;
                      return (
                        <div key={i} style={{ display:"flex",gap:10,alignItems:"flex-start",padding:"10px 12px",marginBottom:6,borderRadius:10,background:C.surface,border:`1px solid ${C.line}` }}>
                          <div style={{ width:28,height:28,borderRadius:6,background:C.surfaceHi,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:600,fontSize:14,color:C.muted,fontFamily:F.main,flexShrink:0 }}>{p.nickname[0].toUpperCase()}</div>
                          <div style={{ flex:1,minWidth:0 }}>
                            <div style={{ fontSize:15,fontWeight:600,fontFamily:F.main,color:C.white }}>{p.nickname}</div>
                            <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,marginTop:1 }}>
                              joined <span style={{ color:grpObj?C.purple:C.dim }}>{grpObj?grpObj.name:"Public"}</span>
                            </div>
                          </div>
                          <div style={{ fontSize:12,color:C.dim,fontFamily:F.body,flexShrink:0,marginTop:2 }}>{timeAgo(p.joined_at)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div style={{ fontSize:13,color:C.dim,fontFamily:F.body,marginTop:16 }}>Refreshes every 30 seconds</div>
              </div>
            )}

            {/* Change Admin Password */}
            <div style={{ marginTop:40,paddingTop:24,borderTop:`1px solid ${C.lineSoft}`,maxWidth:480 }}>
              <h3 style={{ ...SECTION_TITLE, marginBottom:12 }}>Admin password</h3>
              <div style={{ background:C.surface,border:`1px solid ${C.line}`,borderRadius:12,padding:16,display:"flex",flexDirection:"column",gap:12 }}>
                {[
                  {label:"Current password",     val:pwCurrent, set:setPwCurrent, show:pwShowCurrent, setShow:setPwShowCurrent},
                  {label:"New password (min 8 characters)", val:pwNew,     set:setPwNew,     show:pwShowNew,     setShow:setPwShowNew},
                  {label:"Confirm new password", val:pwConfirm, set:setPwConfirm, show:pwShowConfirm, setShow:setPwShowConfirm},
                ].map(({label,val,set,show,setShow})=>(
                  <div key={label}>
                    <div style={FIELD_LABEL}>{label}</div>
                    <div style={{ position:"relative" }}>
                      <input type={show?"text":"password"} value={val} onChange={e=>{set(e.target.value);setPwMsg(null);}}
                        style={{ ...inputStyle({ width:"100%", padding:"9px 40px 9px 12px", fontSize:13, boxSizing:"border-box" }) }} />
                      <PwToggle show={show} onToggle={()=>setShow(v=>!v)} />
                    </div>
                  </div>
                ))}
                {pwMsg&&<div style={{ fontSize:14,fontFamily:F.body,color:pwMsg.ok?C.green:C.red,display:"flex",alignItems:"center",gap:6 }}><Icon name={pwMsg.ok?"check":"alert"} size={14} /> {pwMsg.text}</div>}
                <button onClick={handleChangeAdminPassword} style={{ ...BTN.primary, marginTop:4 }}>
                  Update password
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* JOIN GROUP MODAL — triggered by invite link */}
      {joinGroup&&authId&&(
        <div onClick={()=>{ if(!joinLoading){ setJoinGroup(null); setPendingJoinToken(null); sessionStorage.removeItem("rlcs_pending_join"); }}} style={{ position:"fixed",inset:0,background:"rgba(8,8,9,0.84)",zIndex:210,display:"flex",alignItems:"center",justifyContent:"center",padding:20 }}>
          <div role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={{ background:C.surfaceHi,border:`1px solid ${C.line}`,borderRadius:16,padding:24,width:"100%",maxWidth:380,boxShadow:"0 18px 60px rgba(0,0,0,0.5)" }}>
            <div style={{ fontSize:14,color:C.muted,fontFamily:F.body,marginBottom:6 }}>You're invited to join</div>
            <div style={{ fontSize:32,lineHeight:1,fontWeight:700,fontStyle:"italic",fontFamily:F.main,color:C.white,textTransform:"uppercase",marginBottom:16 }}>{joinGroup.name}</div>
            {myGroup&&myGroup.id!==joinGroup.id&&(
              <div style={{ fontSize:14,color:C.muted,fontFamily:F.body,marginBottom:16,display:"flex",alignItems:"center",gap:8 }}>
                <Icon name="info" />You'll leave {myGroup.name}
              </div>
            )}
            {myGroup&&myGroup.id===joinGroup.id&&(
              <div style={{ fontSize:14,color:C.green,fontFamily:F.body,marginBottom:16,display:"flex",alignItems:"center",gap:8 }}><Icon name="check" />You're already in this group</div>
            )}
            <div style={{ display:"flex",gap:8 }}>
              <button onClick={()=>{ setJoinGroup(null); setPendingJoinToken(null); sessionStorage.removeItem("rlcs_pending_join"); }} disabled={joinLoading}
                style={{ ...BTN.secondary, flex:1, height:44 }}>
                Cancel
              </button>
              {(!myGroup||myGroup.id!==joinGroup.id)&&(
                <button onClick={handleJoinByToken} disabled={joinLoading}
                  style={{ ...BTN.primary, flex:2, height:44, opacity:joinLoading?0.5:1, cursor:joinLoading?"default":"pointer" }}>
                  {joinLoading?"Joining…":"Join group"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CHANGE GROUP MODAL */}
      {changeGroupModal&&(
        <div onClick={()=>setChangeGroupModal(false)} style={{ position:"fixed",inset:0,background:"rgba(8,8,9,0.84)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:20 }}>
          <div role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={{ background:C.surfaceHi,border:`1px solid ${C.line}`,borderRadius:16,padding:24,width:"100%",maxWidth:380,boxShadow:"0 18px 60px rgba(0,0,0,0.5)" }}>
            <h3 style={{ ...SECTION_TITLE, fontSize:24 }}>Change group</h3>
            <div style={{ fontSize:14,color:C.muted,fontFamily:F.body,marginBottom:20,lineHeight:1.5 }}>
              Currently in {myGroup ? myGroup.name : "the public league"}. Enter the code and password of your new group.
            </div>
            <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
              <div style={{ background:C.bgDeep,border:`1px solid ${C.line}`,borderRadius:8,padding:"8px 12px",fontSize:13,color:C.muted,fontFamily:F.body,display:"flex",gap:8,alignItems:"center" }}>
                <Icon name="info" />An invite link joins in one tap. Ask a member for one
              </div>
              <div>
                <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group code</div>
                <input value={cgCode} onChange={e=>{ setCgCode(e.target.value); setCgMsg(null); }} placeholder="e.g. the-squad"
                  style={{ ...inputStyle({ width:"100%", padding:"10px 12px", fontSize:14, boxSizing:"border-box" }) }} autoFocus />
              </div>
              <div>
                <div style={{ fontSize:13,color:C.muted,fontFamily:F.body,fontWeight:500,marginBottom:6 }}>Group password</div>
                <div style={{ position:"relative" }}>
                  <input type={cgShowPass?"text":"password"} value={cgPass} onChange={e=>{ setCgPass(e.target.value); setCgMsg(null); }} placeholder="Group password"
                    style={{ ...inputStyle({ width:"100%", padding:"10px 40px 10px 12px", fontSize:14, boxSizing:"border-box" }) }} />
                  <PwToggle show={cgShowPass} onToggle={()=>setCgShowPass(v=>!v)} />
                </div>
              </div>
              {cgMsg&&<div style={{ fontSize:14,fontFamily:F.body,color:cgMsg.ok?C.green:C.red,display:"flex",alignItems:"center",gap:6 }}><Icon name={cgMsg.ok?"check":"alert"} size={14} /> {cgMsg.text}</div>}
              <div style={{ display:"flex",gap:8,marginTop:4 }}>
                <button onClick={()=>setChangeGroupModal(false)} style={{ ...BTN.secondary, flex:1, height:44 }}>
                  Cancel
                </button>
                <button onClick={handleChangeGroup} disabled={cgLoading} style={{ ...BTN.primary, flex:2, height:44, opacity:cgLoading?0.5:1, cursor:cgLoading?"default":"pointer" }}>
                  {cgLoading?"Joining…":"Join group"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {dayPodiumOpen && (
        <DayPodiumModal rows={leaderboard} authId={authId}
          onClose={()=>setDayPodiumOpen(false)}
          onViewStandings={()=>{ setDayPodiumOpen(false); setPage("leaderboard"); }} />
      )}

      {/* TOAST CONTAINER */}
      <div style={{ position:"fixed",bottom:20,right:20,zIndex:9999,display:"flex",flexDirection:"column",gap:8,pointerEvents:"none" }}>
        {toasts.map(t=>(
          <div key={t.id} role="status" style={{ minWidth:260,maxWidth:360,background:C.surfaceHi,border:`1px solid ${C.line}`,padding:"12px 16px",borderRadius:10,color:C.white,fontFamily:F.body,fontSize:14,fontWeight:500,boxShadow:"0 8px 24px rgba(0,0,0,0.35)",animation:`toastIn 0.2s ${EASE}`,display:"flex",alignItems:"center",gap:10 }}>
            <span style={{ color:t.type==="error"?C.red:t.type==="success"?C.green:C.muted, lineHeight:0 }}><Icon name={t.type==="error"?"alert":t.type==="success"?"check":"info"} /></span>{t.msg}
          </div>
        ))}
      </div>

      {/* FOOTER */}
      <div style={{ position:"relative",zIndex:1,borderTop:`1px solid rgba(224,118,43,0.2)`,padding:16,textAlign:"center",fontSize:11,color:"rgba(255,255,255,0.15)",fontFamily:F.main,letterSpacing:0.6,textTransform:"uppercase" }}>
        RLCS Club Championship Kick-Off Predictor · Live Sync by Supabase
      </div>
    </div>
  );
}

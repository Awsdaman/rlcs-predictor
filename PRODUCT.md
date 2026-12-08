# Product

## What it is
A private prediction league for a friend group. Players call the winner and exact series score of every match in the current Rocket League event, predictions lock 5 minutes before each match, and a live standings table ranks everyone (3 pts exact score, 1 pt correct winner, plus admin bonus points). Private groups get their own standings and invite links.

## Who uses it
Friends in Saudi Arabia (times shown in KSA) checking in on match days, mostly on phones, often minutes before a lock. One admin enters results and manages players.

## Current event
RLCS Club Championship 2027 Kick-Off, Copper Box Arena, London, Dec 9–13 2026. 24 teams, one double-elimination bracket, $300,000.

## Surfaces and mode
The whole app is **Operate**: Up Next (landing), Upper Bracket, Lower Bracket, Schedule, My Group, Standings, Others' Picks, Hall of Fame, Admin, plus Login.

## Visual direction (confirmed Dec 8 2026)
"Copper Box broadcast". Graphite surfaces, burnt-copper accent, the event's electric blue for "you / your pick", Barlow with Barlow Condensed italic headings, line icons, and one signature: the key art's torn sawtooth edge on the header and the Up Next match plate. Rich color only in the Up Next plate, the Grand Final card and the standings podium.

## Constraints
- Single file `src/App.jsx`, inline styles, no CSS framework.
- Features, page order and copy facts stay; this is a restyle.
- Event identity changes every tournament: keep palette in the `C` tokens so the next event is a token swap.

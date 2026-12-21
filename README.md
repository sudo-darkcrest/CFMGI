# Gridiron Dynasty

A web-based college football head coach game. Build a program one week at a time: recruit, develop players, hire staff, call plays, and play for as many seasons as you like.

The full design is in the [concept document](https://claude.ai/code/artifact/fa681af4-1d8d-498a-8869-08becfdd8c68).

## Status

| Milestone | What it adds | Status |
| --- | --- | --- |
| 1. Foundation | Data model, league generator (3 divisions, 400 schools, ~27,500 players), new career (coach creation, Coach or Program mode, pick a school or start at the bottom), local saves, export/import, accounts and cloud saves, roster, team, league and settings screens | Done |
| 2. Season loop | 12-game schedules with conference and rivalry games, Advance Week and Sim to season end, instant game sim with box scores and player stats, conference championships, weekly Top 25 per division, standings, stat leaders, news, program history, season rollover (graduation, development, freshmen), old-save upgrade | Done |
| 3. Play engine | Snap-by-snap game engine (downs, clock, kicks, 4th-down calls, two-point tries, timeouts, college overtime), 8 offensive playbooks and 8 defensive calls, coordinator AI, live game screen with four game-day modes (instant, quick, key moments, full control), 2D replay of every play with "why it worked" notes, key plays in box scores, Playbook screen, game sounds | Done |
| 4. Program management | High school recruiting (a 4,000-player class each year, recruiting board, weekly points, calls, visits, offers, campus visits on game days, commits and flips, early signing and National Signing Day, class rankings, staff auto-recruit), scouting fog (rating ranges that narrow with scouting hours), XP levels and skill points (auto or by hand), weekly practice focus, training camp, redshirts, early departures for the pros, walk-ons, depth chart with manual order, four-step offseason | Done |
| 5. Staff and facilities | Coaching and support staff, facilities, budget, prestige, job security | Done |
| 6. Depth layer | Transfer portal, NIL, special abilities, play designer, playoffs, bowls, awards, draft | Done |
| 7. History and polish | History & Records screen (career, team season-by-season, head-to-head, program and league record books, champions, Hall of Fame, coach careers), 24 achievements with a trophy case, CSV export on any table, player compare, league editor (names, colors, conferences, 210-design logo sheet, uploads, printable sheets), new-coach tutorial, phone fixes, 50-season balance pass | Done |

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

Other commands: `npm test` runs the tests, `npm run build` makes the website in `dist/`.

## Put it on the web (Render)

The game is live at **https://gridiron-dynasty-118l.onrender.com** (Render static site `gridiron-dynasty`). Every push to `main` redeploys it automatically. `render.yaml` describes the same setup if it ever needs to be recreated.

## Accounts and cloud saves (the DL380)

The `server/` folder is the log-in and cloud-save server. It runs on kilo04 next to the Raidbound server and doesn't change it. Setup steps are in [server/README.txt](server/README.txt). In short: copy the folder to kilo04, run `bash install.sh`, then `sudo tailscale funnel --bg --set-path /gridiron http://127.0.0.1:8790`.

The game works fully without it; saves stay in the browser and can be exported as `.gdsave` files.

## Code map

- `src/engine/` game rules and data types (no React). `types.ts` is the data model.
- `src/data/balance.ts` every tuning number in one place.
- `src/data/names.ts` name pools for players and fictional schools.
- `src/gen/league.ts` the league generator.
- `src/data/db.ts` local saves (IndexedDB). `src/data/account.ts` cloud saves.
- `src/ui/` the React screens.
- `server/accounts.js` the accounts server (Node.js, no dependencies).
- `test/` Vitest tests.

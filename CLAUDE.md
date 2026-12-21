# Gridiron Dynasty: notes for Claude

- The spec is the concept doc: https://claude.ai/code/artifact/fa681af4-1d8d-498a-8869-08becfdd8c68 ("Design decisions" tables win). Build milestone by milestone (README status table).
- Jay is not technical: give exact copy-and-paste steps for anything he must do.
- Keep the sim engine in `src/engine/` free of React so it can move into a Web Worker. Keep all tuning numbers in `src/data/balance.ts`.
- The league is one JSON object (`League`) saved gzip-compressed. Bump `SAVE_VERSION` and add a migration when the shape changes.
- `server/accounts.js` runs on Jay's DL380 (kilo04) behind Tailscale Funnel at path /gridiron. It must stay dependency-free and must not affect the Raidbound server on the same machine.
- Run `npm test` and `npm run build` before pushing.

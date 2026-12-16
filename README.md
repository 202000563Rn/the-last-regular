# The Last Regular

An online two-player strategy game of individual decisions and collective consequences. Two people on separate devices share a link and play on one board. Full instructions and design decisions: [HANDOFF.md](HANDOFF.md).

## Run it in VS Code

1. Install [Node.js](https://nodejs.org) 22 or later.
2. Open `the-last-regular.code-workspace` in VS Code, then Terminal > New Terminal.
3. Install and start:

```
npm install
npm run dev:online
```

Open http://localhost:5173. This runs the complete online game with the real database code, and needs no account. To play from a phone on the same Wi-Fi, use the Network address it prints. Rooms disappear when you stop it.

To play both sides on one computer, open the invitation link in a private window. A second normal tab is the same player.

## Confirm the board

The layout in `src/engine/board.json` is **provisional**. It reproduces both documented games, but so do 23 other layouts. Compare the five rows with the rulebook (`#` full-price, `o` discount). Only these blocks are uncertain: rows 1 and 2 except the third block, and the last three blocks of row 4.

1. Correct the rows if needed and set `"confirmed": true`. This removes the notice in the game.
2. Run `npm run board:sync`, then `npm test`.
3. If Supabase is already set up, run `supabase/migrations/0002_board.sql` there again. New rooms use the new board.

## Connect Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL Editor, run `supabase/migrations/0001_game.sql`, then `supabase/migrations/0002_board.sql`.
3. In the Authentication settings, allow **anonymous sign-ins**. Players never see a login.
4. Find the project URL and the **publishable** key in the API settings. Never use the secret or service-role key.
5. To test against it locally, copy `.env.example` to `.env`, fill in both values and run `npm run dev`.

Supabase limits anonymous sign-ins per network address. If a whole class will play from one Wi-Fi, raise that limit in the Authentication rate limits first. Free projects may also pause when unused, so open the project before a presentation.

## Put it on GitHub Pages

1. Create an empty GitHub repository named `the-last-regular`, then:

```
git remote add origin https://github.com/YOUR-NAME/the-last-regular.git
git push -u origin main
```

2. Settings > Pages > Source: **GitHub Actions**.
3. Settings > Secrets and variables > Actions > **Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Actions > Deploy > Run workflow. Later pushes to `main` deploy by themselves, after the tests pass.

The game is then at `https://YOUR-NAME.github.io/the-last-regular/`. Play one full game there on two devices before sharing it. Without the two variables the site still works, but only for local play.

## Tests

```
npm test                              rules and server
npx playwright install chromium       once
npm run test:online                   two separate browsers
```

`DATABASE_URL=postgres://... npm test` runs the server tests on a real Postgres server. It **erases the public schema** of that database, so never point it at your Supabase project.

## How it fits together

| Path | Contents |
| --- | --- |
| `src/engine` | Board data and the rules, independent of everything else |
| `src/ink.js`, `src/board-view.js` | Hand-inked drawing and move animation |
| `src/main.js`, `src/net.js` | Screens and online connection |
| `supabase/migrations` | Tables, access rules and the authoritative game logic |
| `dev` | Local stand-in for Supabase, for development only |

Browsers cannot write to the database. They ask it to play a move; it locks the room, checks the seat, turn, position and rules, and saves the result in one transaction.

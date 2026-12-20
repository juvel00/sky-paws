# SkyPaws

SkyPaws is a one-button arcade game with an original winged cat, hand-drawn pixel scenery and synthesized Web Audio effects. Press Space, click or tap to fly. Clear a gate for a point. Use P to pause and F for fullscreen.

## Play locally

Use Node.js 24. From the project folder, run `npm start` and open [localhost:3000](http://localhost:3000). Art and fonts are included. No build step or external services are needed.

## Scores

The leaderboard starts empty. Each browser gets a random HttpOnly cookie and an editable public nickname. Clearing cookies or changing browsers creates a separate player. Nicknames do not need to be unique. The browser stores sound preferences and its local best.

For a ranked flight, the server supplies a random seed and a single-use ticket. It simulates the submitted flap sequence to compute the score. The best positive score per player is stored in SQLite. Ties favor whoever reached the score first. The board shows the highest 100 scores and refreshes after submission and every 30 seconds while idle.

Replays reject fabricated totals but cannot distinguish human input from automated play. An interrupted connection or a server restart during a flight can leave that flight local only.

## Deploy from your own Cloudflare account

Use [Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) with [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/). Stay on the Free plan. The game gets a public `workers.dev` address. No custom domain or GitHub repository is required. Free usage has daily limits, so heavy traffic can temporarily interrupt the game or leaderboard.

1. Create or sign in to a [Cloudflare account](https://dash.cloudflare.com/). Choose the Free plan. If prompted, set a unique account subdomain under Workers & Pages.
2. Open PowerShell in the folder containing this README and `package.json`. On a new computer, install Node.js 24 and run `npm.cmd ci` first.
3. Run `npm.cmd run cloudflare:login` and approve Cloudflare's browser login. Check that you select your own free account.
4. Run `npm.cmd run deploy`. Confirm the database migration if prompted. Open the public URL printed by Wrangler. Try Add name and score a point to check your new board.

The first deploy creates a Worker named `skypaws` and a D1 database named `skypaws-scores`. If either is already in use in your account for another project, choose a different value for `name` in `scripts/cloudflare.js` before the first deployment. Keep the generated `wrangler.json` for future updates. It records which database to use. Make a private backup when moving computers.

For updates, edit the game in `public/` and run `npm.cmd run deploy` again from this folder. The database is reused. The new leaderboard is separate from local scores and other deployments.

Run `npm.cmd run cloudflare:check` for a local migration and deployment dry run. For a playable local test, run `npm.cmd run cloudflare:preview`, then `npm.cmd run test:cloudflare` in another terminal. These commands use a local test database.

## Hosting on a Node server

Run one Node process with a persistent, writable `data/` directory. The database is `data/skypaws.sqlite`. Active run tickets live in memory. Put HTTPS in front of the server and set `SITE_URL` to the public origin, such as `https://game.example.com`, to generate canonical links, social previews, robots.txt and the sitemap. Set `PORT` to override 3000. A static-only host cannot run the leaderboard.

## Development

- `npm ci` installs development tools.
- `npm test` checks physics, replays, persistence, ranking, nicknames and metadata.
- `npx playwright-core install chromium` installs Chromium if needed. Run `npm run test:browser` for desktop and mobile checks. Screenshots go in `test-output/`. The tests use separate databases.
- `npm run art` regenerates the sprites, scenery and social image from `scripts/art.js`.
- `npm run format` formats the sources.

Nunito and Press Start 2P are self-hosted. Their font licenses are in `public/fonts/`.

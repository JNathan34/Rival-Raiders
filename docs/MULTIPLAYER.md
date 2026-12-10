# Frontier Islands multiplayer

Open the [Cloudflare edition](https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/) and choose **Friends** → **Connect this village**. Save the private sign-in key somewhere secure. Enter this key on another device to load the same village. Share the shorter **friend code** with other players.

If your village is in the downloadable game, open Friends and export it there. Import the village file in the online edition before connecting it. The download also works as an offline village.

## Friends and raids

Enter a friend's code and have them accept the request. Accepted friends can scout each other's saved building and path layouts. Either player can remove the friendship at any time. To launch a raid, complete a landing craft, load an attacking squad and bring the gold shown on the Attack button.

The server resolves the raid using the loaded troops and the saved defenses. A failed raid can cost troops. A successful raid can transfer a limited share of exposed gold, wood, stone or iron into the attacker's available storage. The Vault protects its reserves and a share of the rest. Raiding the same island again takes a 30-minute recovery period. The raid log records both attacks and defenses.

## Saves

The online game saves after progress changes. **Sync now** in Friends sends pending progress before you switch devices. If both devices changed the same village, the server keeps the newer version and the older device offers a downloadable copy of its local progress before loading the cloud village. The private sign-in key has no email recovery.

This version supports friend raids and cloud saves. Combat resolves immediately without an interactive battlefield. The regular village simulation still runs on the device, so the service is intended for play between friends. Friend raids use server-side results, loot limits and save checks. Competitive play would require moving the village economy and progress validation to the server.

## Run locally

Run these commands from the repository root.

```sh
npm ci
npm run build
npx wrangler d1 migrations apply frontier-islands-player-data --local
npx wrangler dev --local --ip 127.0.0.1 --port 8787
```

Visit [the local game](http://127.0.0.1:8787/) and open Friends. With the Worker running, execute `node tests/multiplayer_regressions.mjs` from a separate shell to exercise a pair of disposable villages through the full HTTP API. `npm test` exercises the single-player game and offline packaging. Cloudflare configuration and database migrations live at the repository root and under `multiplayer/migrations`.

To deploy against the configured Cloudflare account, run the build, apply the D1 migrations with `--remote`, then run `npx wrangler deploy`.

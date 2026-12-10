# Rival Raiders multiplayer

Open **Friends** in the [Cloudflare edition](https://rivalraiders.plexpoint.uk/). Choose **Sign in with Google** with the account you use for Google Play. If this browser is already connected to a village created before Google sign-in, select **Link Google account** to keep your village, friend code and friends. Share your friend code to add other players.

The [original address](https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/) still serves the game. Sign in with the same Google account to open your cloud village at either address. Browser-only villages stay at the address where you created them.

## Friends and raids

Enter a friend's code and have them accept the request. Accepted friends can scout each other's saved building and path layouts. Either player can remove the friendship at any time. To launch a raid, complete a landing craft, load an attacking squad and bring the gold shown on the Attack button.

The server resolves the raid using the loaded troops and the saved defenses. A failed raid can cost troops. A successful raid can transfer a limited share of exposed gold, wood, stone or iron into the attacker's available storage. The Vault protects its reserves and a share of the rest. Raiding the same island again takes a 30-minute recovery period. The raid log records both attacks and defenses.

## Saves

The online game saves to your device immediately and starts sending committed changes to the cloud. A connection failure keeps the local save and triggers automatic retries. **Sync now** in Friends retries pending changes. If both devices changed the same village, the game keeps a local backup before loading the latest cloud village.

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

## Enable Google sign-in

The game uses the existing **Rival Raiders Web** OAuth client in the [Google Auth project](https://console.cloud.google.com/auth/clients?project=frontier-islands). Its **Authorized JavaScript origins** include the branded address and the original Workers address. Add `http://localhost:8787` if you plan to test Google sign-in locally. Configure the project's audience to allow the intended players.

Apply the migrations and deploy the Worker. Set the Web client ID on the Worker using `npx wrangler secret put GOOGLE_CLIENT_ID`. The Google client secret is unnecessary for this sign-in flow. For local testing, put the client ID in an ignored `.dev.vars` file as `GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com`.

The Worker verifies Google's signed ID token using Google's public keys, the configured client ID and a one-time nonce. It uses the Google account's stable subject ID to find the village and issues its own 30-day session cookie. The game stores the subject ID for account lookup. Google email addresses, profile images and ID tokens are discarded after verification.

Run `npm run test:google` to check sign-in and linking with local D1 and test-signed Google-shaped ID tokens. Use a real Google test account to verify the browser popup after configuring the Web client.

# Rival Raiders multiplayer

Open [Rival Raiders](https://rivalraiders.plexpoint.uk/) and sign in with Google before playing. If this browser still has the old account key for a village, the sign-in screen offers to link that village to Google so you can keep your progress and friends.

After signing in for the first time, choose a unique username and a default picture or upload your own. Choose **Start playing** to save your profile and open the island. Open the player and island profile from the top-left corner to edit your player details. You can change your picture at any time and change your username once every 30 days. Use **Find by username** in **Friends** to send a friend request.

The [original address](https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/) still serves the game. Sign in with the same Google account to open your cloud village at either address. Browser-only villages stay at the address where you created them.

## Friends and raids

Search for a player's username and send a friend request. Once they accept, choose **Scout** to visit their saved Survival base, pan around, and inspect its buildings. Friend visits are read-only. Open their **Profile** to see their player level and Headquarters level or choose **Unfriend**.

You can attack rival outposts from the archipelago. Choose a spot inside the shoreline zone to deploy each craft, and use Flares to direct troops once you unlock them. Destroy the Headquarters before time runs out.

The Worker also exposes player raid endpoints. It charges gold on departure and verifies battle orders before saving casualties and loot. Loot transfers only into available storage. The Vault protects its reserves and a share of exposed resources. Player raid endpoints enforce a 30-minute recovery period.

## Saves

Committed changes save to the server. Returning to the game checks the server before you can play. Your browser keeps display and audio preferences and the sign-in cookie. Changes awaiting a server response stay in memory while the game is open. If your connection drops, keep the game open and reconnect to finish saving. One device can play at a time. Switching devices pauses play on the previous device and keeps it signed in. Choose **Play here** to load the latest cloud save on that device.

Open **Settings → Islands** to switch between Survival and Creative. Creative starts with a Headquarters, unlimited resources and all buildings unlocked. Tap a clear plot to build instantly or tap Upgrade to apply the next level immediately. Each island has its own cloud save, and friends scout your Survival island.

## Reward codes

Open the daily chest on your Survival island and choose **Redeem code**. Each account can claim a code once. Codes are case-insensitive and add the full reward to the island's balance.

The `reward_codes` table stores offers. To add one, use an uppercase code of 3–32 letters, digits or hyphens and a JSON object with positive amounts for `gold`, `wood`, `stone`, `iron`, `wheat` or `gems`. The optional `expires_at` field accepts a Unix timestamp in milliseconds. To retire an existing code, set its expiry in the past so its claim history is preserved.

Friend raids use a snapshot of the defender’s layout at departure. Keep the game open until the result is saved. The departure fee stays spent if you leave partway through.

## Run locally

Run these commands from the repository root.

```sh
npm ci
npm run build
npx wrangler d1 migrations apply frontier-islands-player-data --local
npx wrangler dev --local --ip 127.0.0.1 --port 8787
```

Configure Google sign-in for the local origin, then open the local game and check **Friends**. `npm run test:multiplayer` exercises two disposable villages through the Worker with a local D1 database and test-signed Google credentials. `npm test` exercises gameplay, the interface and packaging. Database migrations live under `multiplayer/migrations`.

To deploy against the configured Cloudflare account, run the build, apply the D1 migrations with `--remote`, then run `npx wrangler deploy`.

## Enable Google sign-in

The game uses the existing **Rival Raiders Web** OAuth client in the [Google Auth project](https://console.cloud.google.com/auth/clients?project=frontier-islands). Its **Authorized JavaScript origins** include the branded address and the original Workers address. Add `http://localhost:8787` if you plan to test Google sign-in locally. Configure the project's audience to allow the intended players.

Apply the migrations and deploy the Worker. Set the Web client ID on the Worker using `npx wrangler secret put GOOGLE_CLIENT_ID`. The Google client secret is unnecessary for this sign-in flow. For local testing, put the client ID in an ignored `.dev.vars` file as `GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com`.

The Worker verifies Google's signed ID token using Google's public keys, the configured client ID and a one-time nonce. It uses the Google account's stable subject ID to find the village and issues its own 30-day session cookie. The game stores the subject ID for account lookup. Google email addresses, profile images and ID tokens are discarded after verification.

Run `npm run test:google` to check sign-in and linking with local D1 and test-signed Google-shaped ID tokens. Use a real Google test account to verify the browser popup after configuring the Web client.

# Rival Raiders multiplayer

Open [Rival Raiders](https://rivalraiders.plexpoint.uk/) and sign in with Google before playing. If this browser still has the old account key for a village, the sign-in screen offers to link that village to Google so you can keep your progress and friends.

After signing in for the first time, choose a unique username and a default picture or upload your own. Choose **Start playing** to save your profile and open the island. Open the player and island profile from the top-left corner to edit your player details. You can change your picture at any time and change your username once every 30 days. Use **Find by username** in **Friends** to send a friend request.

The [original address](https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/) still serves the game. Sign in with the same Google account to open your cloud village at either address. Browser-only villages stay at the address where you created them.

## Friends and raids

### Free practice

Select your home island on the **Map** or open your **Profile**, then choose **Test my defences** to attack a copy of your own layout. For a friend, open **Friends**, choose an accepted friend and tap **Friendly battle**. You can also visit their Survival island with **Scout** and start a friendly battle from there.

You start with your ready landing craft. Tap a portrait to try unlocked troops on one craft or across the fleet. Players with no attacking squad can borrow a practice fleet. Practice is local. Neither player spends gold, loses troops or resources, earns rewards, changes rank or uses a map raid. You can practice while your friend is playing.

### Survival map raids

The player island with an **@username** is a normal opponent, even when you are friends. Select your home island and choose **Find rival** to locate it. Tap the rival to preview loot. **Scout** is free. **Attack** pays the displayed gold fee and opens the battlefield. The timer starts with the first order. You can leave and resume the same paid raid without another fee.

- The map pairs recently active Survival players within two HQ levels. Level 1 islands only meet other level 1 islands. Online players are protected from new attacks. Logging in does not interrupt an already-launched raid.
- The map offers one assigned rival per round, which changes at 08:00 UTC. You can raid that rival repeatedly without a daily cap or recovery timer. Only one active raid at a time is allowed for the attacker and defender. A rival may appear later if nobody is eligible yet.
- A victory pays a fixed HQ-tier reward plus a share of exposed gold, wood, stone and iron. The fixed reward and resource boosts do not increase the defender's loss. Vault protection, resource unlocks and the launch preview limit the share taken. Rewards that cannot fit in storage go to the cargo boat. Retreat or defeat leaves the launch fee spent.
- If you disconnect, open the same map target and choose **Resume** within 30 minutes of launch. The server keeps the original mission and receipt. The same browser can restore saved orders and time. A different browser can continue the paid mission from the beginning if the checkpoint is unavailable.

### Reports and replays

A marker on **Map → Activity Log** shows a new defence. Both players can view the result and replay the same battle. Choose **Defences** after a battle or replay to locate a tower or mine and review its damage and troops stopped. Practice retries and replays are available on the result screen.

To share a saved battle, choose **Share** beside its recording in the Activity Log, then pick a friend. Only accepted friends in that chat can load the shared replay. The recording expires 30 days after the latest share.

## Saves

Committed changes save to the server. Returning to the game checks the server before you can play. Your browser keeps display and audio preferences and the sign-in cookie. Changes awaiting a server response stay in memory while the game is open. If your connection drops, keep the game open and reconnect to finish saving. One device can play at a time. Switching devices pauses play on the previous device and keeps it signed in. Choose **Play here** to load the latest cloud save on that device.

Open **Settings → Islands** to switch between Survival and Creative. Creative starts with a Headquarters, unlimited resources and all buildings unlocked. Tap a clear plot to build instantly or tap Upgrade to apply the next level immediately. Each island has its own cloud save. Friends can scout your saved Survival island with its layout, scenery, harbour, and villagers.

## Reward codes

On your Survival island, open **Settings**, select **Island**, and choose **Redeem code**. Each account can claim a code once. Codes are case-insensitive and add the full reward to the island's balance.

The `reward_codes` table stores offers. To add one, use an uppercase code of 3–32 letters, digits or hyphens and a JSON object with positive amounts for `gold`, `wood`, `stone`, `iron`, `wheat` or `gems`. The optional `expires_at` field accepts a Unix timestamp in milliseconds. To retire an existing code, set its expiry in the past so its claim history is preserved.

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

The player raid routes require `0025_player_raid_matches.sql` before deploying the Worker. Review pending migrations on existing databases because some earlier migrations issue promotional rewards. Fresh local databases use the full migration set. Set the Web client ID on the Worker using `npx wrangler secret put GOOGLE_CLIENT_ID`. The Google client secret is unnecessary for this sign-in flow. For local testing, put the client ID in an ignored `.dev.vars` file as `GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com`.

The Worker verifies Google's signed ID token using Google's public keys, the configured client ID and a one-time nonce. It uses the Google account's stable subject ID to find the village and issues its own 30-day session cookie. The game stores the subject ID for account lookup. Google email addresses, profile images and ID tokens are discarded after verification.

Run `npm run test:google` to check sign-in and linking with local D1 and test-signed Google-shaped ID tokens. Use a real Google test account to verify the browser popup after configuring the Web client.

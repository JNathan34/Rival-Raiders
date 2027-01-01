<div align="center">

# Rival Raiders

<img src="src/brand/wordmark.webp" width="520" alt="Rival Raiders gold logo and blue helmet">

**Build a coastal village, explore the archipelago, and lead beach landings against rival outposts.**

[**Play in your browser**](https://rivalraiders.plexpoint.uk/) · [**Download Android APK**](https://github.com/JNathan34/Rival-Raiders/releases/download/android-v0.2.0/Rival-Raiders-0.2.0.apk) · [Game guide](docs/GAME_GUIDE.md) · [Multiplayer guide](docs/MULTIPLAYER.md)

[![Build and checks](https://github.com/JNathan34/Rival-Raiders/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/JNathan34/Rival-Raiders/actions/workflows/checks.yml)

<img src="docs/media/oakhaven.webp" width="1200" alt="Oakhaven, a developed coastal village in Rival Raiders, with isometric buildings, forest, beach and the resource HUD">

</div>

## Build your island

- **Grow a settlement.** Build residences, farms, mines and defenses. Watch islanders work, collect resources, and upgrade buildings while you play or after you return.
- **Make the layout yours.** Move buildings, draw paths and place connected walls. See building models, costs and unlock requirements in the Build menu.
- **Explore the archipelago.** Upgrade the Radar, spend gold to reveal new waters and scout the islands you discover. Complete daily quests and open the daily chest for more resources.
- **Play with friends.** Sign in with Google to open your village across devices. Add friends by username, visit their saved islands, and inspect their defenses.

## The archipelago

<img src="docs/media/archipelago.webp" width="1200" alt="The archipelago chart showing discovered islands, Radar fog and the Copperwake scouting panel">

*Use the Radar to discover islands, then inspect nearby villages and outposts.*

## Beach landings

<img src="docs/media/raid-landing.webp" width="1200" alt="Riflemen disembarking from a landing craft while the Gunboat waits offshore">

*Choose a spot on the shore, watch your squad file down the ramp, and support the raid with Gunboat abilities unlocked by your Headquarters.*

## On your phone

<img src="src/brand/icon-192.png" width="64" alt="Rival Raiders home screen icon showing a blue-helmeted raider">

**Android 7.0 or later** · [Download Rival Raiders v0.2.0](https://github.com/JNathan34/Rival-Raiders/releases/download/android-v0.2.0/Rival-Raiders-0.2.0.apk) and open the APK to install it. The app connects to the live game and needs an internet connection. Keep Chrome enabled for fullscreen play and in-app audio.

If you installed an earlier test build, both icons can appear on your phone. Tap **Open** after installation to launch the signed release. [Release notes and checksum](https://github.com/JNathan34/Rival-Raiders/releases/tag/android-v0.2.0) · [Android source](https://github.com/JNathan34/Rival-Raiders/tree/android-v0.2.0/android)

**Browser** · Open the [online game](https://rivalraiders.plexpoint.uk/) and choose **Install app** or **Add to Home Screen** in your browser menu.

<img src="docs/media/phone-quests.webp" width="844" alt="Daily Quests in the landscape mobile interface">

<details>
<summary>More screenshots</summary>

### Build menu

![Searchable Build menu with illustrated models, costs, and category tabs](docs/media/build-menu.webp)

### Building placement

![Barracks placement panel with a building preview, material costs, time, and Build and Instant actions](docs/media/build-placement.webp)

### Scouting a rival island

![Scout view showing the rival island, victory rewards, available squads, Attack and Map](docs/media/scouting.webp)

### Harbour

![Landing craft docked at their berths beside the coastal village](docs/media/harbour.webp)

### Loading screen

![Rival Raiders logo and crew artwork with the island loading progress below](docs/media/loading-screen.webp)

</details>

Screenshots show demo villages running the current game build. [Brand artwork and credits](src/brand/README.md)

## Sign in to play

Sign in with Google when you open the game. Use the same account on your other devices to open your village. Set up your player profile so friends can find you by username.

Drag to pan, scroll or pinch to zoom, and select a building to inspect it. On slower devices, use **Balanced** graphics in Settings.

## Run from source

Requires Python 3 and Node.js 24.

```sh
git clone https://github.com/JNathan34/Rival-Raiders.git
cd Rival-Raiders
npm ci
npm run build
npx wrangler d1 migrations apply frontier-islands-player-data --local
npx wrangler dev --local
```

Configure the Google client ID and local origin, then open [the local game](http://localhost:8787/). [Multiplayer setup](docs/MULTIPLAYER.md)

- [`src/`](src) holds game rules, rendering, models and the interface.
- [`multiplayer/`](multiplayer) holds the Worker, player matchmaking, raid rules and database migrations.
- [`dist/`](dist) holds both self-contained HTML builds. Regenerate them with `npm run build`.
- [`tests/`](tests) holds game, interface and multiplayer checks. Run `npm test` for the offline suite.

[Verification](docs/VALIDATION.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/JNathan34/Rival-Raiders/issues)

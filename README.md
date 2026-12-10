<div align="center">

# Rival Raiders

<img src="src/brand/wordmark.webp" width="520" alt="Rival Raiders gold logo and blue helmet">

**Build a coastal village, explore the archipelago, and scout and raid friends’ islands.**

[**Play in your browser**](https://rivalraiders.plexpoint.uk/) · [**Download for offline play**](https://raw.githubusercontent.com/JNathan34/Rival-Raiders/main/dist/frontier-islands-v11.html) · [Game guide](docs/GAME_GUIDE.md) · [Multiplayer guide](docs/MULTIPLAYER.md)

[![Build and checks](https://github.com/JNathan34/Rival-Raiders/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/JNathan34/Rival-Raiders/actions/workflows/checks.yml)

<img src="docs/media/oakhaven.webp" width="1200" alt="Oakhaven, a developed coastal village in Rival Raiders, with isometric buildings, forest, beach and the resource HUD">

</div>

## Build your island

- **Grow a settlement.** Build residences, farms, mines and defenses. Watch islanders work, collect resources, and upgrade buildings while you play or after you return.
- **Make the layout yours.** Move buildings, draw paths and place connected walls. See building models, costs and unlock requirements in the Build menu.
- **Explore the archipelago.** Upgrade the Radar, spend gold to reveal new waters and scout the islands you discover. Complete daily quests and open the daily chest for more resources.
- **Play with friends.** Connect a village to save it across devices, then add friends by code. Scout their saved layouts and launch simulated raids using squads from your landing craft.

## The archipelago

<img src="docs/media/archipelago.webp" width="1200" alt="The archipelago chart showing discovered islands, Radar fog and the Copperwake scouting panel">

*Use the Radar to discover islands, then inspect nearby villages and outposts.*

## On your phone

<img src="src/brand/icon-192.png" width="64" alt="Rival Raiders home screen icon showing a blue-helmeted raider">

Open the online game and use your browser’s **Install app** or **Add to Home Screen** option. The installed app plays in landscape. Phone menus use larger tap targets and scroll where needed.

<img src="docs/media/phone-quests.webp" width="844" alt="Daily Quests in the landscape mobile interface">

<details>
<summary>More screenshots</summary>

### Build menu

![Searchable Build menu with illustrated models, costs, and category tabs](docs/media/build-menu.webp)

### Harbour

![Landing craft docked at their berths beside the coastal village](docs/media/harbour.webp)

### Loading screen

![Rival Raiders logo over a sunrise harbour scene, with the game loading progress below](docs/media/loading-screen.webp)

</details>

Screenshots show demo villages in the live game. [Brand artwork and credits](src/brand/README.md)

## Play online or offline

Open **Friends → Sign in with Google** to save your village online. Sign in with the same account on your other devices. Share your **friend code** to add people. Friend raids resolve on the server, and the results appear in your raid log.

Save the offline HTML file and open it in a browser. If your browser displays the HTML as text, use **Save link as**. Offline villages save in the browser where you play.

Drag to pan, scroll or pinch to zoom, and select a building to inspect it. On slower devices, use **Balanced** graphics in Settings.

## Run from source

Requires Python 3 and Node.js 24.

```sh
git clone https://github.com/JNathan34/Rival-Raiders.git
cd Rival-Raiders
npm ci
npm run build
python -m http.server 8000 --directory dist
```

Open [the local village](http://localhost:8000/frontier-islands-v11.html). Use `python3` if Python 3 is installed under that name. For a local multiplayer server with Cloudflare Workers and D1, follow the [multiplayer guide](docs/MULTIPLAYER.md).

- [`src/`](src) holds game rules, rendering, models and the interface.
- [`multiplayer/`](multiplayer) holds the Worker, friend raid rules and database migrations.
- [`dist/`](dist) holds both self-contained HTML builds. Regenerate them with `npm run build`.
- [`tests/`](tests) holds game, interface and multiplayer checks. Run `npm test` for the offline suite.

[Verification](docs/VALIDATION.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/JNathan34/Rival-Raiders/issues)

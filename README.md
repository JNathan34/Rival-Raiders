<div align="center">

# Frontier Islands

**An isometric island builder with a working village, an archipelago to explore, and friends to raid.**

[**Play in your browser**](https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/) · [**Download for offline play**](https://raw.githubusercontent.com/JNathan34/Frontier-Islands/main/dist/frontier-islands-v11.html) · [Game guide](docs/GAME_GUIDE.md) · [Multiplayer guide](docs/MULTIPLAYER.md)

[![Build and checks](https://github.com/JNathan34/Frontier-Islands/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/JNathan34/Frontier-Islands/actions/workflows/checks.yml)

<img src="docs/media/oakhaven.webp" width="1200" alt="Oakhaven, a developed coastal village in Frontier Islands, with isometric buildings, forest, beach and the resource HUD">

</div>

## Build your island

- **Grow a settlement.** Build residences, farms, mines and defenses. Watch islanders work, collect resources, and upgrade buildings while you play or after you return.
- **Make the layout yours.** Move buildings, draw paths and place connected walls. See building models, costs and unlock requirements in the Build menu.
- **Explore the archipelago.** Upgrade the Radar, spend gold to reveal new waters and scout the islands you discover. Complete daily quests and open the daily chest for more resources.
- **Play with friends.** Connect a village to save it across devices, then add friends by code. Scout their saved layouts and launch simulated raids using squads from your landing craft.

## In game

<img src="docs/media/build-menu.webp" width="1200" alt="The searchable Build menu, with illustrated building cards, construction costs and category tabs below the village">

*Browse Economy, Defense, Support and Decoration in the Build menu.*

<img src="docs/media/archipelago.webp" width="1200" alt="The archipelago chart showing discovered islands, Radar fog and the Copperwake scouting panel">

*Use the Radar to discover islands, then inspect nearby villages and outposts.*

<table>
  <tr>
    <td valign="top"><img src="docs/media/harbour.webp" width="760" alt="The coastal harbour with player-built landing craft docked at their berths"><br><sub>Build landing craft at the harbour and load squads for friend raids.</sub></td>
    <td valign="top"><img src="docs/media/phone-quests.webp" width="220" alt="Daily Quests and reward controls in a portrait mobile browser"><br><sub>Daily Quests on a phone-sized screen.</sub></td>
  </tr>
</table>

The screenshots were captured in the browser from the live game using demo villages.

## Play online or offline

The online edition starts in your village. Open **Friends** to connect it and get a private sign-in key for other devices. Share your **friend code** to add people. Friend raids resolve on the server and record the result in your raid log.

Save the offline HTML file and open it in a browser. If your browser displays the HTML as text, use **Save link as**. Offline villages save in that browser. To bring one online, use **Friends → Export village** in the downloaded game and **Import village** in the online edition before connecting it.

The game supports mouse and touch. Drag to pan, scroll or pinch to zoom, and select a building to inspect it. For slower devices, use **Settings → Graphics quality → Balanced**.

## Run from source

Requires Python 3 and Node.js 24.

```sh
git clone https://github.com/JNathan34/Frontier-Islands.git
cd Frontier-Islands
npm ci
npm run build
python -m http.server 8000 --directory dist
```

Open [the local village](http://localhost:8000/frontier-islands-v11.html). Use `python3` if Python 3 is installed under that name. For a local multiplayer server with Cloudflare Workers and D1, follow the [multiplayer guide](docs/MULTIPLAYER.md).

- [`src/`](src) holds game rules, rendering, models and the interface.
- [`multiplayer/`](multiplayer) holds the Worker, friend raid rules and database migrations.
- [`dist/`](dist) holds both self-contained HTML builds. Regenerate them with `npm run build`.
- [`tests/`](tests) holds game, interface and multiplayer checks. Run `npm test` for the offline suite.

[Verification](docs/VALIDATION.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/JNathan34/Frontier-Islands/issues)

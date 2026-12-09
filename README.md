<div align="center">

# Frontier Islands

### Build a village. Make room to grow.

A browser village builder set on a detailed isometric island.<br>
Collect resources, shape your settlement and push into the forest beyond.

[![Version 0.11](https://img.shields.io/badge/version-0.11-285e51?style=flat-square)](CHANGELOG.md)
![HTML and JavaScript](https://img.shields.io/badge/runtime-HTML_%2F_JavaScript-dfb967?style=flat-square&labelColor=263e35)
![Python 3 build](https://img.shields.io/badge/build-Python_3-527f72?style=flat-square&labelColor=263e35)
![Local single-player prototype](https://img.shields.io/badge/status-local_single--player_prototype-738073?style=flat-square&labelColor=263e35)

**[Get the game](#get-the-game) · [Features](#a-village-you-can-make-your-own) · [Run locally](#run-locally) · [Game guide](docs/GAME_GUIDE.md) · [Contributing](CONTRIBUTING.md)**

<img src="docs/media/desktop-world.jpg" width="1100" alt="Oakhaven, a village of timber houses, a teal-roofed Town Hall and resource buildings surrounded by dense woodland">

<sub>Actual v0.11 world rendered from the game’s Canvas layers. The HTML interface is not shown in this image.</sub>

</div>

## Get the game

The playable files are self-contained: game code, model geometry, icons and artwork are included. Playing requires a browser; there is no account, server backend, CDN or API key to configure.

| Download | Start here if… |
| --- | --- |
| **[Full game with animated menu](https://raw.githubusercontent.com/JNathan34/Frontier-Islands/main/dist/frontier-islands-v11.html)** | You want the complete menu-to-village experience. |
| **[Jump straight into Oakhaven](https://raw.githubusercontent.com/JNathan34/Frontier-Islands/main/dist/frontier-gameplay-v11.html)** | You want to open the village immediately. |
| [Browse the editable source](src) | You want to change the game or build on it. |

Save the HTML file and open it in your browser. If the download link displays source text, use **Save link as**. The first loading screen prepares the detailed models and forest caches; give it several seconds. **Settings → Visual detail → Balanced** reduces rendering work on slower devices.

## A village you can make your own

| Build and upgrade | Edit your layout | Explore the frontier |
| --- | --- | --- |
| **24 building and decoration types**, five levels, resource production, storage and timed construction. | Drag buildings, rotate gates, use temporary storage, and undo or redo changes before saving. | A **64×64 world** with **37 land regions** and more than **1,500 trees and boulders**. |
| Inspect current and next models, changed statistics, costs and builder availability before upgrading. | **Save** applies the draft; **Cancel** restores your layout. Production and upgrades continue safely while you edit. | Claim adjoining territory with gold, then clear individual obstacles or pay to clear the whole region. |

### Connected walls and a growing settlement

Draw a line to place timber or stone walls. Straight sections, corners and junctions connect automatically; gates rotate to match the approach. The entire line is validated before it charges resources, and existing matching segments are skipped.

The catalogue includes cottages, mines, quarries, lumber mills, farms, warehouses, gold vaults, markets, barracks, army camps, defensive structures and garden pieces. Two starting builders handle construction and upgrades. Builder’s Lodges add capacity, while objectives award materials and crystals. A confirmed **Finish now** action can spend crystals to complete a job.

### An illustrated interface

The gameplay UI has **34 original SVG icons**, a searchable building catalogue, resource details, upgrade comparisons, progress bars and objectives. Building controls appear in a right-side inspector on desktop and a bottom sheet on portrait screens. The editor includes a stored-building tray and dedicated placement controls.

The island uses a fixed **2.5D isometric view**. Buildings and vegetation are authored as three-dimensional polygon meshes, then projected and cached as detailed sprites. Roof tiles, timber framing, masonry, leaves, grass blades and flowers have modeled geometry. Water effects, chimney smoke, windmill sails and a lumber-mill waterwheel bring motion to the scene.

## The island and its artwork

<img src="docs/media/overview-world.jpg" width="1100" alt="The full forest island, with Oakhaven at its centre and adjoining regions available to claim">

*The expansion view, rendered from the actual game. Claiming a region leaves its forest standing until you pay to clear it.*

<details>
<summary><strong>Explore the building models, connected walls and original icons</strong></summary>

### Building collection

<img src="docs/media/new-building-models.png" width="900" alt="Actual model renders of warehouses, gold vaults, army camps, a market, fountain, builder’s lodge, gardens, lanterns, gates and connected walls">

### Walls and gates

<img src="docs/media/connected-walls.png" width="900" alt="Rendered timber and stone wall enclosures with connecting corners and gates">

### Interface illustrations

<img src="docs/media/original-svg-icons.png" width="900" alt="The 34 original interface icons shown at large and 28-pixel sizes">

These are model and SVG render sheets, rather than screenshots of the complete browser interface.

</details>

## Run locally

**Python 3** builds the game. A local web server gives browser saves a consistent origin:

```bash
git clone https://github.com/JNathan34/Frontier-Islands.git
cd Frontier-Islands
python build.py
python -m http.server 8000 --directory dist
```

Open **[localhost:8000/frontier-islands-v11.html](http://localhost:8000/frontier-islands-v11.html)**. Use `python3` instead of `python` if that is your system’s Python 3 command.

Edit the files in `src/`, then rerun `python build.py`. Both standalone HTML files are generated in `dist/`. Node.js is only needed for the optional development tests:

```bash
npm install
npm test
```

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Explore / zoom | Drag ground; wheel or + / − | Drag ground; pinch or + / − |
| Inspect | Click a building, tree or region | Tap it |
| Construct | Build → choose → position → Confirm | Same |
| Rearrange | Edit → drag → Save | Same; hold a building to start moving it |
| Undo / redo | Toolbar; Ctrl/Cmd+Z and Shift+Z | Toolbar |
| Draw walls | Select a wall, drag a line, confirm | Same |
| Rotate / cancel | R / Escape, or the buttons | Rotate / Cancel buttons |

The [game guide](docs/GAME_GUIDE.md) covers expansion prices, building limits, storage, save migration and the complete control set.

## Find your way around the source

| Area | Files |
| --- | --- |
| State, economy, regions and saves | [`game-core.js`](src/game-core.js) |
| Construction, editing, input and transactions | [`game-actions.js`](src/game-actions.js) |
| Interface and illustrations | [`game-ui.js`](src/game-ui.js), [`game-ui.css`](src/game-ui.css), [`ui-icons.js`](src/ui-icons.js) |
| Building and nature geometry | [`building-models.js`](src/building-models.js), [`nature-models.js`](src/nature-models.js) |
| Models, terrain, water and rendering | [`model-renderer.js`](src/model-renderer.js), [`environment.js`](src/environment.js), [`water-details.js`](src/water-details.js), [`render-loop.js`](src/render-loop.js) |
| Packaging and verification | [`build.py`](build.py), [`tests/`](tests) |

## Project status

**v0.11 implements the local single-player building and expansion loop.** Guards can be trained, but playable raids, combat simulation, multiplayer, accounts and cloud saves are not implemented. Progress is stored in the current browser; it does not synchronize between devices. Construction timers and costs are prototype balancing values.

The v0.11 verification pass completed **58 functional checks** across transactions, editing, gestures and interface actions. Those checks use native Canvas and a DOM-lite harness. Browser CSS and physical-device performance still need a real-browser pass. Read the [validation report](docs/VALIDATION.md) for the evidence and its limits.

For changes and development guidance, see the [changelog](CHANGELOG.md) and [contribution guide](CONTRIBUTING.md). Bugs and feature ideas can be raised through [GitHub Issues](https://github.com/JNathan34/Frontier-Islands/issues).

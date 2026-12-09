# Frontier Islands — v0.11

A self-contained browser village builder with an expanded forest island, original vector interface artwork, construction, wall placement and a transactional layout editor.

## Play

Open **dist/frontier-islands-v11.html** in a modern browser and press **Play**. **dist/frontier-gameplay-v11.html** opens directly into the village. Both files include all runtime code and artwork; they do not depend on a CDN, account, external image service or API key.

The first loading screen prepares the detailed building models, interface previews and forest caches. It can take several seconds. Use **Settings → Visual detail → Balanced** on a slower device. The approved animated main menu is preserved in the full version.

### Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Explore | Drag empty ground; arrow keys; hold Space to pan | Drag empty ground |
| Zoom | Wheel or + / − | Pinch or + / − |
| Inspect | Click a building, tree or region badge | Tap it |
| Build | Build → choose → tap or drag to position → Confirm | Same |
| Move one building | Inspect → Move → choose a new position → Confirm; or drag a selected building | Move action; or hold a building, then drag |
| Edit the whole layout | Edit → drag buildings → Save | Same |
| Undo / redo a layout change | Toolbar; Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y | Toolbar |
| Temporarily store a building | Edit → inspect → Store; or Store all | Same |
| Place stored buildings | Select a building in the tray and position it | Same |
| Build walls | Choose Timber Wall or Stone Wall → drag a line → Build | Same |
| Rotate a gate | Rotate button or R during placement/editing | Rotate button |
| Cancel a placement | Cancel or Escape | Cancel |
| Claim land | Expand → select an adjoining region → Claim → confirm | Same |
| Clear a tree | Select the tree → review its gold cost → Chop down tree | Same |
| Whole island / village view | Map / home controls at the edge of the screen | Same |
| Return to menu | Settings → Return to main menu | Same in the full game file |

After a wall line is built, the wall tool stays active for the next line. Cancel it when finished. An invalid or unaffordable line charges nothing; existing matching wall segments are skipped without charging again.

## Building and upgrading

The game contains 24 structure types: Town Hall, Cottage, Gold Mine, Stone Quarry, Lumber Mill, Barracks, Farm, Windmill, Blacksmith, Watchtower, Cannon, Mortar, Timber Wall, Stone Wall, Village Gate, Warehouse, Gold Vault, Army Camp, Market, Builder’s Lodge, Guardian Statue, Garden Fountain, Flower Garden and Lantern.

Each building has a model and five levels. The build catalogue groups them into Economy, Army, Defenses and Gardens, with search, costs, limits and Town Hall requirements. Town Hall is unique and is upgraded from the existing building rather than constructed again.

Selecting a building opens a desktop inspector or mobile bottom sheet. It shows production/storage or other relevant statistics, current output, move/collect actions and upgrade comparisons. The upgrade confirmation shows the current and next models, changed statistics, exact cost and duration. Construction and upgrades occupy builders and finish through the game simulation. Timber and stone walls connect automatically at straight runs, corners and junctions. Gates rotate along either tile axis.

There are two starting builders. Each completed Builder’s Lodge adds another, up to five. A construction card’s **Finish now** action spends crystals only after confirmation, costs one crystal per 15 seconds remaining rounded up, and releases the builder immediately. Village objectives award resources and crystals. There are no purchases.

## Layout editor

**Edit** creates a draft of building positions. Dragging, rotating, storing, Undo and Redo affect that draft. **Save** applies positions; **Cancel** restores the saved layout. The Town Hall cannot be stored or sold, and every stored building must be placed before the layout can be saved.

Resources, production and upgrade completion remain authoritative while a draft is open. Saving the layout merges only positions and orientation, so a completed upgrade or collected resource cannot be overwritten by an older draft. Construction, forest purchases, upgrades and crystal spending are blocked during editing. Moving existing structures is free, including structures currently under construction.

## Island expansion and economy

The world is a 64×64 tile grid, with 37 land regions. Four adjoining 8×8 regions form the starter territory. Dense woodland surrounds it. The initial generated world has 1,517 tree/boulder obstacles, plus decorative grass, shrubs, flowers, ferns and coastal planting.

Expansion has two separate transactions:

1. Claim an adjoining region. The first new region costs 4,500 gold; subsequent claims and more distant land cost more. Distant areas also require higher Town Hall levels.
2. Clear the trees or boulders needed for your next buildings. Young trees cost 200 gold, mature pines 400, mature oaks 550, ancient trees 900, and boulders 650. Clearing returns timber or stone. The region panel also offers confirmed whole-region clearing at the sum of its remaining obstacle costs.

Claiming a region leaves its forest intact. Unowned land, obstacles, water and occupied tiles all prevent placement. Cosmetic plants do not block building.

Producers hold output until collected. Each producer holds up to ten minutes of its current output. Base storage is 30,000 gold and 20,000 each of timber and stone. Warehouses increase timber/stone storage; Gold Vaults increase gold storage. Collection retains any overflow in the producer. Offline production is bounded and does not award repeated output on reload.

These costs and short construction timers are prototype balancing values, centralized in the source for future tuning.

## Interface and rendering

The gameplay UI uses 34 original SVG icons, with no screenshot-cropped icon assets. Models used in previews are rendered from the same geometry as the world. All SVG paint IDs are unique. Dialogs have focus handling, Escape/backdrop closing, focus restoration and inert backgrounds. The layout includes a right inspector on desktop, bottom sheet on portrait screens, and narrow-landscape adjustments. Actions use at least 44px touch targets.

The world is a fixed isometric **2.5D renderer**: original three-dimensional polygon meshes are projected, depth shaded and cached as high-resolution sprites. It includes roof tiles, masonry, timber framing, windows, doors, hardware, resource equipment, grass blades, leaves, flowers, shadows, water effects and animated windmill/waterwheel geometry. It does not use a freely rotating WebGL camera.

Terrain and scenery are cached separately. Scenery uses bounded small tiles, viewport culling and cached detail during camera gestures. The scenery cache has a 64 MiB budget; terrain and sprite caches use additional memory. The initial catalogue artwork is warmed in small steps behind the loading screen.

## Saves

Progress saves locally under `frontier-strategy-v11`. When that key is absent, a valid v10 or v09 save is migrated from the same browser origin. Buildings and cleared cells move by +19 in each coordinate to retain the village’s placement on the larger map. Resources, buildings and levels are retained. Existing foundations are marked cleared so the new forest cannot appear beneath migrated buildings. Older save keys remain untouched.

The loader rejects malformed resources, unknown model types, invalid levels/coordinates, overlapping structures, missing Town Hall and unowned building footprints. Invalid raw save text is kept in `frontier-strategy-v11-recovery` before a fresh village is created. Resetting the current village requires confirmation.

Browser storage belongs to the browser/origin. Downloaded HTML storage behavior can vary, and separate file locations may not share it. Serving the game from a stable web address gives it a consistent origin. Saves are not synchronized between PC and mobile.

## Scope

This version implements the village building and expansion loop. The army panel can train guards and increase capacity. Raids, combat simulation, multiplayer, accounts, cloud saves and purchases have not been implemented. Defense statistics are displayed for future combat work; they do not imply playable battles.

## Source and build

| File | Purpose |
| --- | --- |
| `src/game-core.js` | State, type definitions, economy, regions, forest generation, migration and validation |
| `src/game-actions.js` | Transactions, layout history, construction, paid clearing, input and placement overlays |
| `src/game-ui.js` | Live panels, catalogue, resources, focus handling and action bindings |
| `src/ui-icons.js` | Original SVG illustrations |
| `src/game-ui.css`, `src/game-body.html` | Responsive game interface |
| `src/building-models.js`, `src/nature-models.js` | Original model geometry |
| `src/model-renderer.js` | Depth rasterization, connected-wall variants, shadows, hit masks and preview artwork |
| `src/environment.js`, `src/water-details.js` | Terrain, planting, expansion overlays and water effects |
| `src/render-loop.js` | Layered rendering, bounded scenery caches, loading and animation |
| `src/menu-template.html` | Approved animated menu with embedded gameplay placeholder |
| `build.py` | Produces the two self-contained HTML files |

Run the commands below from the repository root. Python 3 is sufficient to build; use `python` instead of `python3` if that is your Python 3 command:

```sh
python3 build.py
```

For local development:

```sh
python3 -m http.server 8000 --directory dist
```

Then open `http://localhost:8000/frontier-islands-v11.html`.

## Verification

The included checks exercise actual game state and interaction code with a deterministic clock, a DOM-lite harness and native Canvas. They cover paid clearing/expansion, resource transactions, construction, upgrades, layout history, wall placement, save migration, pointer gestures and interface action bindings. Native Canvas renders inspect the actual world/model code and SVG artwork.

Install the optional test dependency with `npm install`, then run `npm test`. Read [the validation notes](VALIDATION.md) and the JSON receipts under `tests/` for exact checks and results.

A working browser renderer was unavailable in the build environment. CSS layout, browser-specific behavior and physical phone performance were not verified. Native Canvas images show the rendered world layers, not a browser screenshot of the HTML HUD. The SVG contact sheet shows the actual icon artwork.

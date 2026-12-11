# Changelog

## Development update · 2026-12-11

- Added cloud transitions between the village, archipelago, scouting, and raids. Scout by tapping a building to inspect its level, combat stats, and range.
- Updated landing craft and troop selection, added fleet reinforcement, and animated ramps, wake, and troop disembarkation. Troops keep a consistent scale on deck and ashore.
- Added Gunboat support with visible projectiles and Headquarters unlocks, and updated defense and mine behavior in raids.
- Refined construction, upgrade progress, builder availability, the placement panel, and dock upgrade signs.
- Added daily marketplace trades, player progression in the village profile, and an interactive model viewer in the showroom.
- Refreshed the GitHub screenshots for the village, harbour, build menu, scouting, and raids.

## Development update · 2026-12-10

- Renamed the game to **Rival Raiders**, launched the branded address, and added a new logo, app icon and harbour loading screen.
- Added Google sign-in for connected villages and landscape launch for the installed web app.
- Resized phone menus and touch controls, grouped mobile Settings into tabs, and adapted the HUD, Build menu and map for smaller screens.
- Added online villages with cross-device saves, friend codes, base scouting and server-resolved friend raids.
- Opened the Archipelago chart with Radar-gated discoveries, AI scouting and resource outposts.
- Added the landing craft harbour, squads, elemental statues, daily quest rewards and a daily chest.
- Rebuilt the coastal starting village and updated building progression, production, storage and vault protection.
- Added working villagers, staged construction, island audio and smoother opening, closing and reward animations.
- Refreshed the GitHub showcase with screenshots from the live game.

## 0.11 — 2026-12-09

### Added

- A 64×64 island with 37 land regions, a starter clearing and dense surrounding forest.
- Paid claims for adjoining regions, individual tree and boulder clearing, and confirmed whole-region clearing.
- A layout editor with dragging, gate rotation, undo/redo, temporary building storage, Save and Cancel.
- Connected timber and stone walls with line placement, automatic corners and junctions, and rotatable gates.
- Ten additional structure types: Stone Wall, Village Gate, Warehouse, Gold Vault, Army Camp, Market, Builder’s Lodge, Garden Fountain, Flower Garden and Lantern.
- Original SVG interface artwork, searchable construction catalogue, building inspectors, upgrade model comparisons and resource details.
- Timed construction and upgrades, builder capacity, objective rewards, and confirmed crystal spending to finish work immediately.
- Producer storage and collection limits, expanded resource storage, and bounded offline production.

### Changed

- Rebuilt the gameplay HUD and management panels around the detailed village artwork.
- Added desktop inspectors, portrait bottom sheets, narrow-landscape adjustments and larger touch controls.
- Replaced cropped gameplay icons with 34 original SVG illustrations.
- Moved scenery to viewport-aware tile caches with a 64 MiB cache budget, retaining overview detail during camera gestures.
- Warmed catalogue artwork and world caches in steps behind the loading screen.
- Preserved the existing animated main menu and detailed architectural and nature models.

### Fixed

- Wall construction now validates the whole line before spending and skips already-built matching segments.
- Gate connections follow their orientation.
- Saving a draft layout preserves ongoing production and completed upgrades.
- Stale upgrade and instant-completion confirmations cannot charge twice.
- Pinch gestures can return to one-finger panning without triggering an unintended selection.
- Region badge hit areas follow their visible size at small overview scales.
- Resource panels refresh producer output while preserving action focus and scroll position.
- Pressing Enter on a focused Cancel button cannot trigger placement confirmation.
- Migrated v10 foundations remain cleared when buildings are moved on the new island.

### Verification

- 28 state and transaction checks, 15 renderer/pointer checks, and 15 packaged interface checks passed.
- Confirmed that the full game embeds the exact standalone gameplay file and preserves the menu artwork.
- Checked the new model variants and inspected actual world, model and SVG renders.
- Rebuilt the extracted source archive and verified identical playable output.

See [the validation report](docs/VALIDATION.md) for test scope and limitations. This version remains a local village-building prototype; multiplayer, playable raids and cloud synchronization are outside its current scope.

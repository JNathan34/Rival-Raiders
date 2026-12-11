# Rival Raiders — v0.11

A self-contained browser village builder with an expanded forest island, original vector interface artwork, construction, wall placement and a transactional layout editor.

## Play

Open the [online edition](https://rivalraiders.plexpoint.uk/) and sign in with Google. The village opens after the game verifies your session and loads its models.

The loading screen prepares building models, previews and forest caches. **Settings → Display** offers **Low**, **Balanced** and **High** graphics. Low hides island characters and wildlife and reduces scenery effects. **UI size** scales the HUD and menus from 50% to 150% and saves the choice on this device. Install the online edition from your browser to launch the game in landscape.

Music starts after your first click, tap, or keypress. **Settings → Audio** has separate volume sliders for music and sound effects. A slider at 0% mutes that channel, and both settings are saved on this device.

### Controls

| Action | Mouse / keyboard | Touch |
| --- | --- | --- |
| Explore | Drag empty ground; arrow keys; hold Space to pan | Drag empty ground |
| Zoom | Wheel or + / − | Pinch or + / − |
| Inspect | Click a building, tree or boulder | Tap it |
| Build | Open **Build**, browse the bottom row with the wheel or arrows, choose a card, and confirm placement | Open **Build**, swipe through the cards, and tap one to place |
| Move one building | Drag a selected building and release, or use **Move** in Edit layout | Hold, drag and release, or use **Move** in Edit layout |
| Edit the whole layout | Settings → Edit layout → drag buildings → Save | Same |
| Undo / redo a layout change | Toolbar; Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y | Toolbar |
| Temporarily store a building | Settings → Edit layout → select a building → Store, or use Store all | Same |
| Place stored buildings | Select a building in the tray and position it | Same |
| Build walls | Choose Wall → drag a line → Build | Same |
| Cancel a placement | Cancel or Escape | Cancel |
| Clear an obstacle | Select it → check its reward → Chop or Remove | Same |
| Clear a tree | Select the tree → review its gold cost → Chop down tree | Same |
| Archipelago / village view | **Map** at the bottom right, then **Home** to return. Drag, use the arrow keys, or use the chart's zoom buttons. | Tap **Map**, drag or pinch, then tap **Home**. |
| Customize the village | Select the village badge to change the village name, your username and the crest | Same |

After a wall line is built, the wall tool stays active for the next line. Cancel it when finished. An invalid or unaffordable line charges nothing; existing matching wall segments are skipped without charging again.

## Building and upgrading

New villages start with a Headquarters, Sawmill, Residence tent and Watchtower. The Build menu defaults to **Economy**. The Vault unlocks at Headquarters level 2, Gold Storage at 3, Stone Storage at 6, Stone Quarry at 7, Iron Storage at 9, and Iron Mine at 10. **Support** contains the Barracks, Army Camp, Radar, Sculptor, Statue Storage, and Landing Craft. Build the free Radar at Headquarters level 1 to unlock the first expansion regions. You can have one Radar, and each of its five levels opens access to more clouded regions. **Decoration** contains fountains, gardens, and lanterns. Search looks across all four categories.

The Rocket Launcher unlocks at Headquarters level 13, occupies a 2×2 plot, and upgrades to level 15. The EMP Launcher unlocks at Headquarters level 17. It occupies one tile, takes iron to construct, and reaches level 10. Preview its levels in **Settings → Building showroom**.

The Land Mine, Boom Mine and Shock Mine unlock in **Defense** at Headquarters levels 4, 10 and 21. Land Mines and Boom Mines cost 20 wood each. Shock Mines cost 50,000 iron each. All three place instantly. Tap a mine to see its trigger range, blast radius and damage. Upgrade individual mines with gold to increase damage and, for Shock Mines, extend the stun. At HQ 25 you can place 24 Land Mines, 10 Boom Mines and six Shock Mines.

The village badge shows your player level and username. Completed buildings award 10 XP and completed upgrades award 20 XP. Walls award 1 XP for building and 2 XP for upgrading. Every 100 XP raises your player level. The Headquarters's own level controls building unlocks.

Most upgradeable buildings have 10–15 levels. The Sawmill, Stone Quarry and Iron Mine each have 13. Headquarters has 25 levels. Its timber roof changes to blue metal at level 6, and each upgrade adds to the same building. Saved Headquarters from the 15-level progression map to the level that represents their earned progress. Active upgrades keep their end times. Walls have eight levels and automatically connect across levels. Garden Fountains, Flower Gardens and Lanterns are level 1 decorations. See [the Blender library](../art/frontier-building-library.blend) for the available models.

Selecting a building highlights it and shows its name and level. Choose **Upgrade** to preview its next model, stats, cost and build time. Confirm from the upgrade panel to start the job. **Details** shows current stats for maxed-out buildings and decorations, plus progress for buildings under construction. Use Edit layout or drag a building on the map to relocate it. Buildings are permanent. Walls connect automatically along straight runs, corners and junctions.

Headquarters level 1 allows one Residence and one Farm. As Headquarters advances, the Build menu shows each current building limit and the next milestone when more slots become available. The four dedicated storage buildings each unlock one slot at a time.

| Building | Headquarters levels that open slots |
| --- | --- |
| Sawmill | Starts in the village |
| Stone Quarry | 2 |
| Iron Mine | 3 |
| Gold Mine | 6 |
| Wood Storage | 2, 5, 9, 13 |
| Gold Storage | 1, 6, 10, 13 |
| Stone Storage | 3, 8, 12, 14 |
| Iron Storage | 4, 10, 13, 14 |

The Sawmill, Quarry, and each mine have one slot per village. Earlier saves can still use any extra buildings already placed. At level 1 the Sawmill, Quarry, and Iron Mine produce 120 units per hour. The Residence earns 120 gold per hour at level 1. Clear boulders, claim daily quest rewards, or trade for stone after building a Market.

Select the Market and choose **Marketplace** to see three resource exchanges. Each offer lists the amount you give, the amount you receive, and how many trades are left. The board refreshes at local midnight. Higher player levels unlock larger, better-value exchanges, and Market upgrades add uses to each offer.

The first Headquarters upgrade costs 600 wood and takes five minutes. The first Sawmill upgrade costs 200 wood, takes five minutes and raises production to 210 per hour. Timers follow the displayed building level and use published Boom Beach timings, including the longer early schedules before the January 2026 changes. Frontier-only buildings and extra levels use estimates based on similar buildings. Jobs already underway keep their deadlines and can finish while the game is closed. [Classic Headquarters schedule](https://boombeach.neggsnetwork.com/boombeach/viewStructure/headquarters) · [Boom Beach timing tables](https://bb.heiyu100.cn/en/shuju.aspx) · [January 2026 timing changes](https://boombeach.fandom.com/wiki/Version_History)

**Settings → Unlimited resources** makes spending free for the current session. Your true balances are restored to the HUD when you turn it off. Building, upgrade, and clearing changes save as usual.

**Settings → Building showroom** opens a library of buildings, ships and harbour models. Choose a model to compare its levels, then select a card to open it in 3D. Drag or use the arrow keys to rotate it, and scroll or pinch to zoom.

You start with one builder. Completing Headquarters levels 6, 11, 13, and 14 unlocks one more builder at each milestone. A construction card’s **Finish now** action shows the crystal cost for the time remaining and releases the builder immediately after confirmation.

Timed building orders, upgrades and landing craft offer **Instant** alongside the standard order. Instant spends the shown crystals after confirmation and completes the work on the spot. The Headquarters upgrade panel previews the buildings, slots, troops and other benefits granted at the next level.

Open **Population** from Headquarters details or Settings. A level 1 Headquarters allows five residents and supplies basic shelter and food for two. Build residences for housing and farms for food, then upgrade Headquarters to raise its limit. Builder’s Lodges also provide housing. As the population grows, more islanders appear in the village and take jobs at the Sawmill, Farm, mines, Quarry, and Market.

## Daily chest

Select the gem chest beside **Build** and choose **Claim reward**. The daily chest starts at 500 gold and 3 gems. The gold reward grows with Headquarters level. The chest shows a countdown after claiming and refreshes at midnight on your device. Keep enough storage space for the full gold reward.

## Daily quests

Select the flag to see four daily quests and the countdown to midnight on your device. The quests draw from more than 100 tasks, including gathering resources, finishing buildings and upgrades, clearing trees and boulders, trading, and training guards. Targets use your player level and island production when the quests are assigned. Progress is saved and carries through a reload within the day. Claim completed daily rewards before midnight, with enough storage space for any materials included in the reward. Rewards earned under the previous quest system can be claimed from the same menu. When you claim a reward, the material and gem icons fly to their counters, which roll up on arrival.

## Elemental statues

The **Sculptor** unlocks under Support at Headquarters 5, and **Statue Storage** unlocks at Headquarters 12. The first Sculptor comes with seven Earth fragments. Claim daily quests to earn more power stones. Each element has its own fragments, shards, and crystals. The Sculptor refines seven fragments into a shard or seven shards into a crystal of the same element.

Carve an **Idol** from seven fragments, a **Guardian** from seven shards, or a **Masterpiece** from seven crystals. Each tier offers a stronger version of an element’s bonus. One statue can be carved at a time and the timer continues offline. Place a finished statue on the village grid to activate its bonus, or put it in Statue Storage to free the Sculptor. The Sculptor starts with three active slots and adds one per upgrade. Statue Storage holds one statue per level. You can deploy one Masterpiece per bonus.

| Element | Color | Possible bonuses |
| --- | --- | --- |
| Earth | Green | Gold, wood, stone, wheat, or iron production |
| Water | Blue | Defense health or damage |
| Fire | Red | Troop health or damage |
| Air | White | Raid rewards or power-stone drop chance |

Use **Reclaim** to dismantle a statue and recover one stone. Idols return a shard, and Guardians and Masterpieces return a crystal. Winning a raid against an AI base can award power stones.

## Archipelago

Open **Map** to see your island and four nearby islands before building a Radar. Once the Radar is ready, select a cloud to check its Radar requirement and gold price, then choose **Reveal** to chart the islands beneath it. Discoveries are saved. The harbour shortcut on the chart returns to your landing craft.

Load troops on a landing craft at the harbour. Select an AI base on the map to see its victory reward and gold attack price. **Scout** shows the shoreline and the layout you will face. Choose **Attack**, select a craft, and tap a marked part of the beach. The first deployment charges the gold fee. The craft sails to shore, lowers its ramp and unloads the squad. Drag to pan and pinch or scroll to zoom.

Tap a defense before launching to see its range. The defenders track and fire on troops after they land. Mortars and rockets aim at the ground, giving moving troops time to escape the impact. Troops fight automatically. Select an enemy structure to focus fire or choose **Retreat** to end the raid.

Destroy the Headquarters before time runs out to win. A defeated AI base becomes a liberated camp on the map, and battle loot goes to your home storage. Stone, iron and wheat enter the reward pool after you complete their village producers. Build a Stone Quarry before unlocking iron rewards through the Iron Mine.

Captured resource bases produce stone or iron, with up to 72 hours of local stock. Visit the base to collect its stock, move its buildings, or choose one building to upgrade. AI rivals return after four days in Survival. Choosing to upgrade a defense gives you one extra day. You can retake a reclaimed base and recover its uncollected stock.

Liberated camps produce a small amount of gold while you are offline, with up to 72 hours stored on the island for future tribute transport. In Survival, rivals try to retake each camp after three to six days. A successful defense keeps production running. If the camp falls, gold production pauses until you retake it, and the camp keeps its stored gold.

## Layout editor

**Edit** creates a draft of building positions. Dragging, rotating, storing, Undo and Redo affect that draft. **Save** applies positions; **Cancel** restores the saved layout. The Headquarters cannot be stored or sold, and every stored building must be placed before the layout can be saved.

Select **Edit layout** in the Build menu or in Settings. The editor’s **Build** button lets you browse the catalogue and return to the same draft. Use **Draw path** or **Erase path** to edit the village lanes and the route to the harbour. Tap a single tile or drag across several tiles. A focused map also supports the arrow keys and Enter. Each stroke can be undone, and **Save** keeps your paths for the next session.

Resources, production and upgrade completion remain authoritative while a draft is open. Saving the layout merges only positions and orientation, so a completed upgrade or collected resource cannot be overwritten by an older draft. Construction, obstacle clearing, upgrades and crystal spending are blocked during editing. Moving existing structures is free, including structures currently under construction.

## Island expansion and economy

The world is a 64×64 tile grid. New villages start with their Headquarters just inland from the lower landing beach. Palms, rocks and dune grass grow on the western stretch of sand, and the lower shoreline and its approach stay open. Existing villages keep their building positions. A gold outline traces the tree you select.

The islets, ruin, meadow plants, and wheat use editable [Blender scenery models](../art/oakhaven-coast.blend). Use **Settings → Island animation** to pause wind and other ambient movement.

### Landing craft harbour

New Survival villages start with a small landing craft ready at berth 1. Choose **Build → Support → Landing Craft** to start construction in the next available berth. Two berths are available at Headquarters level 1, a third at level 4, and a fourth at level 6.

Pan to the harbour and select a craft or its dock upgrade sign to see its actions. **Info** shows its current capacity. **Upgrade** opens the upgrade preview. **Add Troops** or **Change Troops** opens the squad picker, which fills the craft to the selected troop’s capacity. Loaded squads stay on their own craft across saves. Changing a squad credits the gold paid for it toward the replacement, with any refund capped by your storage. **Reinforce** tops up missing troops from the village or archipelago.

Riflemen are the starter infantry. The Minigunner, Rocketeer, Grenadier, Brute, Medic, and Sniper unlock as Headquarters grows. The Grenadier damages nearby structures and the Medic heals allies. The 12 crew and four companions can all be used as profile pictures under **Profile → Edit player profile**. The troop artwork adapts KayKit Adventurers by Kay Lousberg. [Troop GLB models and CC0 licence](../art/troops) · [Blender crew and companion models](../art/rival-raiders-crew.blend)

A starter Landing Craft has five deck spaces and carries one troop type at a time. Upgrading a craft adds one deck space. Headquarters unlocks higher craft upgrades. Open a craft's upgrade preview to see which troops gain room and choose a timed upgrade or pay crystals to finish immediately. Timed upgrades continue offline and the craft can still carry its existing squad while it upgrades. Creative upgrades are free and immediate. The picker shows each troop’s deck space and how many fit on the current craft.

The harbour starts with a wooden dock and a gunboat moored on the other side from the landing craft. The starter craft uses the detailed raised ramp model at the dock and the lowered ramp model when it reaches the beach. At Headquarters level 4 the dock gets steel braces, and at level 8 it becomes a concrete quay. The landing craft gets a larger model at each harbour stage. The gunboat gains a reinforced hull at gunboat level 5 and a larger bridge with a radar mast at level 9. Boats bob gently in Balanced and High graphics when motion is enabled on your device. [Blender harbour models](../art/oakhaven-landing-harbour.blend) · [Landing craft source models](../art/landing-craft)

Select the Gunboat in the harbour to see its starting energy or order a refit. It starts with 12 energy and gains 2 per level, up to level 16. A timed refit uses a builder and the boat stays available at its current level until the refit finishes.

In a raid, choose a landing point inside the shoreline zone. Troops walk down the ramp in groups and spread out toward the flag. Select a Gunboat ability and tap its target. Each repeated use of that ability costs more, and every enemy building destroyed restores 3 energy.

Abilities unlock at the completed Headquarters level in Survival and Creative. Artillery is available at level 1, Flare at 3, Medkit at 4, Shock Bomb at 7, Barrage at 10, Smoke Screen at 14, and Critters at 19.

Expansion has two separate transactions:

Clear individual trees or boulders wherever you want to build. Select a tree and choose **Chop** to send out the lumberjack. Nearby trees cost 250 gold for young trees, 700 for mature trees, and 2,000 for ancient trees. Prices rise beyond eight tiles from your village’s original starting area, and larger trees yield more wood. Oaks yield five more units of wood than pines of the same size. Boulders cost 650 gold and yield stone. Select an obstacle to see its exact cost and reward.

You can build on any unoccupied grass tile after clearing its obstacles. Cosmetic plants do not block building.

Tap a resource counter to see its current balance, capacity, hourly production, and any buildings ready to collect from. The bubble above a producer appears when it reaches 10% of the amount it can hold at its current level. Tap a producer that shows its resource bubble, tap the bubble itself, or choose **Collect all** in storage to gather that resource from every producer. If the building has no bubble, tapping it opens its actions. After collecting, tap the building again to open its actions. Each producer fills to its own capacity, including while offline, and keeps any overflow when village storage is full. The level 8 Iron Mine holds 70,000 iron and produces 2,400 per hour. A level 10 Sawmill or Stone Quarry holds 130,000 and produces 3,500 per hour. [Iron Mine](https://boombeach.fandom.com/wiki/Iron_Mine) · [Sawmill](https://boombeach.fandom.com/wiki/Sawmill) · [Quarry](https://boombeach.fandom.com/wiki/Quarry)

Base capacity is 30,000 gold and 20,000 each of wood, stone, wheat and iron. Each finished storage building adds the capacity for its current level. Crystal storage is unlimited.

| Building | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 | Level 6 | Level 7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gold Storage | 15,000 | 25,000 | 40,000 | 80,000 | 150,000 | 250,000 | 500,000 |
| Wood Storage | 25,000 | 50,000 | 100,000 | 150,000 | 200,000 | 300,000 | 500,000 |
| Stone Storage | 8,000 | 16,000 | 32,000 | 64,000 | 125,000 | 250,000 | 500,000 |
| Iron Storage | 8,000 | 16,000 | 32,000 | 64,000 | 125,000 | 250,000 | |

The dedicated storage curves follow the Boom Beach tables for the levels this game uses. [Gold Storage](https://boombeach.fandom.com/wiki/Gold_Storage) · [Wood Storage](https://boombeach.fandom.com/wiki/Wood_Storage) · [Stone Storage](https://boombeach.fandom.com/wiki/Stone_Storage) · [Iron Storage](https://boombeach.fandom.com/wiki/Iron_Storage)

### Vault and raid protection

Gold, Wood, Stone and Iron Storage increase the village limit for their matching resource. The Vault protects a reserve of resources already collected into village storage and a percentage of the remaining balances and uncollected production. The resource panels show the combined amount protected and the amount at risk. If your Headquarters falls in a friend raid, the attacker can take a limited share of the exposed resources. [Vault](https://boombeach.fandom.com/wiki/Vault) · [Attacking and defending](https://support.supercell.com/boom-beach/en/articles/attacking-defending.html)

| Vault level | Health | Gold reserve | Wood, stone and iron reserve each | Outside protection |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1,600 | 5,000 | 5,000 | 20% |
| 2 | 2,000 | 20,000 | 10,000 | 38% |
| 3 | 2,500 | 70,000 | 40,000 | 58% |
| 4 | 3,200 | 220,000 | 120,000 | 74% |
| 5 | 4,100 | 600,000 | 300,000 | 84% |

Saved resources remain available even when balances exceed the current storage limit. Old Warehouses are removed from saved villages, freeing their plots.

These costs and short construction timers are prototype balancing values, centralized in the source for future tuning.

## Interface and rendering

The gameplay UI uses original illustrated icons. Models used in previews are rendered from the same geometry as the world. All SVG paint IDs are unique. Dialogs have focus handling, Escape/backdrop closing, focus restoration and inert backgrounds. Select a building and choose Details to compare its current and next-level stats, see the price and build time, and start an upgrade. The panel then shows the job's progress. Actions use at least 44px touch targets.

The fixed isometric renderer projects three-dimensional models into high-resolution sprites. Sawmill blades animate separately from their buildings. Placement guides sit on the terrain layer, beneath trees and buildings.

Terrain and scenery are cached separately. Close views render visible sprites at full detail while panning. Distant views use small cached scenery tiles, with a 64 MiB scenery cache budget. Terrain and sprite caches use additional memory. The initial catalogue artwork is warmed in small steps behind the loading screen.

Crabs scuttle across the sand, and turtles wander the beach or swim near schools of reef fish. Wildlife is decorative and stays visible with its movement paused when island animation is off. The editable models are in [the Blender wildlife library](../art/oakhaven-wildlife.blend).

Residents visit homes and gather around village pathways. Farmers, miners and sawmill workers walk between homes and finished workplaces, while watchtower lookouts patrol their decks. These ambient characters follow the placed layout and pause with **Island animation**.

## Saves

Progress saves locally under `frontier-strategy-v11`. When that key is absent, a valid v10 or v09 save is migrated from the same browser origin. Buildings and cleared cells move by +19 in each coordinate to retain the village’s placement on the larger map. Resources, buildings and levels are retained. Existing foundations are marked cleared so the new forest cannot appear beneath migrated buildings. Older save keys remain untouched.

The loader rejects malformed resources, unknown model types, invalid levels/coordinates, overlapping structures, missing Headquarters and non-grass building footprints. Invalid raw save text is kept in `frontier-strategy-v11-recovery` before a fresh village is created. Resetting the current village requires confirmation.

Earlier browser-only saves belong to the browser and address where you played. Sign in there to bring an existing local village into a new account. To open a connected village on another device, sign in with the same Google account.

## Scope

The online edition supports friend requests, scouting saved player bases, cloud saves and server-resolved friend raids. The Archipelago supports AI scouting and Radar progression. See the [multiplayer guide](MULTIPLAYER.md) for account setup, raid outcomes and save handling.

## Source and build

| File | Purpose |
| --- | --- |
| `src/game-core.js` | State, type definitions, economy, forest generation, migration and validation |
| `src/game-actions.js` | Transactions, layout history, construction, paid clearing, input and placement overlays |
| `src/game-ui.js` | Live panels, catalogue, resources, focus handling and action bindings |
| `src/ui-icons.js` | Original SVG illustrations |
| `src/game-ui.css`, `src/game-body.html` | Responsive game interface |
| `src/building-models.js`, `src/nature-models.js` | Original model geometry |
| `src/model-renderer.js` | Depth rasterization, connected-wall variants, shadows, hit masks and preview artwork |
| `src/environment.js`, `src/water-details.js` | Terrain, planting, expansion overlays and water effects |
| `src/render-loop.js` | Layered rendering, bounded scenery caches, loading and animation |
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

The included checks exercise actual game state and interaction code with a deterministic clock, a DOM-lite harness and native Canvas. They cover paid obstacle clearing, resource transactions, construction, upgrades, layout history, wall placement, save migration, pointer gestures and interface action bindings. Native Canvas renders inspect the actual world/model code and SVG artwork.

Install the test dependencies with `npm ci`, then run `npm test`. Read [the validation notes](VALIDATION.md) and the JSON receipts under `tests/` for exact checks and results.

The README includes screenshots from the live game at desktop and phone viewport sizes. The [validation notes](VALIDATION.md) describe the browser and multiplayer checks.

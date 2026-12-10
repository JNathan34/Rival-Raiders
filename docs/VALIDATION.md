# Rival Raiders verification

## Game and packaging

Run `npm ci`, `npm run build`, then `npm test`. GitHub Actions rebuilds both offline HTML files, checks that they match the committed source and runs the regression suites.

| Suite | Checks | Coverage |
| --- | ---: | --- |
| Game logic | 85 | Save migration, building limits, layout transactions, timed work, economy, Radar discoveries, resource outposts, statues, raids, quests and daily rewards |
| Pointer and rendering | 50 | Building selection, mouse and touch input, placement, paths, model upgrades, animation, camera movement and the harbour |
| Interface | 32 | Catalogue, HUD, modal focus, resource counters, rewards, quests and narrow-screen controls |
| Packaging | — | Matching standalone builds, unique static IDs and embedded runtime assets |

The automated game checks run with native Canvas and a DOM-lite harness. The tracked JSON receipts in [tests](../tests) record the suite results and package hash.

## Multiplayer

Run `npm run test:multiplayer` with the [local Worker and D1 database](MULTIPLAYER.md) running. The suite creates disposable villages and checks friend requests, private scouting, cross-device saves, stale writes, both raid outcomes and duplicate-request protection.

The same flow passed against the live Cloudflare deployment. It verified that a successful raid credits the attacker and debits the defender exactly once.

## Browser verification

Checked the live game with Chromium at desktop, phone and tablet viewport sizes. Checks included the landscape app layout, mobile Settings, Build search, layout editing, resource panels, the harbour, quests, and the archipelago. The [README](../README.md) screenshots use demo villages on the live site. Physical-device performance remains unmeasured.

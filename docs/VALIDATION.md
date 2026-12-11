# Rival Raiders verification

## Game and packaging

Run `npm ci`, `npm run build`, then `npm test`. GitHub Actions rebuilds both HTML files, checks that they match the committed source and runs the regression suites.

| Suite | Checks | Coverage |
| --- | ---: | --- |
| Game logic | 100 | Save migration, building limits, layout transactions, timed work, economy, Radar discoveries, resource outposts, statues, raids, quests and daily rewards |
| Pointer and rendering | 56 | Building selection, mouse and touch input, placement, paths, model upgrades, animation, camera movement and the harbour |
| Interface | 43 | Catalogue, placement, HUD, modal focus, resource counters, rewards, quests, Gunboat unlocks and narrow-screen controls |
| Packaging | — | Matching standalone builds, unique static IDs and embedded runtime assets |

The automated game checks run with native Canvas and a DOM-lite harness. The tracked JSON receipts in [tests](../tests) record the suite results and package hash.

## Multiplayer

Run `npm run test:multiplayer` and `npm run test:google`. The suites start an isolated local D1 database and use test-signed identities. Checks cover friend requests, private scouting, cross-device saves, stale writes, raid results and duplicate-request protection.

The same flow passed against the live Cloudflare deployment. It verified that a successful raid credits the attacker and debits the defender exactly once.

## Browser verification

Checked the current game build with Chromium at desktop and phone viewport sizes. Checks included the Build catalogue and placement panel, harbour upgrade signs, archipelago scouting, Gunboat unlocks, and staged troop disembarkation. The [README](../README.md) screenshots use demo villages from the current packaged build. Physical-device performance remains unmeasured.

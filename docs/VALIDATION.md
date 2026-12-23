# Rival Raiders verification

## Game and packaging

Run `npm ci`, `npm run build`, then `npm test`. GitHub Actions rebuilds both HTML files, checks that they match the committed source and runs the regression suites.

| Suite | Checks | Coverage |
| --- | ---: | --- |
| Combat and related controls | 42 | Replay compatibility, island layouts, troop deployment, support abilities, resource protection, XP and rewards |
| Game logic | 133 | Save migration, building limits, layout transactions, timed work, economy, Radar discoveries, resource outposts, statues, raids, quests and daily rewards |
| Pointer and rendering | 74 | Building selection, mouse and touch input, placement, paths, model upgrades, animation, camera movement and the harbour |
| Interface | 74 | Catalogue, placement, HUD, modal focus, resource counters, rewards, quests, Gunboat unlocks and narrow-screen controls |
| Packaging | — | Matching standalone builds, unique static IDs and embedded runtime assets |

The automated game checks run with native Canvas and a DOM-lite harness. The tracked JSON receipts in [tests](../tests) record the suite results and package hash.

## Multiplayer

Run `npm run test:multiplayer` and `npm run test:google`. The suites start isolated local D1 databases and use test-signed identities. Checks cover friend requests, private scouting, cross-device saves, stale writes, raid results and duplicate-request protection.

Run `npm run test:battles` for a focused pass. It includes the same island fought voluntarily and as a map opponent, online protection, concurrent departures, resuming after a refit, and transfer limits when a defender spends resources. Check both sides of a raid in the local lab. A production release check can verify the public build and deployed Worker without raiding a live island.

## Browser verification

After building, run `npx playwright-core install chromium` and `npm run test:battles:browser`. The test runs two accounts on a disposable local D1 instance, taps through the fleet picker and all four beach corners at 844 × 390, measures the Headquarters health bar at two zoom levels, checks free practice and replays, drops both paid raid responses, reloads, then verifies the defender's report and balances. Set `RR_BROWSER` to `firefox` or `webkit` with the corresponding Playwright browser installed to repeat in either engine. Set `RR_TEST_SHOTS` to a folder to keep screenshots.

Physical-device performance remains unmeasured.

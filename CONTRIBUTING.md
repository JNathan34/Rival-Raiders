# Contributing to Frontier Islands

Frontier Islands is an evolving browser village builder. Useful contributions include reproducible bug reports, clearer interaction feedback, responsive interface improvements, and focused changes to building, editing or expansion.

For a larger feature, open a [feature request](https://github.com/JNathan34/Frontier-Islands/issues/new?template=feature_request.yml) describing the player’s goal and proposed scope before investing in a large change. For a bug, use the [bug report form](https://github.com/JNathan34/Frontier-Islands/issues/new?template=bug_report.yml) with the steps that reproduce it.

## Set up locally

Python 3 builds the standalone game. Node.js 24 and npm run the regression suites and the local multiplayer server.

```sh
git clone https://github.com/JNathan34/Frontier-Islands.git
cd Frontier-Islands
python3 build.py
python3 -m http.server 8000 --directory dist
```

Open <http://localhost:8000/frontier-islands-v11.html>. The gameplay-only file is `dist/frontier-gameplay-v11.html`. On Windows, use `python` in place of `python3` if that is how Python is installed.

Serve the game from the same local address while testing saves. Browser storage belongs to an origin; changing between downloaded files, ports and hostnames can produce a different saved village.

## Make changes in the source

Edit `src/`, then rebuild. The files in `dist/` are generated and should be committed alongside a source change when their content changes.

| Area | Start here |
| --- | --- |
| Resources, saves and costs | `src/game-core.js` |
| Construction, layout editing and input | `src/game-actions.js` |
| Panels, catalogue and interface actions | `src/game-ui.js` |
| Interface styling and structure | `src/game-ui.css`, `src/game-body.html` |
| Original SVG illustrations | `src/ui-icons.js` |
| Buildings, vegetation and world rendering | The model, environment and renderer files in `src/` |
| Friend requests, cloud saves and raids | `src/cloud-village.js`, `multiplayer/` |

Keep the playable HTML self-contained. Building previews and the world should use the same authored geometry. Preserve unique SVG paint IDs when adding icons, and keep interface actions routed through the game’s action API rather than changing resource state in a panel.

Changes to saves, costs or editing should preserve existing villages and keep transactions atomic: a rejected placement must not charge resources, and a cancelled layout must not lose upgrades or production. Extend the relevant regression check when a change affects those guarantees. The v10 migration fixture is in `tests/fixtures/`.

## Verify the change

From the repository root:

```sh
npm ci
npm run build
npm test
```

For the multiplayer checks, start the [local Worker and D1 database](docs/MULTIPLAYER.md) and run `npm run test:multiplayer`.

The npm commands locate Python 3 on Windows, macOS and Linux. Install Python 3 and make sure it is available through `python3`, `python`, or the Windows `py` launcher before running them.

The suites write JSON receipts under `tests/`. Review and include relevant updated receipts with a change. Large temporary Canvas renders and static UI exports are ignored; choose useful preview images deliberately for `docs/media/`.

The current automated harness exercises actual game and UI code through DOM-lite and native Canvas. It does not replace a browser layout or real-device test. For interface or gesture changes, also try the game in a browser and describe the browser, device, orientation and input method you checked. See [the validation notes](docs/VALIDATION.md) for the existing coverage and limits.

## Open a pull request

Explain the player-visible problem, what changes, and how you checked it. Include screenshots or a short recording when appearance or interaction changes. Mention any remaining limitations or migration effects, and keep unrelated changes in separate pull requests.

# Frontier Islands v0.11 — verification

Final gameplay SHA-256:

`b719f492affdcd85a75b19a81389766a44de6023b91e33e1d99c2717ae677afb`

## Functional checks

**58 checks passed; zero failed.**

| Suite | Passed | What it exercises |
| --- | ---: | --- |
| `tests/logic_regressions.cjs` | 28 | Actual state/actions with deterministic time: resource charges, paid tree/region clearing, builder limits, construction, upgrades, crystal completion, layout transactions, walls, resource caps, migration and invalid saves |
| `tests/pointer_regressions.cjs` | 15 | Actual models, hit masks and handlers: taps, long press, dragging, editing, panning, pinch release order, cancellation, zoom anchors, wall lines and small-screen region badge edges |
| `tests/ui_regressions.cjs` | 15 | Packaged HTML and actual interface code: catalogue, search/model previews, inspectors, confirmations, timers, crystals, stored tray, objectives, resources, settings, focus and a 390×844 viewport |

These suites use a DOM-lite harness and native Canvas, not a complete browser.

Specific regressions checked:

- A blocked or unaffordable wall line does not partly build or partly charge.
- An existing matching wall segment is not bought again when extending a line.
- Rotated gates connect walls along the correct axis.
- An expired/stale confirmation cannot charge a completed upgrade or crystal completion twice.
- Applying a layout preserves production and completed upgrades, and Cancel restores positions without deleting buildings or levels.
- Stored buildings must be placed before saving; the Town Hall cannot be stored.
- Both pinch release orders continue cleanly into one-finger panning.
- A selected region price badge remains selectable at its edges at mobile overview scale.
- Resources in an open panel continue updating after the initial production tick while preserving the focused Collect button.
- Enter on the placement Cancel button yields native button handling and cannot trigger the global confirm shortcut.
- A legacy cottage moved from (11,8) to (30,27) retains cleared foundations when moved again; the new forest cannot appear underneath it.

The live catalogue contained 133 SVG elements with 931 unique paint IDs and 174 valid paint references. All 23 constructible model previews hydrated in the phone-viewport functional check. The unique Town Hall is managed from the existing structure.

## Models and world renders

The model work checked 210 new model/orientation/wall-connection scenarios and 116,508 finite faces. The 65 existing non-wall type/level meshes and existing animated rotor interfaces were preserved. The icon contact sheet was rendered from the actual SVG markup and inspected at large and 28px sizes.

Final native Canvas renders used the packaged gameplay file above. Inspected views include the village, full island and an 8× sampled model close-up. Desktop, portrait and landscape world layers were rendered. The larger island contains 2,410 scene objects in the default high-detail scene, including 1,517 tree/boulder obstacles.

The final renderer run recorded:

| Native Canvas viewport | Render pixels | Cached-frame median |
| --- | --- | ---: |
| 1440×900 | 2880×1800 | 6.8 ms |
| 390×844 | 780×1688 | 6.8 ms |
| 844×390 | 1688×780 | 6.1 ms |

Warm-up took 150 scheduled frames and about 12.8 seconds in that software-rendering run. These timings vary with host load and do not predict browser or phone performance. The scenery tile cache is bounded to 64 MiB; terrain and model rasters require additional memory. The measured model raster/shadow estimate after the close-up was approximately 135 MiB.

## Package integrity

`tests/package_validation.py` verifies:

- The full menu file embeds the exact current standalone gameplay bytes.
- The approved menu image retains its original byte content.
- Static HTML IDs are unique.
- Runtime image/script/style dependencies are embedded.
- Build placeholders and legacy cropped gameplay icon assets are absent.

The source archive is also extracted and rebuilt with Python to verify the same gameplay and full-game hashes.

## Limits of verification

A working browser renderer was unavailable. CSS layout, native browser focus/gesture behavior, Safari/Android compatibility and physical-device performance have not been certified. Responsive CSS was reviewed from source and sizing constraints, while the actual action bindings and focus algorithms were tested in the DOM-lite harness.

The included world images are native Canvas renders. The icon sheet is genuine SVG output. Neither is presented as a browser screenshot of the full HTML interface. No online multiplayer or combat checks apply; those systems are outside this version.

## Receipts

- `tests/v11-logic-results.json`
- `tests/v11-pointer-results.json`
- `tests/v11-ui-results.json`
- `tests/building-model-validation.json`
- `tests/final-renders/render-report.json`
- `tests/package-validation.json`

Run `npm test` after installing the optional native Canvas development dependency. Building the playable files requires only Python 3.

# Tour: hall width, annex front windows and south-wall door alignment

Objective: apply the user's corrections after reviewing the deploy.
Branch: fix/tour-hall-width-and-annex-front · Delivery: ff-merge + push on user request · Runner: vitest, Playwright, tsc, lint, build.

## Specs

- S1 (user, verbatim): "el salon tendría que ser más ancho 1m aproximadamente"
  - Interpretation: hall width (z, currently 10 m) becomes 11 m; length (x, 18 m) unchanged. Everything derived from the hall width follows (walls, gables, trusses, roof, ceiling, plinth, galería/back side, front door position logic, tables, carpet, south-wall fit-out, annex z-extent where it is tied to the hall, walk colliders and spawn, aerial camera views). Prefer deriving from `dimensions.hall.width` over hand-edited literals.
- S2 (user, verbatim): "desde el frente el anexo tiene una sola ventana cuando son 2"
  - The annex front face (+z, toward the forecourt) gets 2 windows instead of 1, same style as the existing frosted 3-pane window, evenly placed on that face unless photos show otherwise (check docs/superpowers/specs/assets/barbatos-photos/01-fachada-frente-atardecer.jpg and 02-fachada-frente-noche.png).
- S3 (user, verbatim): "Las puertas en la pared sur siguen estando mal alineadas" — pending clarification from the user on which doors and relative to what; not started.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1, S2 | delegated (personal rule: plans run with subagents) | done (uncommitted; parent commits) | |
| T2 | S3 | blocked on user answer | pending | |

## Log

- L1 (2026-12-01, user, verbatim): "Las puertas en la pared sur siguen estando mal alineadas, desde el frente el anexo tiene una sola ventana cuando son 2, el salon tendría que ser más ancho 1m aproximadamente"
- L2 (T1 design, S1): `dimensions.hall.width` 10 -> 11 (hz 5.5). Everything else derives from hz already (walls, gables, trusses, roof, floor, plinth, gallery, annex zFront/zBack, pergola, tables, point lights, spawn). New `south.estimatedForWidth: 10`: south-gable z values are photo estimates for a 10 m hall; layout shifts the back group (corridor, kitchen door, pass window, bar, pendants, AC, column, entrepiso front + posts) by -0.5 with the -z wall and the front group (6-pane window, glazed door, fluted wall) by +0.5 with the +z wall, so the gap between column and 6-pane window grows 1 m and nothing is stretched. The kitchen shifts rigidly with the back (room z0/z1 both -0.5, same 9.42 m length); the vestibule grows 1 m. `lot.length` 60 -> 61 so the front wall stays 12.65 m from the hall front (back wall is anchored to the gallery). Vegetation/fire pit anchored to the back wall move -0.5 with it. kitchen.ts hardcoded z (sinks, shelf) now relative to the pass counter.
- L3 (T1 design, S2): annex `frontWindow` -> `frontWindows {width, height, fromWest: [1.5, 4.7]}` (centres x -13.5 and -10.3). Photo 01 shows two windows on that face (one partly cut at the left edge); placed so each lies fully over a room (front restroom x -14.8..-11.0, vestibule x -10.8..-9), none over a partition.
- L4 (T1 tests/evidence): RED first (`hall-width.test.ts`, 6 failed), then GREEN. Updated on purpose: layout.test.ts (hz 5.5, slope, annex z, pergola z 8.5, gallery zInner/zPosts/zRoofOuter, annex frontWindows, lot 61x38 z -42.85..18.15, target bounds, fire pit z -35.85, tables z +-2.9, front/back point lights z 6.3/-7.5, vegetation absolute z -0.5, photinia z -16.5), elements.test.ts (annex 2 frosted windows, park side walls 61), south-wall.test.ts (opening z0/z1 shifted, solid-sample points derived), walk.test.ts (spawn z 4.6, alcove and shelving probe points derived from K), e2e/walk-desktop.spec.ts (waypoints shifted -0.5). Verification: vitest 560 passed, tsc clean, lint clean, build ok, playwright 30 passed.

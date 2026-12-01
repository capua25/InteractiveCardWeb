# Tour photo review and envelope letter transition

Objective: re-check the south wall and kitchen model against the user's photos and fix discrepancies; animate the envelope letter into a full-screen transition to the main page.
Branches: feat/tour-photo-review (main checkout, includes fix/barbatos-location commits) and feat/envelope-letter-transition (worktree ../InteractiveCardWeb-worktrees/envelope-letter-transition). Delivery: ff-merge both into main and push on user request. Runner: vitest, Playwright, tsc, lint, build.

## Specs

- S1 (user, verbatim): "Volve a revisar las fotos y fijate si lo que hiciste está bien."
  - Scope: the work of odd/tasks/tour-south-wall-and-kitchen.md (grey block interior, south gable fit-out, kitchen annex, corridor, annex exterior, plinth) compared against docs/superpowers/specs/assets/barbatos-interior/01..10 and the earlier photos in docs/superpowers/specs/assets/barbatos-photos/.
  - Acceptance: a written discrepancy list (photo → what the model does → fix or reason not to fix), and the clear discrepancies fixed. Do not invent elements the photos don't show.
- S2 (user, verbatim, 2026-12-01): "quiero que cuando se abre el sobre, la hoja que sale del sobre pase a ocupar toda la pantalla y transicione a la página principal" — and later: "Tambien implementá lo de la animacion del sobre".
  - Assumptions (parent defaults): the letter that slides out grows to fill the viewport, then cross-fades or morphs into the main page; respects `prefers-reduced-motion` (simple fade); no layout jump or scroll lock left behind; keyboard and screen-reader behaviour of the envelope preserved.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1 | delegated (Writer trigger a: parallel with T2, separate worktree) | done | 392439d |
| T2 | S2 | delegated (Writer trigger a: parallel with T1, separate worktree) | done | see git log (envelope commit) |

## Log

- L1 (2026-12-01, user, verbatim): "Volve a revisar las fotos y fijate si lo que hiciste está bien. Tambien implementá lo de la animacion del sobre"
- L2 (T1, photo review, covers S1). Method: all 10 interior photos + the 6 older ones read against model screenshots from comparable viewpoints (walk mode, "Vaciar", plus aerial from the park side). Screenshots: scratchpad `review/before-*.png` and `review/after-*.png` (p03 corridor, p04 column/corridor/door, p06/p07 south wall, p08 bar toward the gallery, p09/p10 kitchen, aerial-*). No CodeGraph index existed, so grep/Read was used.

  | Photo | Model did | Verdict |
  |---|---|---|
  | 06/07/08 pass-through windows | 2 frosted windows behind the bar (z -3.4..-2.45 and -4.5..-3.55) | Photos show ONE window (the other black-framed item left of the post is the kitchen doorway with the door seen through it; beyond the window the bar wall is plain block with an electrical box). FIX: removed the second window (`south.passWindows.zs` -> 1). |
  | 06/07/05 frosted glass | tan/yellow (warm light on #9db3ae) | Photos: white-grey frosted. FIX: `frostedGlass` #d6e4ff. |
  | 03 corridor | sconces and electrical board on the +z (left walking in) wall | Photo: both on the right (-z) wall. FIX: moved to the -z wall (c.z0, facing +z). |
  | 09/10 extractor fan | at v 3.5, offset from the sliding window (v 4.7) | Photo: fan directly above the window; window sill is just above the counter. FIX: fan.v = window.v = 4.7, window sill 1.5 -> 1.25, height 0.45. |
  | 10 long table | black steel legs | Photo: dark wood legs and stretchers. FIX: wood, legs 0.10 m. |
  | 01/02 annex long (west) wall | full stone cladding | Photos: stucco (olive-khaki) with a stone plinth only; only the front face is all stone. FIX: west wall -> `greyStucco` + stone plinth along it. |
  | 01/02 chimney | 0.9 x 0.8 x 1.1 stack | Photo: stack ~45% of the wall height wide, ~1.3 m tall. FIX: 1.5 x 1.1 x 1.3 (cap overhangs still). |
  | 06/07 block colour, floor | brownish-tan block; saturated orange-tan floor | Photo: grey-green block, pale grey-beige floor. FIX (tints only): block tint (0.62,1,2.5), cement tint (0.85,0.97,1.3). |
  | 10 marble, ceiling | blue-lilac veins; ceiling grey-lilac with dark seams | Photo: neutral grey veins, white ceiling. FIX: marble/panel tints (0.97,1,1.08/1.1), vein colour neutral, panel seams alpha .55 -> .32. |
  | 06/07 9-pane window | 3 x 3 panes | Matches (the "6 pane" label in S2 was wrong; comments/types now say 3 x 3). No change. |
  | 06/07 order along the gable, AC, entrepiso/rail/soffit, bar front, door swing (hinge on +z jamb, 04/09), kitchen fixture layout | as modelled | Matches within stylised limits. No change. |
  | 08 bar | no sink/marble backsplash/cooler box at the -z end | Small fixture detail, not requested; no-fix. |
  | 05 | glazed door seen from the gallery side | Photo is ambiguous (reflections, unclear viewpoint); no-fix. |
  | 03 corridor end | closed door | Photo shows it ajar with a table behind; S3 decided "closed door" (restrooms unmodelled); no-fix. |
  | 01/02 annex roof | single height | Fascia reads as the roof overhang at the same height; no-fix. |
  | West wall now stucco | reads dark teal when in shade | Stucco hex is tuned for sunlit faces; accepted (photos also show dark olive in shade). |
- L3 (T1 tests/evidence). RED first: 5 failing (pass-window count, fan above window, corridor sconces, annex west stucco, chimney size). Updated on purpose: `south-wall.test.ts` (1 pass window, no "ventana 2"), `kitchen.test.ts` (window ref [1] -> [0]; new tests listed above), `materials.test.ts` (frostedGlass hex d6e4ff).
- L4 (T1 follow-up, coordinator): the annex west wall read near-black teal in shade (`greyStucco` #76a0c4 is tuned for sunlit faces). Photos 01/02 show a light warm grey-beige even at dusk. FIX: new material `annexStucco` (#d2e2ff + a faint neutral emissive #46443c so the shaded face does not go dark) used by the annex west wall, rear wall and chimney stack; `greyStucco` left unchanged (now unused by scene meshes, kept in the material set). Tests updated: `kitchen.test.ts` and `elements.test.ts` look for `annexStucco`; `materials.test.ts` pins its hex. Screenshots: scratchpad `review/after2-aerial-2.png` (west wall, shade) and `review/after2-aerial-1.png` (rear/park side).
- L5 (T2, from worktree writer): envelope phases idle → opening (~0.9 s) → expanding (0.7 s, letter scales to cover the viewport) → fading (0.45 s); reduced motion = 0.25 s fade; overlay unmounts via usePresence/safeToRemove. Verified: vitest 545, tsc, lint, build, playwright 30 passed. Leftover: unused envelope exports in src/lib/motion.ts.

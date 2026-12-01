# Tour: south wall fit-out, grey block interior and walkable kitchen

Objective: model Barbato's south (−x) gable interior and the kitchen annex from the user's new photos, make the kitchen walkable, and fix the interior wall colour.
Branch: feat/tour-south-wall-and-kitchen · Delivery: single-pr (local ff-merge + push on user request) · Runner: vitest (`npx vitest run`), Playwright e2e, `npx tsc --noEmit`, `npm run lint`, `npm run build`.

Reference photos: `docs/superpowers/specs/assets/barbatos-interior/01..10-*.jpeg` (taken 2026-12-01). Earlier: `docs/superpowers/specs/assets/barbatos-photos/`.
Model facts: x along the hall (hall 18 × 10, walls 3.5 high, 0.3 thick, origin at hall centre), +z = front/east, −z = back/west (galería). −x is the south gable (inner face x = −8.7); the annex (kitchen) is a solid stone box at x −15…−9, z −10.35…5.06, 3.85 high (`layout.ts:322-335`). Facing −x from inside, the viewer's right is −z (galería side) and left is +z (front).

## Specs

- S1 (user, verbatim): "soluciona lo del color interior" — context: the photos show grey concrete-block interior walls, while the model paints the interior terracotta `plaster` (original spec `2026-10-20-venue-3d-tour-design.md:57` already said "paredes de bloque gris").
  - Acceptance: every interior face of the hall walls (both gables, front and back walls) renders as grey concrete block (procedural texture, block courses visible up close, consistent with `textures.ts` style). Exterior finishes stay as they are.
- S2 (user, verbatim, from L1): "Ya tengo más fotos para mejorar el interior del salón." — the south (−x) gable interior, modelled from photos 04–08 with measurements estimated from known references (wall 3.5 m, hall 10 m wide, doors ≈2.0–2.1 m):
  - indoor split AC high on the gable; black steel frame ("entrepiso") at ≈2.7 m with a railing on top and wooden soffit below, spanning from the fluted column to the −z wall, ≈3 m deep;
  - bar under it with black fluted front and black top, 5 black cone pendant lamps over it;
  - behind the bar on the gable: wooden kitchen door with a small window (leads into the annex kitchen), two black-framed frosted pass-through windows into the kitchen, and the opening to the corridor to the restrooms ("SANITARIOS");
  - freestanding black fluted panel/column; on the +z side of the gable: black fluted wall section, 6-pane black-framed window and glazed door (as seen in photos 06/07).
  - Assumption: exact positions/sizes are estimates from the photos; the user will correct by eye later.
- S3 (user, verbatim): "Si que se pueda recorrer" — answering "¿Querés que la cocina se pueda recorrer por dentro en el modo caminar, entrando por la puerta de madera detrás de la barra…?"
  - Acceptance: in walk mode the visitor can go behind the bar, through the kitchen door into the annex, and walk around a kitchen modelled from photos 09–10 (marble-look white walls, white panel ceiling with LED panel lights, stainless under-counter fridges and counters, grill/parrilla alcove, long wooden table, sinks/shelving, small windows, extractor). Colliders follow the new openings and kitchen furniture; the rest of the annex remains blocked.
  - The restroom corridor (photo 03: grey-green walls, white ceiling, wall sconces, door at the end) is modelled up to a closed door; restrooms themselves are not modelled (no photos).
  - Annex exterior from photos 01–02 (chimney with metal cap, louvres, long horizontal window) where it fits the existing annex shell.
  - Existing walk tests asserting the annex is unreachable at (−12,−2)/(−12,4) are updated on purpose to the new layout.
- S4 (user, verbatim): "arreglá también lo del zócalo" — the front stone plinth pokes ~0.06 m through the inner face of the hall's front wall (side finding L4).
  - Acceptance: no plinth geometry sits inside the interior wall faces (front, back and +x gable runs); the outward overhang stays; nothing shows inside, including at the front door opening. Annex plinth is outside the hall and needed no change.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1, S2, S4 | delegated (personal rule: plans run with subagents) | done (implemented + verified, uncommitted) | |
| T2 | S3 | delegated (depends on T1's gable openings; runs after T1) | pending | |

## Log

- L1 (2026-12-01, user, verbatim): "1. El muñeco que hay de referencia es horrible, parece cualquier cosa menos una persona. 2. Ya tengo más fotos para mejorar el interior del salón. 3. Hay que poner también una opción para ver el salón "vacío", o sea sin sillas ni mesas ni alfombra" (items 1 and 3 shipped in odd/tasks/tour-empty-hall-and-mannequin.md).
- L2 (2026-12-01, user, verbatim): "ya tengo las fotos en una carpeta en el escritorio, todo lo que esta dentro de Fotos cocina y pared sur salon" — 10 photos copied to docs/superpowers/specs/assets/barbatos-interior/.
- L3 (2026-12-01, user, verbatim): "Si que se pueda recorrer y soluciona lo del color interior".
- L4 (2026-12-01, mapping): −x gable is blank `plaster` (gables.ts:11-26), one solid walk collider (walk.ts:35); annex one solid collider (walk.ts:46); no indoor AC, bar, pendants, mezzanine, interior doors or kitchen exist. Side finding (not in scope): front plinth pokes 0.06 m through the inner wall face (plinth.ts:17).
- L5 (2026-12-01, user via coordinator, verbatim): "arreglá también lo del zócalo" -> S4, added to T1.
- L6 (T1 evidence): RED then GREEN. New tests `elements/south-wall.test.ts` (S1 block faces, S2 openings/bar/entrepiso/AC/pendants, S4 plinth) and `walk.test.ts` (bar/column/posts block; area behind the bar reachable from spawn furnished and empty). Updated on purpose: `elements.test.ts` ELEMENTS order list (+ "south-wall", "entrepiso", "bar" after "gables"); `textures.test.ts` (+ "block", "fluted": 17 textures / 12 repeatable). Verification: vitest 517 passed, tsc clean, lint clean, build ok, playwright 28 passed. Screenshots in the session scratchpad t1/ (f-walk-south-*.png, d-aerial-sin-techo.png).
- L7 (T1 -> T2 contract: south gable openings). Frame: hall inner face of the -x gable is x = -8.7 (wall body x -9.0..-8.7; annex solid box starts at x = -9.0, so every opening currently leads into solid annex stone, backed by a dark plane at x = -8.98). All openings are real holes in the gable (both the plaster skin and the block lining), z0 < z1, y from the floor (cement floor top y = 0.04) unless a sill is given:
  - corridor to SANITARIOS: z -0.5..0.6, y 0..2.2 (backed dark `hearth` plane at x -8.98; T2 removes it and models the corridor up to a closed door).
  - kitchen door (wooden slab 0.05 thick centred at x = -8.85, metal jambs/lintel, frosted 0.28 m window at y 1.45): z -1.8..-0.85, y 0..2.05. T2: replace the closed slab (south-wall.ts) with an open/absent door.
  - pass-through windows (black frame, frosted opaque glass, 3 rows): #1 z -3.4..-2.45, #2 z -4.5..-3.55, both y 1.05..2.4 (sill 1.05, height 1.35).
  - 6-pane window (glass, dark `woodDark` backing at x -8.98): z 1.5..2.8, y 1.0..2.5.
  - glazed door (frosted, closed): z 3.75..4.65, y 0..2.1.
  - fluted black wall section on the interior face: z 2.95..3.7, y 0..2.4.
  All of these are exposed in `layout.south` (layout.ts `SouthLayout`) built from `dimensions.south`. Annex collider unchanged and still solid (walk.ts); T2 must open it at the corridor/kitchen door and the colliders of `so.bar` (x -7.6..-7.0 incl. 0.05 lid overhang, z -4.7..-0.7), `so.column` (x -6.1..-5.7, z 0.5..1.3) and entrepiso posts (x -5.75, z -0.7 and -4.6) are in walk.ts. The strip behind the bar (x -8.7..-7.6, z -4.7..-0.7) is reachable via the bar's +z end (z > -0.7), 0.6 m wide band for the 0.25 m radius; the kitchen door is at the +z end of that strip (z -1.8..-0.85).
  Other S2 geometry: AC (acWhite) x -8.7..-8.48, z -0.475..0.575, y 4.15..4.45; entrepiso x -8.7..-5.7, z -4.7..1.3, beam/deck top y 2.7, soffit wood y 2.6..2.63, rail top y 3.7; bar body x -7.6..-7.05 height 1.05 + lid to y 1.1; 5 pendants at x -7.325, z -1.1,-1.9,-2.7,-3.5,-4.3, shade y 2.05, bulb y ~1.95 (emissive, no point light added).
- L8 (design notes / open): block interior = two extrusions per wall (plaster outer + 0.12 m block inner; the -x gable uses 0.26 m block so jambs of the openings show block, not terracotta). Plinth fix: stone runs now span from 1 cm inside the wall's inner face to the unchanged outer overhang (0.06); layout `plinth.thickness` (0.42) is no longer used by the mesh, only by the walk colliders (left as is). Open: the first row of tables (x = -6.5) overlaps the bar/entrepiso footprint in the furnished state (chairs/table intersect the bar); not changed (tables.rowsFromLeftWall is pinned by tests and out of scope) - needs a user decision (drop/shift row 1, or skip tables near the bar).

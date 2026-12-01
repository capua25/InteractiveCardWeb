# Tour: empty-hall view and realistic mannequin

Objective: let visitors see Barbato's hall without furniture, and replace the scale mannequin with a figure that reads as a person.
Branch: feat/tour-empty-hall-and-mannequin · Delivery: single-pr (local merge on user request) · Runner: vitest (`npx vitest run`), Playwright e2e, `npx tsc --noEmit`, `npm run lint`, `npm run build`.

## Specs

- S1 (user, verbatim): "Hay que poner también una opción para ver el salón "vacío", o sea sin sillas ni mesas ni alfombra"
  - Assumption (parent default): a toolbar toggle button in the tour overlay, available in aerial and walk views; furnished by default; Spanish UI copy ("Vacío" / "Amoblado" style labels, `aria-pressed`). Tables, chairs and rug disappear; everything else (incl. the mannequin) stays.
  - In walk mode the removed furniture must stop colliding, and collisions come back when furniture is shown again.
- S2 (user, verbatim): "El muñeco que hay de referencia es horrible, parece cualquier cosa menos una persona."
  - Assumption (parent default): replace the stacked-cylinder mannequin with a stylized but anatomically proportioned 1.75 m human (head, neck, shoulders, torso, hips, arms with hands, legs with feet), simple clothing colors, same position and footprint, modest triangle budget.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1 | delegated (Writer trigger a: parallel with T2, disjoint surfaces) | done | e719cc0 |
| T2 | S2 | delegated (Writer trigger a: parallel with T1, disjoint surfaces) | done (elements.test.ts updated by parent; 497 tests, tsc, lint green) | see git log |

## Log

- L1 (2026-12-01, user request verbatim): "1. El muñeco que hay de referencia es horrible, parece cualquier cosa menos una persona. 2. Ya tengo más fotos para mejorar el interior del salón. 3. Hay que poner también una opción para ver el salón "vacío", o sea sin sillas ni mesas ni alfombra" — then: "dale con 1 y 2 mientras preparo las fotos" (steps 1 and 2 of the order the assistant proposed: empty hall, then mannequin; interior photos come later).
- L2 (2026-12-01, T1 evidence): RED observed (10 failing across walk/walker/viewer/overlay/empty-hall tests), then GREEN. Design: `userData.furniture` tags (tables group, carpet mesh with `noMerge`); viewer collects them, `setFurnitureVisible` toggles `visible` + `walker.setFurnitureBlocking`; `WalkConfig.furnitureColliders` split from `colliders`. Toolbar button "Vaciar"/"Amoblar" (short labels to keep 7 buttons in one row at 640x360). tsc/lint/build/vitest (except mannequin test of T2) and playwright (empty-hall, walk, walk-desktop, tour-landscape) green. Also touched outside surface: TourLauncher.test.tsx (mock typing), e2e/tour-landscape.spec.ts (button count 6 to 7).
- L2 (T2/S2, writer): replaced the 4-cylinder mannequin with a 1.75 m capsule/ellipsoid figure (head, hair, neck, shoulders, chest, waist, hips, arms with hands, legs with shoes) in 5 flat materials (mannequin=shirt + new mannequinSkin/Hair/Pants/Shoes); ~1.5k tris; RED then GREEN in mannequin.test.ts (7 tests); screenshots checked in aerial-inside and walk views.

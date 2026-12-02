# Tour: real geometric detail and volumetric trees

Objective: answer the user's rejection of the last detail pass: add detail as modelled geometry (not textures) and rebuild tree crowns so they read as volume, not flat shapes.
Branches: feat/tour-model-geometry-and-volumetric-trees (main checkout) and feat/tour-volumetric-trees (worktree ../InteractiveCardWeb-worktrees/tour-volumetric-trees). Delivery: merge both, ff to main + push on user request. Runner: vitest, Playwright, tsc, lint, build.

## Specs

- S1 (user, verbatim): "pusiste mas detalles en las texturas pero no en el modelo"
  - Detail must be geometry: real chairs (legs, seat, backrest), tables (legs, aprons/stretchers), doors (panels, frames, hinges, handles), gutters and downpipes, pergola beams and joints, lamps and sconces with real shapes, perimeter wall caps and pillars, bevelled building edges, plus anything else the photos show that is currently a box. Visible on high AND medium (most devices are medium); low stays light.
- S2 (user, verbatim): "los arboles cambiaron pero sigue sinedo lo mismo copa de figuras planas en distintas direcciones"
  - Approach agreed (user: "si asi mismo"): crowns built from irregular volumetric foliage masses that follow the branches, with darker interior shading, plus many small real-size leaves (5–8 cm) on the surface to break the silhouette; poplars columnar and narrow. Prototype ONE poplar and ONE willow first; the user approves screenshots before all species are converted.
- S3 (user, verbatim): "el balcón ese que hay adentro del salón llega hasta la barra nomás de ancho"
  - The entrepiso spans only the bar's width (z extent of the bar), not out to the fluted column.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1, S3 | delegated (parallel with T2) | pending | |
| T2 | S2 (prototype: poplar + willow) | delegated (worktree, parallel with T1) | prototype done, awaiting user approval of screenshots (not committed) | |
| T3 | S2 (all species, after user approval of T2) | blocked on user approval | pending | |

## Log

- L1 (2026-12-02, user, verbatim): "pusiste mas detalles en las texturas pero no en el modelo, y los arboles cambiaron pero sigue sinedo lo mismo copa de figuras planas en distintas direcciones"
- L2 (parent verification): confirmed from screenshots: leaves are ~30 cm flat triangles crossing in all directions; chairs/tables/doors/pergola are boxes; T3 of the previous feature added mostly bump maps plus frames/roof ribs on medium/high.
- L3 (2026-12-02, user, verbatim): "si asi mismo, y el balcón ese que hay adentro del salón llega hasta la barra nomás de ancho"
- L4 (T2 writer, S2 prototype covered: poplar + willow only; young, photinia, flax, lavender untouched).
  - Technique. `engine/procedural-trees/volume.ts`: `addClump` = closed icosphere (sub 0/1/2 = 20/80/320 triangles, shared vertices, manifold) displaced by two octaves of 3D value noise (lump 0.45-0.55 = cauliflower), normals = 0.4 faceted + 0.6 crown-ellipsoid direction + up, baked `crownShade` (dark deep inside the crown envelope and on the underside, lighter on top) and colour mottling. `leaves.ts`: `LeafBuffer` + `createLeafGeometry` (bent 2-triangle leaf, unit length) drawn as one InstancedMesh. `foliage-material.ts`: dedicated materials (clumps FrontSide, leaves DoubleSide; vertex colours; no specular; wrap/translucency on the sun; clumps add world-position leaf-sized mottling and, on high/medium, a noise-gradient relief of the normal; leaves lean their normals to the sky). `TreeKit` gained `clumps`, `leaves`, and `mark/confine` cover them (leaves clamped with an inset ellipse and kept >= 0.15 m above grass).
  - Species: `trees/crown.ts` `clump()` places leaf instances on the displaced surface (tile-like along the downhill tangent, 30 % standing off the surface, skip dark interior). Poplar (`poplar.ts`): column of levels along the sinuous leader, an interior core clump plus ring clumps at the ends of short limbs, envelope width <= 0.15 of height each side (crown <= 0.35 of height, leaves included), leaves 5-8 cm. Willow (`willow.ts`): forked trunk, arching limbs, dome clumps, 3-bead strings of lumpy masses hanging on stiff strands, 110/60/20 thin whips with narrow 8-12 cm leaves hanging down. Tier table `TREE_DETAIL[tier].crown` (`common.ts`).
  - Draw calls: vegetation went from 2 to 4 meshes (bark, legacy foliage for the other species, clumps, leaves InstancedMesh; low has no leaves = 3). Leaves are `noShadow`.
  - Vegetation geometry triangles (one geometry, no shadow pass): high 156.7k (bark 28.9k, legacy 5.2k, clumps 52.6k, leaves 70k) vs 58k before; medium 71.7k vs 24k; low 15.8k vs 11k. Real viewer frame (mobile-chrome SwiftShader, Afuera/Adentro/walk): high 115 calls 313 108 / 142 472 / 303 412 tri; medium 115 calls 163 784 / 82 610 / 158 440; low 68 calls 36 931 / 14 077 / 33 731. Budgets (`engine/budgets.ts`): high 215k -> 360k triangles, medium 116k -> 190k, low 37k -> 40k; `VEGETATION_TRIANGLES` 62k/32k/12k -> 165k/78k/17.5k. Draw-call budgets unchanged.
  - Tests: RED first (volume.test.ts missing module; trees.test.ts 38 failed), then GREEN. New: `volume.test.ts`, `foliage-material.test.ts`, "volumetric crowns" block in `trees/trees.test.ts`. Changed on purpose: `trees.test.ts` (bbox includes clumps and leaf anchors; determinism includes clumps/leaves; "leaf within reach" now legacy species only; poplar silhouette from clumps; willow strand count from `crown.strands`), `vegetation.test.ts` (4 meshes, instanced `verts`, poplar column/curtain from crown vertices with width <= 0.35, willow from crown vertices, one InstancedMesh, determinism over 4 children, triangle sum over all meshes).
  - Verification: vitest 791 passed, tsc clean, lint clean, build ok, playwright 36 passed (scratch config, port 3263).

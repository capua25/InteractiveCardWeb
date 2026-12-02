# Tour: higher-detail model, procedural 3D trees and quality tiers

Objective: raise the visual detail of Barbato's 3D tour (real 3D trees, more building detail) while keeping phones and low-end PCs smooth through automatic quality tiers.
Branch: feat/tour-detail-and-3d-trees (based on fix/tour-hall-width-and-annex-front, unmerged) · Delivery: ff-merge + push on user request · Runner: vitest, Playwright, tsc, lint, build.

## Specs

- S1 (user, verbatim): "el modelo tiene que ser más detallado, los arboles que sean en 3d, no texturas planas apiladas" + "si generalos por codigo"
  - Trees and shrubs are procedural 3D geometry generated in code (no downloaded models): real trunk and branch volumes (tapered, branching), foliage as 3D leaf clusters/volumes, per species already in the scene (poplars, willows, young trees, photinia, phormium, lavender, etc. — whatever vegetation.ts has). Replaces the crossed alpha cards.
- S2 (user, verbatim): "dale mas detalle al modelo en general"
  - Building and site get more geometric and material detail: e.g. window/door frames and sills with depth, bevelled edges, roof sheet ribs and ridge caps, gutters, trims, plinth stones relief, finer textures (normal/roughness where cheap), better lighting/shadows on high tier. Must stay faithful to the photos; don't invent features.
  - Includes the photo-based fix from L2: the fluted column sits ≈0.3–0.65 m from the 3×3 window (model has 2.05 m).
- S3 (user, verbatim): "despues hay que hacer más simplificados para teléfonos y PCs de pocos recursos"
  - Automatic quality tiers (at least high / medium / low) chosen from device signals (pointer, screen, DPR, hardwareConcurrency, deviceMemory, WebGL renderer e.g. software/integrated GPU) with a runtime safety net (sustained low FPS steps down one tier). A URL override (e.g. `?quality=low`) for testing. Each tier has explicit budgets (draw calls, triangles, texture memory, shadow map, pixel ratio) enforced by tests/e2e. Low tier must stay smooth on phones.

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S3 (foundation) | delegated | done (uncommitted; verified) | |
| T2 | S1 | delegated (after T1; parallel with T3 in a worktree) | pending | |
| T3 | S2 | delegated (after T1; parallel with T2) | pending | |
| T4 | S3 (budgets + tuning per tier on the finished model) | delegated (after T2+T3) | pending | |

## Log

- L1 (2026-12-01, user, verbatim): "otra cosa, el modelo tiene que ser más detallado, los arboles que sean en 3d, no texturas planas apiladas, y dale mas detalle al modelo en general, despues hay que hacer más simplificados para teléfonos y PCs de pocos recursos"
- L2 (2026-12-01): assistant offered procedural vs downloaded CC0 tree models; user, verbatim: "si generalos por codigo". Column-gap note from the south-door task (photos show column ≈0.3–0.65 m from the 3×3 window) folded into S2.
- L3: existing `src/tour/engine/quality.ts` picks 2 tiers (`detail: "low" | "high"`) from coarse pointer/width only; foliage textures already cache per detail tier.
- L4 (T1, quality-tier API contract; S3 foundation). **Read this before building T2/T3.**
  - Types (`src/tour/types.ts`): `QualityTier = "high" | "medium" | "low"` (replaces `GeometryDetail`); `Quality = { tier, pixelRatio, shadows, shadowMapSize, antialias, maxAnisotropy }`; `EngineContext` now has a REQUIRED `tier: QualityTier` (the old optional `detail` is gone). `BuildContext<L>` inherits it.
  - Elements branch per tier by reading `ctx.tier` in `build(ctx)`: `build({ layout, materials, tier }) { const C = CARDS[tier]; ... }`. Tables must be keyed by all three tiers (`Record<QualityTier, ...>`). Medium currently equals high everywhere (vegetation `CARDS.medium`, `LAVENDER.cards.medium`, `FOLIAGE_TEXTURE_SIZE.medium = 512`); T2/T3 differentiate. Tests: `createTestEngineContext(tier = "low")` returns `{ materials, textures, primitives, tier }`.
  - Textures are cached per `${tier}|${maxAnisotropy}` (`acquireTextures(aniso, tier)`); the viewer passes `quality.tier`.
  - `src/tour/engine/quality.ts`: `TIER_SETTINGS` (per tier: pixelRatioCap 2/1.5/1, shadowMapSize 2048/1024/512, shadows true/true/true, antialias true/true/false, maxAnisotropy 4/4/2), `qualityForTier(tier, dpr)`, `stepDownQuality(q)`, `classifyRenderer`, pure `decideTier(DeviceSignals)`, `parseQualityParam(search)`, adapter `detectQualitySelection(): { quality, pinned }`. `detectQuality()` was removed.
  - Detection table (`decideTier`, in order): software GPU (SwiftShader/llvmpipe/Basic Render/WARP) -> low; cap by device: phone (coarse pointer or width < 768), integrated/mobile GPU -> medium, discrete or unknown GPU on desktop -> high (`Apple GPU` masked string: medium on phone, high on desktop); cores <= 2 or deviceMemory <= 2 -> low; cap medium with cores <= 4 -> low; cap high with unknown renderer and (cores <= 4 or memory <= 4) -> medium. Missing APIs (null) never penalize.
  - URL override: `?quality=high|medium|low` (case-insensitive; invalid is ignored). It PINS the tier: the FPS safety net is disabled when pinned (deterministic e2e).
  - Runtime safety net: `engine/frame-monitor.ts` (pure; frame intervals within bursts, gaps > 500 ms ignored since rendering is on demand, first 5 frames ignored, decides after >= 3000 ms of accumulated intervals and >= 5 samples, median > 40 ms -> "step-down" once) fed by `createViewer(..., { onFrame(now) })`. `engine/adaptive.ts` `createAdaptiveViewer(create, initialQuality, { adaptive, onFatal, onTierChange?, schedule?, monitor? })` wraps the viewer: on step-down it defers (setTimeout 0), takes `snapshot()` (orbit pose, view, userMoved, roof, furniture, curtains, walk pose), disposes the whole viewer (renderer, textures, geometries, env), mounts a new one one tier lower and `restore(snapshot)`. Never steps up; each step needs a fresh full window; no-op at low; frames from replaced viewers are ignored; a failed rebuild calls `onFatal` (= `onContextLost`, the overlay shows its error state). A rebuild is a full remount because antialias and per-tier geometry cannot change on a live context. `scenes/barbatos/index.ts` `mount()` wires it. `createViewer` now returns `ViewerHandle = TourController & { snapshot(), restore() }`; the walker got `pose()`/`setPose()`.
  - Canvas `data-*` for e2e: `data-draw-calls`, `data-triangles`, `data-quality`, `data-texture-mb` (estimate from `engine/texture-memory.ts`: w*h*4, +1/3 with mips). Budgets: `src/tour/engine/budgets.ts` `TIER_BUDGETS: Record<QualityTier, { drawCalls, triangles, textureMB }>` (imports only a type, so e2e specs import it). `e2e/quality.spec.ts` opens `?quality=high|medium|low` and asserts each against its budget; `tour.spec.ts`/`walk.spec.ts` draw-call checks now use the budget of the tier reported by the canvas.
  - Shadows: `quality.shadows` false -> viewer sets `shadowMap.enabled = false`, marks no castShadow/receiveShadow, and `createLights` sets `sun.castShadow = quality.shadows` (all tiers currently true; T4 can turn it off for low if needed).
- L5 (T1, measured with Playwright mobile-chrome / SwiftShader, vista Afuera): high = 113 draw calls, 44 404 triangles, 10.3 MB textures; medium = identical to high (113 / 44 404 / 10.3); low = 113 draw calls, 40 052 triangles, 5.3 MB textures. Budgets chosen (headroom over today, T4 tightens): high/medium { drawCalls 150, triangles 90 000, textureMB 24 }, low { drawCalls 130, triangles 70 000, textureMB 10 }. Without `?quality=` headless SwiftShader resolves to low.

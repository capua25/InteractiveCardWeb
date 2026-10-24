# Modo caminar en el recorrido 3D de Barbato's — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sumar al visor un modo caminar en primera persona (botón "Caminar" ↔ "Vista aérea"), con ojos a 1,65 m, joystick + arrastre en celular, WASD + pointer lock en PC, colisiones 2D derivadas de `layout.ts`, aviso bloqueante en teléfono vertical y un maniquí de 1,75 m como referencia de escala.

**Architecture:** La escena aporta datos (`TourScene.walk`: spawn, altura de ojos, colliders, caja `walkable`) calculados por un módulo puro `scenes/barbatos/walk.ts` desde `BARBATOS_LAYOUT`. El motor camina: `engine/walk-physics.ts` (puro, sin three) resuelve el paso circular con deslizamiento; `engine/walker.ts` maneja cámara en primera persona, mirada por arrastre/pointer lock y un rAF **transitorio** vía `FrameScheduler` (como `curtains.ts`); `viewer.ts` guarda/restaura la pose aérea y expone `canWalk`, `setWalking`, `setWalkInput`. React (overlay) solo pinta el botón, el velo del fundido, el joystick, el teclado, el aviso de girar y la ayuda, y le pasa a three un vector de movimiento.

**Tech Stack:** Next.js 16.4.2 (App Router, Turbopack), React 19.3.0, TypeScript 5, Tailwind 4, three 0.186.1, Vitest 5 + Testing Library + jsdom 30, Playwright 1.64.1.

**Spec:** `docs/superpowers/specs/2026-10-24-venue-walk-mode-design.md` (aprobado). Diseño base: `docs/superpowers/specs/2026-10-20-venue-3d-tour-design.md`. Las §§ citadas abajo son del spec de caminar.

## Global Constraints

- Worktree: `/home/capua25/workspace/InteractiveCardWeb-worktrees/venue-walk-mode`, rama `feat/venue-walk-mode`. Trabajar SOLO ahí. **No tiene `node_modules`: antes de la Task 1, `npm ci` en el worktree.**
- CodeGraph primero: el worktree tiene **su propio** índice `.codegraph/` (ignorado por git; nunca `git add` de `.codegraph/`, usar `git add <rutas>` explícitas; nunca reusar el índice de otro checkout). Usá CodeGraph MCP (`codegraph_explore`, `projectPath` = el worktree) o el CLI de solo lectura (`codegraph explore/query/callers/impact`) desde el worktree; grep/Read solo como fallback o para markdown/config.
- AGENTS.md: esta versión de Next difiere de lo que conocés. Toda task que toque APIs de Next lee antes la guía en `node_modules/next/dist/docs/`. `next dev` reescribe un bloque de AGENTS.md: si aparece en el diff, commitearlo con el trabajo.
- three fijo en `0.186.1`. **Sin dependencias nuevas**: el joystick es propio con Pointer Events (§15 lo prefiere por peso).
- Lint: three solo se importa dentro de `src/tour/`; React solo usa `@/tour/types` y `@/tour/registry`.
- Render on demand: **sin loop rAF permanente** (el test `no deja un loop de requestAnimationFrame` de `viewer.test.ts` sigue pasando sin cambios). Caminar usa un rAF transitorio por el `FrameScheduler` inyectable (`deps.frames`), vivo solo con entrada activa; en reposo (caminando o no) cero frames. En vista aérea: ningún listener de teclado/puntero nuevo.
- Ejes: metros, origen en el centro del salón; +z frente (pedregullo), −z fondo (galería, parque), −x anexo, +x hogar. La cámara de three mira a −z con `yaw = 0`.
- Valores fijos: ojos `1.65`; velocidad `1.4` m/s; radio de la persona `0.25`; `dt ≤ 0.05` s; subpaso ≤ `0.05` m; pitch `±65°`; FOV 50 sin cambios; maniquí `1.75`; fundido `FADE_MS = 200` por tramo; ayuda `HELP_MS = 4000`.
- Copy (rioplatense): botón `Caminar` / `Vista aérea`; aviso `Girá el teléfono para caminar`; ayuda abajo: táctil `Mover: joystick · Mirar: arrastrá`, mouse `Mover: WASD · Mirar: clic y mouse`; ayuda de primera vez: táctil `Mové el círculo para caminar y arrastrá para mirar`, mouse `Caminá con W A S D. Hacé clic y mové el mouse para mirar`.
- Orden de la barra: Afuera, Adentro, Sin techo/Con techo, Bajar/Subir cortinas, **Caminar/Vista aérea**, Cerrar.
- "Teléfono" = `(pointer: coarse)` y `min(screen.width, screen.height) < 768`; vertical = `(orientation: portrait)`. Joystick + arrastre táctil con `(pointer: coarse)`; teclado siempre; pointer lock/arrastre con mouse siempre.
- Tests: unit `npx vitest run <ruta>`; tipos `npx tsc --noEmit`; lint `npm run lint`; e2e `npm run test:e2e` (build + start en :3100; `expect` 30 s). jsdom pone `event.timeStamp` con el reloj real: en tests de puntero/tiempo fijar `timeStamp` explícito (`Object.defineProperty(ev, "timeStamp", { value })`) y avanzar el tiempo del motor con el `frames.now()` falso, nunca con el reloj.
- Build: `npm run build` obligatorio al final de toda task que toque un archivo `'use client'`, algo bajo `src/app/` o una frontera RSC (Tasks 8 y 9; la 10 lo corre por el `webServer`). En el resto, no.
- Commits convencionales, **sin** `Co-Authored-By` ni atribución a IA. Al menos un commit por task. **No merge, no push.**

## Review Focus

1. Mantener W apretada y cambiar de pestaña / perder el foco de la ventana → la caminata se frena (no queda una tecla "pegada" ni un rAF vivo). Test en Task 9 (`perder el foco de la ventana frena la caminata`).
2. El sistema cancela el toque del joystick (gesto de sistema, llamada) o el dedo sale de la zona → el joystick se recentra y el movimiento va a cero. Test en Task 7 (`pointercancel y lostpointercapture recentran y mandan cero`).
3. Girar a vertical con el joystick apretado (el joystick se desmonta y nunca llega su `pointerup`) → la caminata se frena. Test en Task 9 (`si aparece el aviso con el joystick apretado, la caminata se frena`).
4. Doble toque en "Caminar" durante el fundido, o cerrar el visor a mitad del fundido → una sola transición, estado coherente, nada llamado sobre un controlador ya liberado. Tests en Task 8 (`un segundo toque durante el fundido se ignora`, `cerrar durante el fundido no llama a setWalking`).
5. Bajar las cortinas con la persona parada sobre la línea de las cortinas → la empuja al lado libre más cercano, no queda trabada. Test en Task 6 (`bajar cortinas con la persona sobre la línea la empuja afuera`).

---

### Task 1: contrato de caminar y física 2D pura

**Files:**
- Modify: `src/tour/types.ts`
- Create: `src/tour/engine/walk-physics.ts`
- Test: `src/tour/engine/walk-physics.test.ts`

**Interfaces:**
- Produces (en `types.ts`, solo tipos):
  ```ts
  export type Bounds2D = { x0: number; z0: number; x1: number; z1: number };
  export type Collider2D = ({ kind: "box" } & Bounds2D) | { kind: "circle"; x: number; z: number; r: number };
  export type WalkConfig = {
    spawn: { x: number; z: number; yaw: number }; // yaw 0 = mirando a −z
    eyeHeight: number; radius: number; speed: number;
    colliders: Collider2D[];
    curtainColliders: Collider2D[]; // activos solo con las cortinas bajas
    walkable: Bounds2D;              // red de seguridad final (centro de la persona)
  };
  ```
  `TourScene` suma `walk?: WalkConfig`. (`TourController` NO cambia en esta task: lo hace la Task 6.)
- Produces (`walk-physics.ts`, sin three):
  ```ts
  export const MAX_SUBSTEP = 0.05;
  export type P2 = { x: number; z: number };
  export type WalkWorld = { colliders: readonly Collider2D[]; walkable: Bounds2D; radius: number };
  export function isFree(p: P2, world: WalkWorld): boolean;
  export function resolve(p: P2, world: WalkWorld): P2;          // saca de colliders y recorta a walkable
  export function stepWalk(p: P2, delta: P2, world: WalkWorld): P2;
  ```
  Algoritmo (no lo fija la firma): `stepWalk` parte `delta` en `n = ceil(|delta| / MAX_SUBSTEP)` subpasos; en cada uno suma el subpaso y llama `resolve`. `resolve`: hasta 4 iteraciones; por collider, punto más cercano al centro; si la distancia `< radius`, empuja por la normal `(centro − cercano)/dist` lo que falte; si el centro está dentro de una caja (dist 0), empuja por el eje de menor penetración hasta `cara + radius`; círculo con centros coincidentes → empujar en +z. Al final recorta a `walkable`. El deslizamiento sale solo (se descarta la componente que entra).
- [ ] **Step 1: tests que fallan** en `walk-physics.test.ts` (mundo: `radius 0.25`, `walkable {−50,−50,50,50}`):
  - `avanza lo pedido sin colliders`: `stepWalk({0,0},{x:0,z:-0.07})` → `{0,-0.07}` (1,4 m/s × 50 ms).
  - `desliza contra una pared en diagonal`: caja `{x0:-5,x1:5,z0:-1.2,z1:-1}`, desde `{0,-0.7}` con delta `{0.05,-0.05}` repetido 20 veces → `z ≈ -0.75` (± 1e-6) y `x ≈ 1.0` (avanzó en x todo lo pedido).
  - `un delta enorme no atraviesa una pared de 0.2`: caja `z0:-1.2,z1:-1` (espesor 0.2), `stepWalk({0,0},{0,-10})` → `z > -1`.
  - `desde adentro de una caja sale por la cara más cercana`: caja `{-1,-1,1,1}`, `resolve({0.9,0})` → `x ≈ 1.25`, `z ≈ 0`; `isFree` del resultado `true`.
  - `desde adentro de un círculo sale radialmente`: círculo `(0,0) r 1`, `resolve({0.5,0})` → `x ≈ 1.25`.
  - `walkable recorta la posición final`: walkable `{-1,-1,1,1}`, `stepWalk({0,0},{5,0})` → `x === 1`.
  - `isFree es falso tocando un collider`: círculo `(0,0) r 1`; `isFree({1.2,0})` false, `isFree({1.26,0})` true.
- [ ] **Step 2:** `npx vitest run src/tour/engine/walk-physics.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar tipos y `walk-physics.ts`.
- [ ] **Step 4:** `npx vitest run src/tour/engine/walk-physics.test.ts && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** commit `feat(tour): walk contract types and 2d collision step`

### Task 2: maniquí de 1,75 m

**Files:**
- Modify: `src/tour/scenes/barbatos/dimensions.ts`, `src/tour/scenes/barbatos/layout.ts`, `src/tour/engine/materials.ts`, `src/tour/scenes/barbatos/elements/index.ts`
- Create: `src/tour/scenes/barbatos/elements/mannequin.ts`
- Test: `src/tour/scenes/barbatos/layout.test.ts`, `src/tour/scenes/barbatos/elements/elements.test.ts`, `src/tour/engine/materials.test.ts`

**Interfaces:**
- Produces:
  - `dimensions.mannequin: { height: 1.75; radius: 0.25; fromDoorAxis: 0; z: 0.7 }` → `layout.mannequin: { x: number; z: number; height: number; radius: number }` con `x = frontDoor.x + fromDoorAxis` (= −3). Queda en el pasillo central, 3,4 m delante del spawn, junto a la mesa rectangular de la fila x = −3,5 (escala conocida), corrido hacia el frente para dejar libre el pasillo (lo verifica la Task 3).
  - `MaterialKey` suma `"mannequin"`: `{ color: "#d9d4cc", roughness: 0.8 }` (liso, opaco → se mergea: +1 draw call y su sombra).
  - `elements/mannequin.ts` exporta `mannequin: SceneElement<BarbatosLayout>` (id `"mannequin"`, en `root`, visible también en aérea): solo `P.cyl` con `"mannequin"` y pocos segmentos (8): 2 piernas r 0.07 h 0.85 a ±0.09 en x; torso r 0.17 h 0.6 desde 0.85; cuello r 0.05 h 0.08; cabeza r 0.1 h 0.22 con tope exacto en `height`. Se registra después de `tables`.
- [ ] **Step 1: tests que fallan**:
  - layout: `el maniquí mide 1.75 y está frente a la puerta` → `layout.mannequin` `{ x: -3, z: 0.7, height: 1.75, radius: 0.25 }`; `alargar fromLeft de la puerta mueve el maniquí con ella` (`computeLayout` con `frontDoor.fromLeft: 8` → `mannequin.x === -1`).
  - elements: `el maniquí mide 1.75, es de un solo material y se puede mergear` → bbox del grupo `min.y ≈ 0`, `max.y ≈ 1.75` (± 1e-6); todos los meshes con `M("mannequin")`; ancho de bbox en xz ≤ `2·radius`; ningún nodo con `userData.noMerge`. Actualizar la lista de ids de `registra los elementos…`.
  - materials: `mannequin es opaco y mate` (`toMatchObject({ transparent: false, opacity: 1 })`, color `d9d4cc`).
- [ ] **Step 2:** `npx vitest run src/tour` → FAIL en los nuevos.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run src/tour && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** commit `feat(tour): 1.75 m scale mannequin in the hall`

### Task 3: colliders, spawn y caja `walkable` de Barbato's

**Files:**
- Create: `src/tour/scenes/barbatos/walk.ts`
- Modify: `src/tour/scenes/barbatos/index.ts` (`walk: computeWalk(BARBATOS_LAYOUT)`)
- Test: `src/tour/scenes/barbatos/walk.test.ts`

**Interfaces:**
- Consumes: `WalkConfig`, `Collider2D`, `isFree`, `stepWalk` (Task 1); `layout.mannequin` (Task 2).
- Produces: `computeWalk(l: BarbatosLayout): WalkConfig` (puro, sin three). Constantes de huella al principio del archivo, cada una con comentario del elemento que copia: `ROUND_TABLE_R = 1.45` (sillas a 1,15 + medio asiento), `RECT_TABLE = { hw: 1.0, hd: 0.98 }`, `PERGOLA_COLUMN = { w: 0.75, d: 0.15 }`, `GALLERY_POST = 0.12`, `ENTRANCE_PILLAR = 0.55`, `GARLAND_POLE_R = 0.08`, `TRUNK_R = 0.2`, `SPAWN_INSET = 0.6`, `CURTAIN_DEPTH = 0.1`. Valores:
  - `spawn = { x: frontDoor.x, z: hz − T − SPAWN_INSET (= 4.1), yaw: 0 }`; `eyeHeight 1.65`, `radius 0.25`, `speed 1.4`.
  - Muros del salón como cajas desde la cara interior hasta la cara exterior del zócalo (frente: `z ∈ [hz − T, hz − T + plinth.thickness]`; fondo espejado en −z; hastial +x igual en x): frente por tramos `l.plinth.front` (hueco de la puerta), fondo por tramos `l.plinth.back` (huecos de los 3 ventanales; pilares sólidos). Los huecos salen **solo** de `l.plinth.back`, que se calcula desde `l.backWindows` (`x ± width/2`): ningún número propio en `walk.ts`. La Task 4 se apoya en eso (vano dibujado = hueco del collider), hastial +x entero. El hastial −x lo cubre la caja del anexo.
  - Cajas: anexo `x −15…−9, z zBack…zFront` (macizo, §5.1), chimenea interior, bloque exterior, losas de los aires, columnas de la pérgola, postes de la galería, pilares de la entrada, muros del lote (x = ±19, z = zBack, tramos `frontSegments` en zFront) y **tramo invisible** en `lot.entrance`.
  - Círculos: mesa redonda (`ROUND_TABLE_R`), anillo del fogón (`ringRadius`), postes de la guirnalda, maniquí (`mannequin.radius`), troncos (`TRUNK_R`) de `poplars`, `willows`, `tallSaplings`, `saplings` y `photinia` (decisión: los troncos colisionan; formios, plantines bajos de `wallRow` y pedregullo no). Mesa rectangular: caja `RECT_TABLE`.
  - `curtainColliders`: cajas de `CURTAIN_DEPTH` sobre `gallery.curtains.z` de −hx a hx, y sobre `curtains.end.x` de `zInner` a `curtains.z` (decisión: las cortinas bajas bloquean).
  - `walkable = { x0: −halfWidth + t/2 + r, x1: halfWidth − t/2 − r, z0: zBack + t/2 + r, z1: zFront − t/2 − r }`.
- Helper de test (en `walk.test.ts`, no se exporta del código): `reachable(world, from, cell = 0.15)` → BFS sobre una grilla de celdas `cell` en `x ∈ [−21, 21]`, `z ∈ [zBack − 2, zFront + 2]`, una celda es transitable si `isFree` (sin `walkable`: se prueban los colliders solos); devuelve `has(p: P2): boolean` (celda que contiene `p`) y la lista de celdas. Con radio 0,25 y celda 0,15 no puede saltar un muro de 0,2.
- [ ] **Step 1: tests que fallan** en `walk.test.ts` (`W = computeWalk(BARBATOS_LAYOUT)`, `world = { colliders: W.colliders, walkable: W.walkable, radius: W.radius }`):
  - `el spawn está libre, adentro del salón, a 1.65, mirando a −z` → `spawn` `{ x: -3, z: ≈4.1, yaw: 0 }`, `eyeHeight 1.65`, `isFree(spawn)`, `|z| < hz − T`.
  - `el hueco de la puerta es transitable y el resto del frente no` → `isFree({-3, 5})` true; `isFree({x, 5})` false para x ∈ {−8, −5, 0, 4, 8}.
  - `los 3 ventanales son transitables y los pilares no` → `isFree({w.x, -5})` true por cada `backWindows`; `isFree({ pilar, -5 })` false para cada centro de pilar (`backSconcesX` interiores).
  - `el anexo no es transitable` → `reachable(spawn).has({-12, -2})` false y `has({-12, 4})` false.
  - `el lote es cerrado, incluida la entrada` → ninguna celda alcanzable con `x > 19`, `x < −19`, `z < zBack` o `z > zFront`; `has({-12, zFront + 1})` false.
  - `se llega al fogón rodeando el salón y cruzando por los ventanales` → `has({-3, 6.5})`, `has({-16.5, -10})` (pasillo del anexo), `has({0, -7.5})` (galería), `has({0, -20})` (parque), `has({-9, -33})` (junto al fogón) todos true.
  - `el maniquí no corta el pasillo central` → `has({6.5, 0})` (frente al hogar) true, y `isFree({-3, 0})` true (se pasa al lado del maniquí).
  - `caminando la puerta se cruza con stepWalk` → desde `spawn`, 60 pasos de `{0, +0.05}` terminan con `z > 5.5`.
  - `al mover la puerta se mueven el hueco y el spawn` → con `computeLayout({ ...BARBATOS_DIMENSIONS, frontDoor: { ...D.frontDoor, fromLeft: 8 } })`: `spawn.x === -1`, `isFree({-1, 5})` true, `isFree({-3, 5})` false.
  - `con cortinas bajas no se sale de la galería por el costado largo` → mundo con `[...colliders, ...curtainColliders]`: desde `{0, -9.5}`, `stepWalk` con `{0, -2}` → `z > curtains.z`.
  - `las huellas de las mesas cubren sus instancias` → construir `tables.build(testContext)`; para cada instancia de cada `InstancedMesh` (`getMatrixAt` + bbox de la geometría), sus 4 esquinas en xz caen dentro de algún collider de mesa (tolerancia 0,01).
  - `walkable es el interior del lote menos el radio` → valores de arriba.
- [ ] **Step 2:** `npx vitest run src/tour/scenes/barbatos/walk.test.ts` → FAIL.
- [ ] **Step 3:** implementar `walk.ts` y sumar `walk` a `barbatosScene`.
- [ ] **Step 4:** `npx vitest run src/tour && npx tsc --noEmit` → PASS (el BFS debe tardar < 3 s; si no, subir `cell` a 0,2 que sigue sin saltar muros).
- [ ] **Step 5:** commit `feat(tour): barbatos walk colliders, spawn and lot bounds`

### Task 4: ventanales del fondo abiertos (puertas al parque)

> Decidido (usuario, 2026-10-24): los 3 ventanales del fondo tienen que **verse abiertos**, para que al cruzarlos caminando no se atraviese vidrio ni cuadrícula. El *cómo* es decisión de Claude (a revisar): cada vano queda **abierto de par en par en todo su ancho**, sin vidrio, sin parantes y sin marco (las mochetas de revoque del vano hacen de jamba), y el antepecho de 0,1 m pasa a umbral a nivel del piso. Se eligió esto y no "hoja corrida al costado" porque calca la muesca de la puerta de `front-wall.ts`, no toca `primitives.ts`, y el ancho transitable queda igual al hueco que la Task 3 ya deja en los colliders (`l.plinth.back` ⇐ `l.backWindows`) sin ningún número nuevo. No suma materiales (saca meshes de `metal`/`glass`): el presupuesto e2e de draw calls (< 150) solo puede mejorar.

**Files:**
- Modify: `src/tour/scenes/barbatos/dimensions.ts` (`backWindows`: `sill: 0`, `height: 2.9` — el dintel queda donde estaba, 0,1 + 2,8; se borra `grid`), `src/tour/scenes/barbatos/layout.ts` (se borra `backWindowGrid` del tipo y del objeto), `src/tour/scenes/barbatos/elements/back-wall.ts`
- Test: `src/tour/scenes/barbatos/elements/elements.test.ts`, `src/tour/scenes/barbatos/layout.test.ts`, `src/tour/scenes/barbatos/walk.test.ts`

**Interfaces:**
- Consumes: `computeWalk`, `isFree` (Tasks 1 y 3); `backWall`, `plinth` (elementos existentes); `l.backWindows: Opening[]` (fuente única del vano).
- Produces: `l.backWindows[i]` con `sill === 0` y `height === 2.9`; `l.backWindowGrid` deja de existir (ningún otro uso: lo confirma `codegraph callers`/grep antes de borrarlo). `backWall.build` ya no llama a `P.frame` ni usa `rectHole` para el fondo: el contorno del muro lleva una **muesca** por vano, como la puerta del frente (`moveTo(-hx,0)` → por cada vano `x0,0 → x0,h → x1,h → x1,0` → `hx,0 → hx,WH → -hx,WH`), con `x0/x1 = w.x ∓ w.width/2`, `h = w.sill + w.height`. Un `rectHole` apoyado en `y = 0` tocaría el borde del contorno y triangula mal: por eso muesca.
- [ ] **Step 1: tests que fallan**:
  - layout: actualizar `los 3 ventanales del fondo con 2 pilares de 0,5 m` → sin la línea de `backWindowGrid`; suma `L0.backWindows.every((w) => w.sill === 0 && w.height === 2.9)`.
  - elements: `los ventanales del fondo están abiertos: sin vidrio, parantes ni antepecho en el vano` → construir `backWall` y `plinth` con `testContext`, `updateMatrixWorld(true)`; para cada `w` de `backWindows`, x en 9 puntos de `w.x − w.width/2 + 0.01` a `w.x + w.width/2 − 0.01`, y ∈ `{0.05, 0.5, 1.5, 2.5, 2.85}`: un `THREE.Raycaster` desde `(x, y, −hz + 1)` hacia `(0,0,−1)` con `far = 3` contra los dos grupos (recursivo) → **0 intersecciones**. Control: el mismo rayo a `y = 0.05` en el centro de cada pilar (`backSconcesX` interiores) y a `y = 3.0` en `w.x` → ≥ 1 intersección. Además, ningún mesh de `backWall` tiene material `M("glass")`, y ningún vértice de `backWall` (en mundo) cae con `x ∈ (x0 + 1e-6, x1 − 1e-6)` y `y < w.sill + w.height − 1e-6` (sin caras en el vano; el umbral es el piso: `0.05` es el tope del piso `0.04` + ε).
  - walk: `los huecos de los colliders del fondo son exactamente los vanos dibujados` → con `W = computeWalk(BARBATOS_LAYOUT)` y un mundo de radio `1e-4`, barrer `x` de `−hx` a `hx` con paso `0.005` sobre `z = −hz + T/2`; los tramos libres son 3 y sus bordes coinciden con `w.x ± w.width/2` de cada `backWindows` (± 0.005). Y con `computeLayout` de `cornerInset: 2.5`, lo mismo (cambiar el dato mueve vano y collider juntos).
- [ ] **Step 2:** `npx vitest run src/tour/scenes/barbatos` → FAIL en los nuevos (vidrio y antepecho todavía ahí).
- [ ] **Step 3:** implementar: datos en `dimensions.ts`/`layout.ts`, muescas en `back-wall.ts` sin `P.frame`. No tocar `primitives.ts` ni `walk.ts` (si el test de walk falla, el bug está en cómo la Task 3 deriva los huecos, no en un número a ajustar).
- [ ] **Step 4:** `npx vitest run src/tour && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5:** commit `feat(tour): open back doorways to the park`

### Task 5: `Walker` — primera persona, mirada, pointer lock y rAF transitorio

**Files:**
- Create: `src/tour/engine/walker.ts`
- Test: `src/tour/engine/walker.test.ts`

**Interfaces:**
- Consumes: `FrameScheduler` (`curtains.ts`), `stepWalk`, `resolve` (Task 1), `WalkConfig` (Task 1).
- Produces:
  ```ts
  export const MAX_DT = 0.05;
  export const PITCH_LIMIT = (65 * Math.PI) / 180;
  export const DRAG_LOOK = 0.005;  // rad por px arrastrado
  export const LOCK_LOOK = 0.0022; // rad por px de movementX/Y con pointer lock
  export type Walker = {
    enter(): void;                       // cámara al spawn, listeners del canvas, render 1 vez
    exit(): void;                        // saca listeners, cancela frame, exitPointerLock si el lock es del canvas
    setInput(x: number, y: number): void; // x = derecha, y = adelante; magnitud recortada a 1
    setCurtainsBlocking(blocking: boolean): void; // suma/saca curtainColliders y llama resolve
    readonly active: boolean;
    dispose(): void;
  };
  export function createWalker(o: { camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; config: WalkConfig; render(): void; frames: FrameScheduler }): Walker;
  ```
  Cámara: `rotation.order = "YXZ"`, `rotation.set(pitch, yaw, 0)`, `position.y = eyeHeight` fijo. Movimiento en xz según `yaw` (adelante = `(−sin yaw, −cos yaw)`, derecha = `(cos yaw, −sin yaw)`), `delta = input · speed · dt`, `dt = min(now − last, MAX_DT·1000)/1000`. Loop: `kick()` pide un frame si no hay uno pendiente; el tick aplica movimiento, renderiza, escribe `canvas.dataset.walkPose = "x,z,yaw"` (2 decimales) y sigue solo si el input es ≠ 0. Mirada: `pointerdown` en el canvas toma **un** `pointerId` (los demás se ignoran); `pointermove` de ese id ajusta yaw/pitch 1:1 (`−dx·DRAG_LOOK`, `−dy·DRAG_LOOK`, pitch recortado) y hace `kick()`; `pointerup/pointercancel` lo sueltan. Con `pointerType === "mouse"`, un `click` sin arrastre pide `canvas.requestPointerLock?.()` (con try/catch y `.catch` si devuelve promesa); con `document.pointerLockElement === canvas`, `mousemove` en `document` usa `movementX/Y · LOCK_LOOK`. `pointerlockerror` se ignora (queda el arrastre). Sin suavizados de cámara (vale igual con reduced motion).
- [ ] **Step 1: tests que fallan** en `walker.test.ts` (cámara real, canvas de jsdom, `frames` falso con cola de callbacks y reloj manual `now`; `config` mínimo: spawn `{0,0,0}`, eye 1.65, r 0.25, speed 1.4, una caja `z0:-2.2,z1:-2`, walkable amplio; eventos con `timeStamp` fijado):
  - `enter pone la cámara en el spawn a 1.65 mirando a −z y renderiza una vez sin pedir frames`.
  - `en reposo no pide frames`: tras `enter`, `setInput(0,0)` → `frames.request` no llamado.
  - `con input hay un solo frame pendiente y se corta al soltar`: `setInput(0,1)` dos veces → 1 callback en cola; correr frames; `setInput(0,0)`; tras el siguiente tick la cola queda vacía.
  - `camina 1.4 m/s`: `setInput(0,1)`, 10 ticks de 16 ms → `z ≈ -0.224` (± 1e-3).
  - `un frame de 2 s avanza a lo sumo 0.07`.
  - `no atraviesa la caja aunque insista`: 200 ticks hacia −z → `z > -2 + 0.25 − 1e-6`.
  - `arrastrar gira y mirar arriba no cambia la caminata`: pointer `id 1` arrastra +100 px en x → `yaw ≈ -0.5`; arrastra −1000 px en y → pitch = `PITCH_LIMIT`; luego caminar deja `position.y === 1.65`.
  - `una segunda pointer en el canvas no mueve la mirada` (id 2 mientras id 1 está apretado).
  - `click de mouse pide pointer lock y con lock usa movementX`: stub `canvas.requestPointerLock`, `document.pointerLockElement` → canvas; `mousemove` con `movementX: 100` → `yaw ≈ -0.22`.
  - `pointerlockerror no rompe: sigue el arrastre`.
  - `exit saca listeners, cancela el frame y suelta el lock` (stub `document.exitPointerLock`; después de `exit`, un `pointermove` no renderiza).
  - `writes data-walk-pose`: tras un tick, `canvas.dataset.walkPose` matchea `/^-?\d+\.\d{2},-?\d+\.\d{2},-?\d+\.\d{2}$/`.
- [ ] **Step 2:** `npx vitest run src/tour/engine/walker.test.ts` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run src/tour/engine && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** commit `feat(tour): first-person walker with transient frame loop and pointer lock`

### Task 6: visor — `setWalking`, pose aérea, cortinas que bloquean

**Files:**
- Modify: `src/tour/types.ts` (`TourController`), `src/tour/engine/viewer.ts`
- Modify (mocks): `src/components/venue-tour/TourOverlay.test.tsx`, `src/components/venue-tour/TourLauncher.test.tsx`
- Test: `src/tour/engine/viewer.test.ts`

**Interfaces:**
- Consumes: `createWalker` (Task 5); `TourScene.walk` (Task 1).
- Produces: `TourController` suma
  ```ts
  readonly canWalk: boolean;               // tourScene.walk existe
  setWalking(on: boolean): void;           // corte directo; el fundido es de React
  setWalkInput(x: number, y: number): void; // sin efecto si no se camina
  ```
  Comportamiento en `viewer.ts`: el walker se crea solo si hay `walk` (sin listeners hasta `enter`). Entrar: guardar `{ position, target, currentView, userMoved, aspect }`, `controls.enabled = false`, `walker.enter()`. Salir: `walker.exit()`, `canvas.dataset.walkPose` borrado, `controls.enabled = true`; si `view === "out" && !userMoved && aspect !== camera.aspect` → `setView("out")`; si no, restaurar posición y target tal cual (con `update()` silenciado como en `setView`), `currentView`/`userMoved` guardados, render. `resize()` caminando: solo `setSize`/aspecto/render, nunca `setView`. `setView(v)` caminando: sale del modo **sin** restaurar y va a `v`. `setCurtainsOpen(open, …)` también llama `walker.setCurtainsBlocking(!open)`. `dispose()` y `undo`: `walker.dispose()`.
- [ ] **Step 1: tests que fallan** en `viewer.test.ts` (sumar `walk` al fake de `scene`: spawn `{x:0,z:4,yaw:0}`, eye 1.65, radius 0.25, speed 1.4, `curtainColliders: [{kind:"box",x0:-5,x1:5,z0:3.9,z1:4.1}]`, walkable `{-30,-30,30,30}`; los callbacks de `frames.request` se guardan para correrlos a mano):
  - `canWalk refleja tourScene.walk` (sin `walk` → `false` y `setWalking(true)` no renderiza).
  - `entrar lleva la cámara al spawn y la rueda ya no mueve la cámara` (wheel como en `si el usuario movió la cámara…`).
  - `salir restaura la pose exacta y la rueda vuelve a andar` (con la cámara movida antes de entrar: posición y `getWorldDirection` iguales ± 1e-6).
  - `caminando, un resize con cambio de aspecto no aplica Afuera`.
  - `salir tras rotar en Afuera sin tocar recalcula Afuera para el aspecto nuevo` (400×800 → entrar → 800×400 → salir → `OUT_WIDE`).
  - `salir tras rotar con la cámara movida restaura la pose exacta`.
  - `setView caminando sale del modo y va a esa vista` (`setView("in")` → pose `in`; un `setWalkInput(0,1)` posterior no pide frames).
  - `sin entrada no hay rAF; con entrada uno solo que se corta al soltar` (cuenta de `frames.request`).
  - `bajar cortinas con la persona sobre la línea la empuja afuera` (spawn z 4 dentro de la caja de cortinas: `setCurtainsOpen(false,false)` → tras un `setWalkInput(0,0.01)` y un tick, `|z − 4| ≥ 0.35`).
  - `dispose caminando cancela el frame, suelta el lock y saca los listeners` (stub `document.exitPointerLock` + `pointerLockElement`; después, un `pointerdown/pointermove` en el canvas no renderiza).
  - El test `no deja un loop de requestAnimationFrame` queda **sin cambios** y pasa.
  - Mocks de `TourController` en los tests de `src/components/venue-tour/` suman `canWalk: true, setWalking: vi.fn(), setWalkInput: vi.fn()` (reset en `beforeEach`).
- [ ] **Step 2:** `npx vitest run src/tour/engine/viewer.test.ts` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** commit `feat(tour): walk mode in the viewer with exact aerial pose restore`

### Task 7: piezas React — joystick, entorno del dispositivo y ayuda recordada

**Files:**
- Create: `src/components/venue-tour/joystick-math.ts`, `src/components/venue-tour/Joystick.tsx`, `src/components/venue-tour/use-walk-environment.ts`, `src/components/venue-tour/walk-help.ts`
- Test: `src/components/venue-tour/joystick-math.test.ts`, `src/components/venue-tour/Joystick.test.tsx`, `src/components/venue-tour/use-walk-environment.test.tsx`, `src/components/venue-tour/walk-help.test.ts`

**Interfaces:**
- Produces:
  - `joystickVector(dx: number, dy: number, radius: number, deadZone = 0.12): { x: number; y: number }` — `y = −dy/radius` (arriba = adelante), magnitud recortada a 1; por debajo de `deadZone` → `{0,0}`; por encima, magnitud reescalada `(m − dz)/(1 − dz)` en la misma dirección.
  - `Joystick({ onChange(x: number, y: number): void })` — base fija de 112 px abajo a la izquierda (`left/bottom: max(16px, env(safe-area-inset-left/bottom))`), perilla de 48 px, recorrido `JOYSTICK_RADIUS = 44`. `data-testid="walk-joystick"`, `aria-hidden`, `touch-action: none`. Toma un solo `pointerId` (`setPointerCapture?.` en try/catch), el centro es el de la base; `pointermove` → `onChange(joystickVector(…))` y mueve la perilla con `transform`; `pointerup`/`pointercancel`/`lostpointercapture` → recentra y `onChange(0,0)`; al desmontar con un dedo apretado → `onChange(0,0)`.
  - `useWalkEnvironment(): { coarse: boolean; mouse: boolean; phonePortrait: boolean }` — `coarse = (pointer: coarse)`, `mouse = (any-pointer: fine)`, `phonePortrait = coarse && min(screen.width, screen.height) < 768 && (orientation: portrait)`; se suscribe a `change` de los tres `matchMedia` (sin `matchMedia` → todo `false`). Se usa solo en componentes montados mientras se camina.
  - `walk-help.ts`: `WALK_HELP_KEY = "tour-walk-help-seen"`, `shouldShowWalkHelp(): boolean`, `markWalkHelpSeen(): void`, ambos con try/catch (si `localStorage` tira: se muestra y no rompe).
- [ ] **Step 1: tests que fallan**:
  - math: `centro y zona muerta dan cero`, `a fondo a la derecha da (1,0)`, `arriba es adelante (y = 1)`, `fuera del radio se recorta a magnitud 1`, `justo pasando la zona muerta arranca cerca de cero` (m = 0.13 → magnitud < 0.02).
  - Joystick: `arrastrar manda el vector y soltar manda cero` (pointerdown en el centro, move +44 px en x, up → llamadas `(1,0)` y luego `(0,0)`; base con `getBoundingClientRect` stubbeado); `una segunda pointer se ignora`; `pointercancel y lostpointercapture recentran y mandan cero`; `desmontarlo apretado manda cero`.
  - entorno: `teléfono vertical` (coarse, screen 412×915, portrait → `phonePortrait` true); `tablet vertical no es teléfono` (screen 820×1180 → false); `PC con mouse` (`mouse` true, `coarse` false); `girar actualiza` (disparar `change` de portrait → false).
  - help: `muestra la primera vez y no después de marcar`; `si localStorage tira, muestra y no rompe`.
- [ ] **Step 2:** `npx vitest run src/components/venue-tour` → FAIL en los nuevos.
- [ ] **Step 3:** implementar (sin dependencias nuevas).
- [ ] **Step 4:** `npx vitest run src/components/venue-tour && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5:** commit `feat(tour): hand-rolled joystick, device detection and first-time help flag`

### Task 8: overlay — botón Caminar/Vista aérea, fundido y salidas

**Files:**
- Modify: `src/components/venue-tour/TourOverlay.tsx`
- Test: `src/components/venue-tour/TourOverlay.test.tsx`

**Interfaces:**
- Consumes: `canWalk`, `setWalking`, `setView` del controlador (Task 6); `useShouldAnimate()`.
- Produces: estado `walking` (default `false`), `canWalk` (se fija al montar, como `hasCurtains`), `veil` (velo `data-testid="walk-veil"`, `absolute inset-0 bg-black pointer-events-none transition-opacity`, `data-state="opaque" | "clear"`, dentro del área del canvas, debajo de la barra). `export const FADE_MS = 200`. Botón entre cortinas y Cerrar, solo con `status === "ready" && canWalk`: `aria-pressed={walking}`, `toggleClass(walking)`, texto `walking ? "Vista aérea" : "Caminar"`. Transición `switchWalk(apply)`: si hay un fundido en curso, **se ignora**; con `shouldAnimate` → velo opaco, `setTimeout(FADE_MS)` → `apply()` → velo transparente; sin animar → `apply()` directo, sin velo. Caminar: `apply = setWalking(on)`. Afuera/Adentro caminando: `apply = controller.setView(v)` (el motor sale del modo) + `walking = false`. Mientras se camina, Afuera/Adentro muestran `aria-pressed="false"`; al salir con Vista aérea vuelve el `view` previo. `retry` y desmontaje limpian el timer; `retry` vuelve `walking` a `false`.
- [ ] **Step 1: tests que fallan** (Vitest, `vi.useFakeTimers()` donde haga falta):
  - Actualizar `los botones siguen el orden…` → `["Afuera", "Adentro", "Sin techo", "Bajar cortinas", "Caminar", "Cerrar"]`.
  - `sin canWalk no muestra Caminar`.
  - `Caminar funde, entra y pasa a Vista aérea con aria-pressed` (click → velo `opaque`, `setWalking` no llamado; avanzar 200 ms → `setWalking(true)`, botón `Vista aérea` `aria-pressed="true"`, velo `clear`).
  - `Vista aérea vuelve y restaura Afuera pressed` (→ `setWalking(false)`, `Afuera` `aria-pressed="true"`).
  - `con reduced motion entra sin fundido` (`setWalking(true)` sincrónico, velo nunca `opaque`).
  - `Adentro caminando sale del modo y va a Adentro` (→ `setView("in")`, botón `Caminar`).
  - `un segundo toque durante el fundido se ignora` (2 clicks, 200 ms → `setWalking` 1 sola vez con `true`).
  - `cerrar durante el fundido no llama a setWalking` (click, unmount, avanzar 200 ms → no llamado).
  - `Reintentar vuelve a vista aérea` (entrar, `onContextLost`, Reintentar → botón `Caminar` `aria-pressed="false"`).
- [ ] **Step 2:** `npx vitest run src/components/venue-tour/TourOverlay.test.tsx` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5:** `npm run build` → éxito (`'use client'`).
- [ ] **Step 6:** commit `feat(tour): walk toggle with fade in the tour overlay`

### Task 9: overlay — controles mientras se camina

**Files:**
- Create: `src/components/venue-tour/WalkControls.tsx`
- Modify: `src/components/venue-tour/TourOverlay.tsx`
- Test: `src/components/venue-tour/WalkControls.test.tsx`, `src/components/venue-tour/TourOverlay.test.tsx`

**Interfaces:**
- Consumes: `Joystick`, `useWalkEnvironment`, `shouldShowWalkHelp`/`markWalkHelpSeen` (Task 7); `setWalkInput` (Task 6).
- Produces:
  - `WalkControls({ onInput(x: number, y: number): void })` — montado por el overlay **solo** con `status === "ready" && walking`, dentro del área del canvas. Teclado en `document` (keydown/keyup por `event.code`: `KeyW/ArrowUp` adelante, `KeyS/ArrowDown` atrás, `KeyA/ArrowLeft` izquierda, `KeyD/ArrowRight` derecha; ignora con Ctrl/Meta/Alt; `preventDefault` en flechas; sin Shift para correr). Input = joystick + teclado, recortado a magnitud 1, enviado con `onInput` solo al cambiar. `window` `blur` y `visibilitychange` a oculto → teclas vacías y `onInput(0,0)`. Desmontar → `onInput(0,0)` y saca listeners. `coarse` → monta `Joystick`. `phonePortrait` → aviso `role="alert"` a pantalla completa del área del canvas (`absolute inset-0 z-20`, ícono de rotación inline SVG `aria-hidden`, texto `Girá el teléfono para caminar`), sin joystick, input forzado a cero; la barra queda afuera del aviso. Ayuda de primera vez (`role="status"`) con el texto táctil si `coarse`, el de mouse si `mouse` (ambos si los dos); se cierra a los `HELP_MS` o al primer input ≠ 0 y llama `markWalkHelpSeen()`.
  - `WalkHint()` — reemplaza el texto fijo de abajo mientras se camina: `Mover: joystick · Mirar: arrastrá` si `coarse`, `Mover: WASD · Mirar: clic y mouse` si `mouse` (unidos con ` · ` si ambos).
  - Escape en el overlay: con `walking`, se ignora si `document.pointerLockElement` existe, o si llega a ≤ 500 ms (`event.timeStamp`) de un `pointerlockchange` a sin lock y todavía no se consumió uno (se consume). El listener de `pointerlockchange` vive solo mientras `walking`. Un Escape sin lock y fuera de esa ventana cierra como hoy.
  - El host del canvas: `pointerdown` mientras se camina también cierra la ayuda (vía callback del overlay a `WalkControls` o estado compartido; un solo mecanismo).
- [ ] **Step 1: tests que fallan** (helper `mockMedia({ coarse, mouse, portrait })` que stubbea `window.matchMedia` con listeners y `screen.width/height`):
  - WalkControls: `W adelante y D derecha combinan y se recortan a 1` (keydown W → `(0,1)`; + D → `(≈0.707, ≈0.707)`; keyup ambos → `(0,0)`); `perder el foco de la ventana frena la caminata` (W apretada, `blur` → último `onInput(0,0)`); `con puntero grueso muestra el joystick y sin él no`; `teléfono vertical muestra el aviso y no el joystick`; `si aparece el aviso con el joystick apretado, la caminata se frena` (joystick a fondo, `change` a portrait → último `onInput(0,0)`); `al girar a horizontal el aviso se va solo`; `la ayuda se cierra sola a los 4 s y no vuelve con el flag guardado` (fake timers; re-montar → sin `role="status"`); `la ayuda se cierra al primer movimiento`; `desmontar manda cero`.
  - TourOverlay: `con teléfono vertical el aviso aparece y Vista aérea y Cerrar siguen respondiendo`; `el texto de abajo cambia caminando`; `Escape que solo suelta el pointer lock no cierra` (caminando, `pointerlockchange` con `timeStamp` 1000, Escape con `timeStamp` 1100 → `onClose` no; otro Escape con `timeStamp` 1200 → `onClose` sí); `Escape con pointer lock activo no cierra`; `en vista aérea W no llama a setWalkInput` (sin listeners nuevos).
- [ ] **Step 2:** `npx vitest run src/components/venue-tour` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run && npx tsc --noEmit && npm run lint` → PASS.
- [ ] **Step 5:** `npm run build` → éxito.
- [ ] **Step 6: manual** (`npm run dev`, PC): con pointer lock activo, Escape suelta el lock y el visor sigue abierto en Chrome y Firefox; si hay Safari a mano, también. Anotar en el resumen de la task qué navegadores se probaron y si el `keydown` llegó a la página.
- [ ] **Step 7:** commit `feat(tour): joystick, keyboard, rotate notice and help while walking`

### Task 10: E2E — proyecto de escritorio y recorridos caminando

**Files:**
- Modify: `playwright.config.ts`
- Create: `e2e/walk.spec.ts`, `e2e/walk-desktop.spec.ts`
- Modify (solo si hace falta para reusar `openTour`/`trackThreeChunks`): extraer helpers a `e2e/helpers.ts` e importarlos desde `e2e/tour.spec.ts`

**Interfaces:**
- Consumes: `canvas[data-walk-pose]` (Task 5), `walk-joystick`, `walk-veil`, copy de Tasks 8–9.
- Produces: proyectos `mobile-chrome` (Pixel 7, `testIgnore: /walk-desktop\.spec\.ts/`) y `desktop-chrome` (`devices["Desktop Chrome"]`, `testMatch: /walk-desktop\.spec\.ts/`). Helper `touchDrag(page, from, to, holdMs)` con CDP (`page.context().newCDPSession(page)`, `Input.dispatchTouchEvent` start → moves → espera `holdMs` → end): toques reales con `pointerId` propios.
- [ ] **Step 1: tests** (fallan hasta que corran contra el build con todo lo anterior; si alguna task previa quedó mal, fallan acá):
  - mobile `Caminar en vertical muestra el aviso; en horizontal aparece el joystick y caminar mueve la cámara`: `openTour`, tap `Caminar` → alerta `Girá el teléfono para caminar` visible, `Vista aérea` y `Cerrar` visibles; `page.setViewportSize({ width: 915, height: 412 })` → aviso oculto, `walk-joystick` visible; leer `data-walk-pose`; `touchDrag` desde el centro del joystick 40 px hacia arriba con `holdMs 600` → `expect.poll` de `data-walk-pose` distinto del inicial (z menor); tap `Vista aérea` → `Caminar` con `aria-pressed="false"`, `canvas` sin `data-walk-pose`, `data-draw-calls < 150`.
  - mobile `con reduced motion entra y sale sin fundido` (`test.use({ reducedMotion: "reduce" })`): tap `Caminar` → `walk-veil` nunca `opaque` (chequeo inmediato) y `Vista aérea` visible; volver.
  - desktop `WASD mueve y arrastrar con el mouse gira`: abrir con `click` (no `tap`); `Caminar` → (sin aviso); `keyboard.down("KeyW")`, 500 ms, `up` → z cambió; `mouse.down/move(+120 px)/up` sobre el canvas → yaw cambió (cubre el fallback sin pointer lock); `Escape` una vez con el visor caminando sin lock → cierra (no hubo lock); reabrir arranca en `Caminar` sin presionar.
  - Los tests existentes de `tour.spec.ts` (carga diferida, sin WebGL, draw calls) pasan sin cambios.
- [ ] **Step 2:** `npm run test:e2e` → PASS en los dos proyectos (el `webServer` corre `npm run build`).
- [ ] **Step 3:** commit `test(e2e): walk mode on mobile landscape and desktop`

---

## Self-review (hecho al escribir)

- Cobertura del spec: §2/§5 botón y spawn (T3, T6, T8); restaurar pose y trampa de `resize` (T6); controles §9 (T5, T7, T9); vertical §10 (T7, T9, T10); colisiones §11 incluidos ventanales (T3) que además se ven abiertos con vano = hueco del collider (T4), anexo sólido, entrada cerrada, `walkable`, troncos y cortinas (T3, T6); maniquí §12 (T2, T3); costo cero §13 (test de rAF intacto, walker sin listeners hasta `enter`, `WalkControls` montado solo caminando, sin libs); reduced motion (T8, T10); Escape/pointer lock §9.2 (T5, T9, T10 manual + e2e); Reintentar/cerrar (T8, T10); desktop e2e (T10).
- Calidad de render sin cambios al caminar (§13): no hay task porque no se toca `pickQuality`; el reviewer verifica que T6 no cambie pixel ratio/sombras.
- Nombres: `canWalk`/`setWalking`/`setWalkInput` (T6) usados igual en T8–T9; `WalkConfig`/`Collider2D`/`Bounds2D` (T1) en T3–T6; `data-walk-pose` (T5) en T6 y T10.

# Modo caminar en el recorrido 3D de Barbato's — Diseño

**Fecha:** 2026-10-24
**Estado:** listo para planificar
**Relacionado:** `2026-10-20-venue-3d-tour-design.md` (recorrido 3D base)

Convención de este doc:

- **Decidido (usuario):** lo decidió el usuario.
- **Propuesto por Claude, aprobado por el usuario:** idea de Claude que el usuario aceptó. Vale como decidida.
- **Decisión del diseño (a revisar):** lo propone este doc para cerrar huecos; el usuario no lo vio todavía.

## 1. Intención

La vista aérea muestra cómo se ubica todo, pero desde arriba el salón parece una maqueta: no se siente cuánto mide. Quien está pensando en alquilarlo quiere saber si entra su fiesta, cuánto hay de la puerta a las mesas, qué tan lejos queda el fogón. Caminar a la altura de los ojos, con una persona de referencia parada en la escena, da esa escala de una forma que ninguna foto ni vista aérea da.

El público abre el recorrido desde un link, **casi siempre en el celular**. Todo lo de este doc se piensa primero para un teléfono en horizontal y después para PC.

## 2. Objetivos

- Un botón nuevo en la barra del visor, **"Caminar"**, que pone a la persona parada **justo adentro de la puerta principal, mirando hacia el salón**, con los ojos a **1,65 m**.
- El **mismo botón**, que pasa a decir **"Vista aérea"**, sale del modo caminar y deja la cámara **exactamente como estaba** antes de entrar.
- Controles: en celular, **joystick virtual** para moverse y **arrastrar el dedo** para mirar; en PC, **WASD** y **mouse con pointer lock**.
- **Colisiones 2D** contra paredes, mesas y muro perimetral. Las puertas se pueden atravesar: la principal y los ventanales del fondo (que son puertas al parque, §5). Se puede salir al pedregullo, o cruzar el fondo del salón directo a la galería y el parque, y rodear hasta el fogón. **No se puede salir del lote.**
- Un **maniquí estático de 1,75 m** en la escena, como referencia de escala.

## 3. No-objetivos

- Avatar en tercera persona, animaciones de personaje, sombra propia.
- Física: gravedad, saltar, subir escalones, rampas, agacharse. El piso es plano a efectos de caminar.
- Colisiones 3D o contra objetos bajos que se "pisan" (alfombra, pedregullo, arena).
- Bloqueo de orientación (`screen.orientation.lock()`) y API de pantalla completa (decidido, §5).
- VR / WebXR, giroscopio, gamepad.
- **Medir rendimiento en celulares de gama baja.** Queda para un esfuerzo aparte (decidido). Este diseño solo garantiza que el modo no agregue costo a quien no lo usa (§10).
- Nuevas piezas de la escena más allá del maniquí.
- **Modelar las puertas del anexo de piedra** (futuro): existen en la realidad, pero no se conoce su posición porque no hay fotos del interior hacia ese lado. Cuando haya fotos, se modelan y se abren sus huecos en los colliders (§5.1).

## 4. Anti-objetivos (lo que NO puede pasar)

- **Marear.** Nada de balanceo de cabeza (head bob), vuelos de cámara al entrar o salir, cambios de FOV, inercia larga ni giros que sigan solos después de soltar.
- **Romper o enlentecer la vista aérea.** Quien nunca toca "Caminar" tiene que ver el mismo visor que hoy: mismos botones, mismos gestos, cero trabajo de GPU con la escena quieta, sin listeners ni loops nuevos activos.
- **Quedar trabado en una pared** o **atravesarla**, incluso con un salto de frame grande (pestaña en segundo plano, celular lento).
- **Salir del lote**, incluida la entrada abierta del muro del frente.
- **Quedar sin salida.** "Vista aérea" y "Cerrar" tienen que poder tocarse siempre, también con el aviso de "girá el teléfono" encima.
- **Que Escape o el pointer lock cierren el visor sin querer** (§9.2).

## 5. Decidido por el usuario

- Modo caminar en primera persona en el recorrido 3D de Barbato's. Ojos a **~1,65 m**.
- Se entra con **un solo botón nuevo** en la barra del visor, **con el mismo estilo** que los demás (como "Bajar/Subir cortinas"). Al tocarlo, la persona aparece **parada justo adentro de la puerta principal, mirando hacia el salón**.
- **El mismo botón** sale del modo y **restaura exactamente** la vista aérea/orbital que había antes de entrar.
- **Controles:**
  - celular: **joystick virtual** (moverse) + **arrastrar el dedo** (mirar);
  - PC: **WASD** + **mouse con pointer lock**.
- **Celulares: el modo caminar exige horizontal.** En vertical, un aviso **bloqueante** "girá el teléfono" en **todos** los teléfonos, Android e iOS por igual. **Sin `screen.orientation.lock()` y sin API de fullscreen.**
- **Colisiones 2D** contra paredes del edificio, mesas y muro perimetral. **Las puertas son transitables**: se puede salir al parque y al fogón. **No se puede salir del lote.**
- **Los ventanales del fondo del salón SON puertas al parque/galería** (respuesta del usuario). El modo caminar tiene que dejar pasar por ellos (huecos en los colliders). Si el modelo 3D de los ventanales necesita un cambio visual para que atravesarlos se vea creíble (p. ej. el antepecho de 0,1 m), queda a criterio del builder.
- Un **maniquí estático de 1,75 m** en la escena como referencia de escala. **Sin avatar en tercera persona.**
- **Respetar `prefers-reduced-motion`** (mareo).

### 5.1 Anexo de piedra (respuesta del usuario)

**Decidido (usuario):** "hay varias puertas, no están puestas porque no tenemos fotos del interior del salón hacia ese lado". Es decir: el anexo tiene varias puertas en la realidad, pero no se conocen sus posiciones, así que **no están modeladas**.

**Decisión del diseño (a revisar):** en este cambio el anexo queda como caja **maciza y no transitable** (collider sólido). Modelar sus puertas queda como trabajo futuro, cuando haya fotos (§3).

## 6. Propuesto por Claude, aprobado por el usuario

- Textos del botón: **"Caminar"** para entrar, **"Vista aérea"** para salir.
- Velocidad de caminata **~1,4 m/s** (paso normal de una persona).
- **Ayuda corta de controles la primera vez**, que se cierra sola.
- **"Bajar/Subir cortinas" sigue funcionando** mientras se camina.
- La entrada y la salida son un **fundido corto**, no un vuelo de cámara (marea menos).

## 7. Hechos del código que condicionan el diseño

Estado de `main` en `7e31ecb`.

### 7.1 Visor y cámara (`src/tour/engine/viewer.ts`)

- Cámara: `PerspectiveCamera(50, aspect, 0.05, 400)`. Controles: **`OrbitControls`** de `three/addons/controls/OrbitControls.js` (three `0.186.1`), con `maxPolarAngle = 0.495π`, `minDistance 0.3`, `maxDistance 90`, `zoomToCursor`, **sin damping**.
- **Render on demand**: se dibuja en `change` de los controles, resize, `setView`, `setRoofVisible` y durante la animación de cortinas. **No hay loop `requestAnimationFrame` permanente**; un test lo fija (`viewer.test.ts`, "no deja un loop de requestAnimationFrame").
- El patrón de animación transitoria ya existe: `createCurtainRig` (`src/tour/engine/curtains.ts`) corre **un solo rAF y solo mientras dura** la transición, con un `FrameScheduler` inyectable (`request/cancel/now`) que los tests reemplazan. El modo caminar debe seguir ese patrón.
- `clampPan` recorta `controls.target` a `TourScene.targetBounds` en cada `change`.
- **Trampa:** `resize()` reaplica `setView("out")` cuando cambia el aspecto, si la vista actual es `"out"` y el usuario no movió la cámara (`userMoved === false`). Girar el celular a horizontal **para caminar** dispara justo eso. Mientras se camina, ese reencuadre tiene que estar apagado, y la pose aérea guardada no la puede pisar.
- `mergeByMaterial(root, roofGroup)` **fusiona las geometrías** después del build: los meshes de la escena no sirven para derivar colisiones. Las colisiones salen de `layout.ts` (§8).
- `ViewerDeps` permite inyectar renderer, entorno, texturas y frames: los tests del visor corren en jsdom con un renderer falso y `OrbitControls` real.
- Detalle por dispositivo: `pickQuality()` (`src/tour/engine/quality.ts`) trata como mobile a `pointer: coarse` **o** ancho < 768 px (`detail: "low"`, pixel ratio 1,5, sombras 1024).

### 7.2 Contrato React ↔ three (`src/tour/types.ts`)

- `TourController = { setView, setRoofVisible, hasCurtains, setCurtainsOpen(open, animate), dispose }`. React nunca toca three.
- `TourScene = { palette, build, lights, views, background, fog, targetBounds }`. Las escenas aportan datos; el motor es genérico.
- Regla de lint (`eslint.config.mjs`, `no-restricted-imports`): **three solo se importa dentro de `src/tour/`**.

### 7.3 Overlay (`src/components/venue-tour/TourOverlay.tsx`)

- `'use client'`, portal a `document.body`, `role="dialog"`, `z-[60]`, bloqueo de scroll, entrada propia en el historial (atrás cierra), trampa de Tab.
- Barra de botones arriba, en este orden: **Afuera, Adentro, Sin techo/Con techo, Bajar/Subir cortinas, Cerrar** (`ml-auto`). Un test fija el orden (`TourOverlay.test.tsx`, "los botones siguen el orden…").
- Estilo de los toggles: `toggleClass(active)` sobre `buttonClass` (`min-h-11 min-w-11 rounded-full px-4 text-sm…`, activo `bg-primary text-white`, inactivo `bg-white/10`). Toggle con **`aria-pressed`** y **texto que cambia**. El de cortinas **solo se renderiza si `controller.hasCurtains`**. El botón nuevo copia este patrón.
- Las cortinas se animan con `setCurtainsOpen(next, shouldAnimate)`, donde `shouldAnimate = useShouldAnimate()` (`src/lib/use-should-animate.ts`: `false` en SSR/hidratación y con reduced motion). Es el mecanismo de reduced motion del visor.
- **Escape cierra el visor** con un `keydown` en `document`.
- Texto de ayuda fijo abajo: "Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos".
- `TourLauncher.tsx` importa `TourOverlay` **de forma estática** (fix `c3cc0bb`): **todo lo que se agregue al overlay entra en el JS inicial de la página**. three y la escena llegan aparte con `loadTourScene()` (`src/tour/registry.ts`).
- `retry()` vuelve a `"out"`, techo visible y cortinas arriba; tiene que volver también a "no caminando".

### 7.4 Geometría de Barbato's (`src/tour/scenes/barbatos/{dimensions,layout}.ts`)

Ejes: x a lo largo del salón (−x anexo, +x hogar), z de fondo (−z, galería/parque) a frente (+z, pedregullo). Origen en el centro del salón; y = 0 es el piso. Valores derivados de `BARBATOS_LAYOUT`:

| Pieza | Datos para colisiones |
|---|---|
| Salón | 18 × 10 (`hx = 9`, `hz = 5`), muro `T = 0.3`: caras interiores en x = ±8,7, z = ±4,7 |
| Puerta principal | en el muro del frente (z = +5), centro **x = −3,0**, ancho **2,6** (hueco x −4,3…−1,7), alto 2,7. **Única puerta del modelo hoy, pero no la única transitable: ver ventanales del fondo** |
| Ventanas del frente / hastial | con antepecho (0,9 m): no transitables |
| Ventanales del fondo | 3 en z = −5, tramo x −7,05…7,05 (`backWindows`: 3 vanos, pilares de 0,5 m, alto 2,8, antepecho 0,1 m), con vidrio y cuadrícula. **Son puertas al parque/galería** (decidido, §5): en el modelo parecen ventanas, pero el modo caminar las atraviesa |
| Chimenea interior | bloque centrado en x = 8,1, 1,2 (x) × 2,8 (z), contra el hastial +x |
| Bloque exterior + aires | x 9…≈9,56 sobre z −2,6…2,6 (bloque 2,8 × 0,5 en z ±1,4; losas de los aires de 0,5 × 1,0 centradas en z = ±2,1) |
| Mesas | 5 filas en x = −6,5 · −3,5 · −0,5 · 2,5 · 5,5, a z = ±2,4, alternando redondas (r 0,8, sillas a r 1,15) y rectangulares (2,0 × 0,9, sillas a ±0,75 en z). Frente a la puerta (fila x = −3,5, z = +2,4) hay una **rectangular**, con sillas hasta z ≈ 3,36 |
| Anexo de piedra | caja maciza, x −15…−9, z −10,35…+5,06. Sin puertas modeladas (en la realidad tiene varias, posiciones desconocidas, §5.1) |
| Pérgola | columnas de listones en x = −5,8 y −0,2, z = 8 (≈0,72 × 0,1) |
| Galería | piso z −5…−10; postes 0,12 × 0,12 en z = −10,1, x = −6, −3, 0, 3, 6, 9; abierta hacia el parque; extremo −x cerrado por el anexo; extremo +x con cortina. Cortinas: tramos entre postes y en el extremo +x (`gallery.curtains`) |
| Fogón | anillo r 1,2 en (−9, −35,35); 6 postes de guirnalda en los vértices del hexágono r 5 |
| Vegetación | álamos y formios contra el muro −x, plantines contra el fondo, sauces y árboles altos junto al fogón (`layout.vegetation`) |
| Lote | 38 × 60: muros en x = ±19 y z = −42,35 (fondo) y +17,65 (frente), espesor 0,2. **Entrada abierta** en el frente, x −14,25…−9,75, con pilares de 0,55 a cada lado |

El piso es plano a efectos prácticos (losa del salón 0,04 m, piso de la galería 0,12 m, pasto en y = 0): alcanza con ojos a altura fija.

Para ir de la puerta al fogón se puede salir por el frente y rodear (por el lado del anexo, pasillo de 4 m entre x −19 y −15, o por el lado del hogar), o cruzar el salón y salir por los ventanales del fondo a la galería y el parque.

### 7.5 Tests

- **Unit:** Vitest 5 + jsdom (`vitest.config.mts`, `src/**/*.test.{ts,tsx}`). Lógica pura del layout (`layout.test.ts`), motor con deps falsas (`viewer.test.ts`, `curtains.test.ts`), overlay con el registro mockeado (`TourOverlay.test.tsx`).
- **E2E:** Playwright (`playwright.config.ts`), **un solo proyecto `mobile-chrome` (Pixel 7, vertical)**, WebGL por SwiftShader, `expect` de 30 s porque el canvas tarda en aparecer. `e2e/tour.spec.ts` ya tiene `openTour()`, el rastreo del chunk de three, el test de draw calls (`< 150`, leído de `canvas[data-draw-calls]`) y un bloque `reducedMotion: "reduce"`.
- `npm run build` obligatorio: el cambio toca componentes `'use client'`.

## 8. Arquitectura

**Decisión del diseño (a revisar).** Se mantiene el principio del recorrido base: three sin React detrás de `TourController`; React solo arma botones, joystick, avisos y ciclo de vida.

**La escena aporta datos, el motor camina.** `TourScene` suma un campo opcional, por ejemplo:

```ts
walk?: {
  spawn: { pos: Vec3; yaw: number };   // adentro de la puerta, mirando al salón
  eyeHeight: number;                   // 1.65
  colliders: Collider2D[];             // derivados de layout.ts
  walkable: Bounds2D;                  // caja de seguridad final (interior del lote)
};
```

- Los colliders de Barbato's se derivan en un módulo **puro** dentro de `scenes/barbatos/` (sin three), a partir de `BARBATOS_LAYOUT`. Si cambia una medida en `dimensions.ts`, las colisiones se mueven solas, como el resto de la escena.
- El motor (`src/tour/engine/`) tiene la lógica genérica: paso de movimiento con colisiones, cámara en primera persona, entrada/salida. Sin conocer elementos concretos.
- `TourController` suma algo como `canWalk`, `setWalking(on, animate)` y una vía para la entrada de joystick y mirada. El botón solo aparece si `canWalk`, igual que cortinas con `hasCurtains`. La forma exacta del contrato es del builder.
- El maniquí es un `SceneElement` más (`elements/mannequin.ts` + una línea en `ELEMENTS`), con su medida y su ancla en `dimensions.ts` / `layout.ts`, y su propio collider.

### 8.1 Entrar y salir

- **Entrar:** guardar la pose aérea completa (posición de cámara, `controls.target`, vista actual y `userMoved`), deshabilitar `OrbitControls` (`enabled = false`), fundido, cámara en `spawn` a 1,65 m mirando hacia −z (hacia el fondo del salón), fundido de vuelta.
- **Salir:** fundido, restaurar la pose guardada tal cual, rehabilitar `OrbitControls`, render. **Decisión del diseño (a revisar):** si la vista guardada era `"out"` sin tocar (`userMoved === false`) y el aspecto cambió mientras se caminaba (el celular se giró), se recalcula `"out"` para el aspecto nuevo, como ya hace `resize()`. Así "la misma vista" encuadra bien el salón; si el usuario había movido la cámara, se restaura la pose exacta.
- **Fundido** (aprobado): un velo negro sobre el canvas, del lado de React (CSS, `opacity`), de unos 150–250 ms por tramo. El cambio de cámara ocurre con el velo opaco. Con reduced motion: **corte directo, sin fundido**.
- Cerrar el visor caminando, perder el contexto WebGL o tocar Reintentar: todo vuelve a la vista aérea; reabrir arranca en aérea.

### 8.2 Los otros botones mientras se camina

**Decisión del diseño (a revisar).**

- **Bajar/Subir cortinas:** sigue funcionando (aprobado, §6).
- **Afuera / Adentro:** siguen visibles. Tocarlos **sale del modo caminar** y va a esa vista: son el "volver a casa" de un toque del diseño base. "Vista aérea" restaura la vista previa; Afuera/Adentro van a la vista fija.
- **Sin techo:** sigue funcionando (es solo visibilidad).
- **Cerrar:** igual que siempre.
- **Orden de la barra:** Afuera, Adentro, Sin techo, cortinas, **Caminar/Vista aérea**, Cerrar.
- El texto de ayuda de abajo cambia en modo caminar (p. ej. "Mover: joystick · Mirar: arrastrá" en celular, "Mover: WASD · Mirar: mouse" en PC).

## 9. Controles

### 9.1 Movimiento y mirada (común)

- Velocidad **1,4 m/s** (aprobado) a fondo de joystick o con una tecla; el joystick es proporcional. Arranque y freno inmediatos o casi (sin inercia que siga sola).
- Movimiento en el plano xz según el `yaw`; mirar hacia arriba/abajo no cambia la dirección de caminata.
- `pitch` limitado (p. ej. ±60–70°) para no dar vuelta la cabeza.
- **Render:** un rAF vivo **solo mientras hay entrada activa** (joystick fuera del centro, tecla apretada, dedo/mouse moviendo la mirada, o fundido en curso). En reposo, caminando o no, cero frames. `dt` acotado (p. ej. ≤ 50 ms) para que un frame largo no haga saltar paredes.
- Con reduced motion: además de no tener fundido, nada de suavizados de cámara animados; la mirada sigue al dedo/mouse 1:1.

### 9.2 PC

- **WASD** (y flechas, a criterio del builder) para moverse; **mouse con pointer lock** para mirar. El lock se pide con un click en el canvas (el navegador exige un gesto).
- **Escape:** con pointer lock activo, el navegador usa Escape para soltar el lock. Ese Escape **no puede cerrar el visor**. El builder verifica en Chrome, Firefox y Safari si el `keydown` llega a la página en ese caso y filtra (p. ej. ignorar un Escape que coincide con `pointerlockchange` a "sin lock"). Un segundo Escape sin lock cierra el visor como hoy.
- Chrome no deja volver a pedir el lock durante ~1 s después de soltarlo: el click siguiente puede fallar; hay que tolerar el `pointerlockerror` sin romper nada.
- Si el pointer lock no está disponible o se rechaza: mirar arrastrando con el mouse (mismo código que el arrastre táctil). Así el modo nunca queda inutilizable.
- WASD no debe disparar nada en los botones enfocados; el listener vive en el overlay mientras se camina y se saca al salir.

### 9.3 Celular

**Decisión del diseño (a revisar) - selección de controles:**

- El **joystick virtual y la mirada por arrastre táctil** se montan cuando el dispositivo tiene puntero grueso (`pointer: coarse`): celulares, tablets y laptops táctiles.
- **Teclado (WASD) y mouse con pointer lock** están **siempre activos**, sin importar el dispositivo.
- El aviso bloqueante "girá el teléfono" sigue siendo **solo de teléfonos** (§10).
- La ayuda de controles (§9.4 y el texto de abajo) muestra la o las variantes **realmente activas**.

- **Joystick virtual** en la zona inferior izquierda; **arrastrar en el resto del canvas** para mirar. Multitouch: un dedo en el joystick y otro mirando a la vez, distinguidos por `pointerId`.
- El canvas ya tiene `touch-action: none` (`viewer.ts` y el host del overlay): los gestos no hacen scroll ni zoom de página.
- En horizontal la altura útil es poca (~360–430 px): la barra de botones de arriba y el texto de abajo comen espacio. El joystick tiene que caber sin tapar los botones ni quedar debajo de la barra de gestos del sistema (respetar `env(safe-area-inset-*)`).

### 9.4 Ayuda de la primera vez (aprobado)

- Un cartel corto sobre el canvas al entrar por primera vez, que se cierra solo (unos segundos) o al primer movimiento.
- Texto distinto para celular y PC. "Primera vez" se recuerda por visitante en `localStorage` (con try/catch: si falla, se muestra de nuevo y listo).

## 10. Teléfono en vertical (decidido)

- Mientras se camina en un **teléfono en vertical**, un aviso **bloqueante** sobre el canvas: "Girá el teléfono para caminar" (copy final del builder), con un ícono de rotación. El joystick y la mirada no responden debajo.
- Igual en Android e iOS. **Sin `screen.orientation.lock()` y sin fullscreen** (decidido).
- **Botones accesibles:** el aviso tapa el canvas, no la barra. "Vista aérea" y "Cerrar" se pueden tocar siempre.
- Al girar a horizontal el aviso desaparece solo, sin tocar nada; volver a vertical lo vuelve a mostrar.
- **Qué es un teléfono** (decisión del diseño, a revisar): `pointer: coarse` y lado menor de la pantalla < 768 px, alineado con el corte mobile de `quality.ts`. Vertical = `(orientation: portrait)`. Tablets y PC no ven el aviso.
- Se puede tocar "Caminar" en vertical: entra al modo y muestra el aviso. No hace falta deshabilitar el botón.

## 11. Colisiones

### 11.1 Qué colisiona

**Decidido:** paredes del edificio, mesas y muro perimetral; puertas transitables; no se sale del lote.

**Decisión del diseño (a revisar)** para completar la lista con lo que hoy está en `layout.ts`:

- Muros del salón como segmentos con el hueco de la puerta principal (x −4,3…−1,7 en z = +5) y los huecos de los 3 vanos de los ventanales del fondo en z = −5 (derivados de `backWindows`; los pilares entre vanos siguen siendo sólidos). El antepecho de 0,1 m no cuenta como obstáculo (se "pisa", como el resto del piso plano).
- Anexo (caja maciza, sin puertas: §5.1), chimenea interior, bloque exterior y aires.
- Mesas con sus sillas (un círculo por mesa redonda que abarque las sillas; un rectángulo por mesa rectangular con sus sillas).
- Postes de la galería, columnas de la pérgola, pilares de la entrada, anillo del fogón, postes de la guirnalda, el maniquí.
- Muro perimetral **y un tramo invisible en la entrada** del frente (x −14,25…−9,75): el usuario no sale a la calle.
- Una caja final `walkable` (interior del lote menos el radio) como red de seguridad: pase lo que pase, la posición se recorta ahí.
- Troncos de árboles: a criterio del builder.
- **Cortinas bajas:** a criterio del builder, con preferencia por que **bloqueen** el paso por los tramos de la galería mientras están bajas (atravesar tela con la cámara a 0,05 m del plano cercano se ve mal). Si bloquean, se actualiza el collider al cambiar el estado de las cortinas.

### 11.2 Cómo

- La persona es un **círculo de radio ~0,25–0,3 m** en xz. La puerta (2,6 m) y el pasillo del anexo (4 m) entran de sobra.
- Al chocar, **se desliza** a lo largo de la pared (se descarta solo la componente que entra), nunca se frena en seco ni rebota.
- Sin túneles: con `dt` acotado y 1,4 m/s, un frame avanza ≤ 7 cm, menos que cualquier espesor de muro del modelo (el más fino es el del lote, 0,2 m). Si el builder sube la velocidad, subdivide el paso.
- **Nunca trabado:** si por un cambio de medidas el spawn o la posición quedan dentro de un collider, se empuja hacia afuera al punto libre más cercano.
- El spawn queda libre de colliders con margen: adentro de la puerta (x = −3,0, z ≈ 4,0–4,2), con la mesa rectangular de la fila x = −3,5 delante (sillas hasta z ≈ 3,36).

## 12. Maniquí (decidido: estático, 1,75 m)

- Figura simple y neutra (cápsulas/cilindros o silueta de pocas caras), **1,75 m**, un material liso que no compita con la escena. Sin animación.
- Ubicación a criterio del builder, con estas condiciones (decisión del diseño, a revisar): visible desde el spawn en los primeros segundos, junto a algo cuya escala conozca la gente (una mesa, la puerta o la chimenea), sin tapar el camino principal, y con collider.
- Visible también en la vista aérea (decisión del diseño, a revisar): da escala desde arriba y no cuesta casi nada. Si el usuario prefiere verlo solo al caminar, se cuelga de un grupo que el modo muestra y oculta.
- Entra en el presupuesto de draw calls existente (`< 150` en la vista Afuera): idealmente se fusiona con el resto por `mergeByMaterial`.

## 13. Rendimiento: costo cero para quien no camina

- **Bundle inicial:** el overlay se importa estático (§7.3). Lo que se agregue en React (botón, joystick, aviso, ayuda, velo) tiene que ser chico, o el joystick y el aviso se bajan con `import()` al tocar "Caminar" (a criterio del builder). Nada de librerías de joystick pesadas.
- **Calidad de render (decisión del diseño, a revisar):** el modo caminar conserva el nivel que ya eligió `pickQuality()`. Al entrar no se sube detalle, sombras ni pixel ratio. Es coherente con el costo cero.
- **Chunk del recorrido:** la lógica de caminar vive en `src/tour/` y llega con el chunk de la escena. Es poco código; si el builder quiere, el controlador de caminar se puede cargar con `import()` al entrar.
- **En vista aérea:** sin listeners de teclado/puntero nuevos, sin rAF, sin geometría extra salvo el maniquí. El test "no deja un loop de requestAnimationFrame" sigue pasando sin cambios.
- **Caminando quieto:** cero frames, igual que la vista aérea quieta.

## 14. Testing

**Unit (Vitest + jsdom):**

- Colliders de Barbato's (puros, desde `layout.ts`):
  - el hueco de la puerta principal es transitable y el resto del muro del frente no;
  - los 3 vanos de los ventanales del fondo son transitables y los pilares entre ellos no; se puede ir del salón a la galería sin pasar por el frente;
  - el anexo no es transitable (no hay hueco en sus paredes);
  - el lote es cerrado: no hay camino a x > 19, x < −19, z < −42,35 ni z > 17,65, **incluida la entrada**;
  - el spawn está libre, adentro del salón, a 1,65 m, mirando hacia −z;
  - hay camino de la puerta al fogón rodeando el salón (p. ej. un recorrido de puntos de prueba que no choca);
  - al cambiar una medida (p. ej. `frontDoor.fromLeft`), el hueco y el spawn se mueven con la puerta.
- Paso de movimiento: velocidad 1,4 m/s; desliza contra una pared en diagonal; con `dt` enorme no atraviesa; desde adentro de un collider sale hacia afuera.
- Visor (`viewer.test.ts`, deps falsas): entrar guarda la pose y deshabilita `OrbitControls`; salir restaura la pose exacta; un resize con cambio de aspecto caminando no aplica `"out"`; sin entrada no hay rAF; con entrada hay un solo rAF y se corta al soltar; `dispose()` caminando suelta todo (listeners, pointer lock, rAF).
- Overlay (`TourOverlay.test.tsx`, controlador falso): el botón solo aparece con `canWalk`; "Caminar" ↔ "Vista aérea" con `aria-pressed`; orden nuevo de la barra; Afuera/Adentro caminando salen del modo; con `matchMedia` de teléfono vertical aparece el aviso y los botones siguen respondiendo; la ayuda se cierra sola (timers falsos) y no vuelve con el flag guardado; con reduced motion no hay fundido; Escape que solo suelta el pointer lock no cierra; Reintentar vuelve a aérea.

**E2E (Playwright):**

- En `mobile-chrome` (Pixel 7 vertical): tocar "Caminar" → aparece el aviso de girar; `page.setViewportSize` a horizontal → el aviso se va y el joystick está visible; "Vista aérea" vuelve y `canvas[data-draw-calls]` sigue `< 150` en Afuera.
- Arrastrar el joystick mueve la cámara (el builder expone algo verificable sin píxeles, en la línea de `data-draw-calls`, p. ej. la posición redondeada en un `data-*` del canvas solo para tests, o la deja fuera si no hace falta).
- PC: hace falta un proyecto o un `test.use` de escritorio (hoy solo existe `mobile-chrome`). WASD mueve; el pointer lock en headless puede no estar disponible, así que el test cubre el fallback de arrastre.
- `reducedMotion: "reduce"`: entrar y salir funcionan, sin fundido.
- Los tests de carga diferida y sin WebGL siguen pasando sin cambios.

**Build:** `npm run build` siempre (toca `'use client'`).

## 15. Qué queda a criterio del builder

- Ubicación exacta del maniquí (§12) y su forma.
- ~~Si el modelo de los ventanales del fondo necesita un ajuste visual (p. ej. el antepecho de 0,1 m) para que cruzarlos se vea creíble (§5).~~ Ya no queda a criterio del builder:
  - **Decidido (usuario, 2026-10-24):** los 3 ventanales del fondo se tienen que ver **abiertos**, para que al cruzarlos caminando no se atraviese vidrio ni cuadrícula.
  - **Decisión del diseño (a revisar):** cada vano queda abierto en todo su ancho (sin vidrio, parantes ni marco; el muro lleva una muesca por vano como la puerta del frente) y el antepecho de 0,1 m pasa a umbral a nivel del piso (dintel a la misma altura, 2,9 m). El ancho dibujado y el hueco de los colliders salen los dos de `backWindows` (sin números duplicados). Sin materiales nuevos. Ver Task 4 del plan.
- Representación de los colliders (segmentos, cajas, círculos, o una grilla) y radio del jugador, mientras cumpla §11.
- Implementación del joystick: propio con Pointer Events (preferido por peso) o una librería chica con versión exacta; tamaño, zona muerta, si es fijo o aparece donde se apoya el dedo.
- Forma exacta del contrato `TourController` / `TourScene.walk`.
- Sensibilidad de la mirada, límite de `pitch`, FOV en modo caminar (mientras no cambie durante el modo).
- Duración del fundido (corta) y cómo se pinta.
- Copy final de la ayuda de primera vez, del aviso de girar y del texto de ayuda de abajo, en el tono de los textos actuales ("arrastrá", "pellizcá").
- Si las flechas también mueven, y si Shift corre (si corre, el paso con colisiones se subdivide).
- Si los troncos colisionan y si las cortinas bajas bloquean (§11.1).
- Si el código de caminar se carga con `import()` al entrar.
- Granularidad de commits (convencionales, sin atribución de IA).

## 16. Decisiones del diseño (a revisar)

1. `TourScene.walk` opcional con spawn, altura de ojos, colliders y caja `walkable`; el motor camina, la escena aporta datos.
2. Colliders derivados de `layout.ts` en un módulo puro (el merge de geometrías impide usar los meshes).
3. Salir restaura la pose exacta, salvo `"out"` sin tocar con el aspecto cambiado, que se recalcula.
4. Afuera/Adentro salen del modo caminar; Sin techo y cortinas siguen andando; el botón nuevo va antes de Cerrar.
5. Fundido en CSS sobre el canvas; corte directo con reduced motion.
6. rAF solo con entrada activa; `dt` acotado.
7. Fallback de mirada por arrastre si no hay pointer lock; Escape que suelta el lock no cierra el visor.
8. "Teléfono" = `pointer: coarse` y lado menor < 768 px; el aviso tapa el canvas, no la barra.
9. Ayuda de primera vez recordada en `localStorage` con try/catch.
10. Tramo invisible que cierra la entrada del lote; caja `walkable` como red de seguridad.
11. Maniquí visible también en vista aérea, con collider.
12. El anexo de piedra queda sólido y no transitable en este cambio (sus puertas reales no se conocen, §5.1).
13. Selección de controles por `pointer: coarse` (§9.3).
14. Calidad de render sin cambios al caminar (§13).

## 17. Pregunta abierta

No bloquea la entrega:

- Medidas láser: siguen sin fecha; las colisiones se mueven solas con `dimensions.ts`.

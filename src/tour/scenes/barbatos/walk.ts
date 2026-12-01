import type { Bounds2D, Collider2D, WalkConfig } from "@/tour/types";
import { KITCHEN_FIXTURES, type BarbatosLayout, type Box3D, type Segment } from "./layout";

// Huellas en planta de lo que construyen los elementos (cada una copia el tamaño del mesh que cubre).
const ROUND_TABLE_R = 1.45; // tables.ts: sillas a 1,15 del centro + medio asiento (0,42) y respaldo
const RECT_TABLE = { hw: 1.0, hd: 0.98 }; // tables.ts: tapa de 2,0 m; sillas a ±0,75 con respaldo hasta 0,97
const PERGOLA_COLUMN = { w: 0.75, d: 0.15 }; // pergola.ts: 8 listones de 0,05 cada 0,09 (0,68), de 0,1 de fondo
const GALLERY_POST = 0.12; // gallery.ts: postes de 0,12 × 0,12
const ENTRANCE_PILLAR = 0.55; // park.ts: PILLAR.size
const GARLAND_POLE_R = 0.08; // garland.ts: POLE_RADIUS 0,05 con margen
const TRUNK_R = 0.2; // vegetation.ts: troncos (0,06–0,11) con margen para el follaje bajo; álamos, sauces, plantines, photinia
const ENTREPISO_POST = 0.1; // elements/entrepiso.ts: postes de acero de 0,1 × 0,1
const SPAWN_INSET = 0.6; // del spawn a la cara interior del muro del frente
const KITCHEN_DOOR_LEAF = { length: 0.78, thickness: 0.1 }; // south-wall.ts: hoja abierta de la puerta de la cocina
const CURTAIN_DEPTH = 0.1; // gallery-curtains.ts: paño de lona colgado sobre `curtains.z` / `curtains.end.x`

const EYE_HEIGHT = 1.65;
const RADIUS = 0.25;
const SPEED = 1.4;

const box = (x0: number, x1: number, z0: number, z1: number): Collider2D => ({ kind: "box", x0, x1, z0, z1 });
const centered = (x: number, z: number, w: number, d: number) => box(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
const circle = (x: number, z: number, r: number): Collider2D => ({ kind: "circle", x, z, r });

/** Colliders, spawn y caja caminable de Barbato's, derivados del layout (sin three). */
export function computeWalk(l: BarbatosLayout): WalkConfig {
  const { hx, hz, wallThickness: T } = l.hall;
  const pt = l.plinth.thickness;
  // muros del salón: de la cara interior a la cara exterior del zócalo
  const frontZ0 = hz - T, frontZ1 = hz - T + pt;
  const runs = (segments: Segment[], z0: number, z1: number) => segments.map((s) => box(s.x0, s.x1, z0, z1));
  // hastial −x: entero salvo la puerta de la cocina y el hueco del pasillo, que se cruzan a pie
  const so = l.south;
  const gableGaps = [so.kitchenDoor, so.corridor].sort((p, q) => p.z0 - q.z0);
  const gableRuns: Collider2D[] = [];
  let zPrev = -frontZ1;
  for (const g of gableGaps) {
    gableRuns.push(box(-(hx - T + pt), -(hx - T), zPrev, g.z0));
    zPrev = g.z1;
  }
  gableRuns.push(box(-(hx - T + pt), -(hx - T), zPrev, frontZ1));
  const hallWalls = [
    ...runs(l.plinth.front, frontZ0, frontZ1),
    ...runs(l.plinth.back, -frontZ1, -frontZ0),
    box(hx - T, hx - T + pt, -frontZ1, frontZ1), // hastial +x entero
    ...gableRuns,
  ];

  const c = l.chimney;
  const s = c.stack;
  const g = l.gallery;
  const lt = l.lot;
  const lw = lt.wallThickness;
  const hw = lt.halfWidth;
  // anexo: muros de piedra con los tabiques de la cocina y el pasillo; sanitarios y vestíbulo, macizos
  const k = l.kitchen;
  const plan = (b: Box3D | Bounds2D) => box(b.x0, b.x1, b.z0, b.z1);
  const kitchenColliders: Collider2D[] = [
    ...Object.values(k.walls),
    ...Object.values(k.partitions),
    k.corridorDoor,
    ...k.blocked,
    ...KITCHEN_FIXTURES.map((n) => k.fixtures[n]),
  ].map(plan);
  // hoja abierta de la puerta de la cocina (south-wall.ts): perpendicular al hastial, pegada a la jamba +z
  kitchenColliders.push(box(-hx - KITCHEN_DOOR_LEAF.length, -hx + 0.03, so.kitchenDoor.z1 - 0.09 - KITCHEN_DOOR_LEAF.thickness / 2, so.kitchenDoor.z1 - 0.09 + KITCHEN_DOOR_LEAF.thickness / 2));
  const boxes: Collider2D[] = [
    // hastial sur: barra (con el vuelo de la tapa), columna acanalada y postes del entrepiso; el paso detrás de la
    // barra (hacia la puerta de la cocina) queda libre por su extremo +z
    box(so.bar.x0, so.bar.x1 + so.bar.topOverhang, so.bar.z0, so.bar.z1),
    box(so.column.x0, so.column.x1, so.column.z0, so.column.z1),
    ...so.entrepiso.posts.map((p) => centered(p.x, p.z, ENTREPISO_POST, ENTREPISO_POST)),
    ...kitchenColliders,
    centered(c.x, 0, c.depth, c.width), // chimenea interior
    centered(s.x, 0, s.depth, s.width), // bloque exterior
    ...l.acUnits.pads.map((p) => centered(p.x, p.z, p.w, p.d)),
    ...l.pergola.columnsX.map((x) => centered(x, l.pergola.z, PERGOLA_COLUMN.w, PERGOLA_COLUMN.d)),
    ...g.postsX.map((x) => centered(x, g.zPosts, GALLERY_POST, GALLERY_POST)),
    ...[lt.entrance.x0 - ENTRANCE_PILLAR / 2, lt.entrance.x1 + ENTRANCE_PILLAR / 2].map((x) =>
      centered(x, lt.zFront, ENTRANCE_PILLAR, ENTRANCE_PILLAR),
    ),
    // muros del lote (como park.ts) y un tramo invisible que cierra la entrada
    box(-hw - lw / 2, hw + lw / 2, lt.zBack - lw / 2, lt.zBack + lw / 2),
    box(-hw - lw / 2, -hw + lw / 2, lt.zBack, lt.zFront),
    box(hw - lw / 2, hw + lw / 2, lt.zBack, lt.zFront),
    ...runs(lt.frontSegments, lt.zFront - lw / 2, lt.zFront + lw / 2),
    box(lt.entrance.x0, lt.entrance.x1, lt.zFront - lw / 2, lt.zFront + lw / 2),
  ];

  const v = l.vegetation;
  const trunks = [...v.poplars, ...v.willows, ...v.tallSaplings, ...v.saplings, v.photinia];
  const circles: Collider2D[] = [
    circle(l.firePit.x, l.firePit.z, l.firePit.ringRadius),
    ...l.park.garland.poles.map((p) => circle(p.x, p.z, GARLAND_POLE_R)),
    circle(l.mannequin.x, l.mannequin.z, l.mannequin.radius),
    ...trunks.map((p) => circle(p.x, p.z, TRUNK_R)),
  ];

  const furnitureColliders = l.tables.map((t) =>
    t.kind === "round" ? circle(t.x, t.z, ROUND_TABLE_R) : centered(t.x, t.z, 2 * RECT_TABLE.hw, 2 * RECT_TABLE.hd),
  );

  const cu = g.curtains;
  const curtainColliders: Collider2D[] = [
    box(-hx, hx, cu.z - CURTAIN_DEPTH / 2, cu.z + CURTAIN_DEPTH / 2),
    box(cu.end.x - CURTAIN_DEPTH / 2, cu.end.x + CURTAIN_DEPTH / 2, cu.z, g.zInner),
  ];

  const walkable: Bounds2D = {
    x0: -hw + lw / 2 + RADIUS,
    x1: hw - lw / 2 - RADIUS,
    z0: lt.zBack + lw / 2 + RADIUS,
    z1: lt.zFront - lw / 2 - RADIUS,
  };

  return {
    spawn: { x: l.frontDoor.x, z: hz - T - SPAWN_INSET, yaw: 0 },
    eyeHeight: EYE_HEIGHT,
    radius: RADIUS,
    speed: SPEED,
    colliders: [...hallWalls, ...boxes, ...circles],
    curtainColliders,
    furnitureColliders,
    walkable,
  };
}

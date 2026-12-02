import * as THREE from "three";
import { TreeKit } from "@/tour/engine/procedural-trees/builder";
import { createTreeMaterials } from "@/tour/engine/procedural-trees/materials";
import { rng } from "@/tour/engine/textures";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { TREE_DETAIL } from "./trees/common";
import { flax } from "./trees/flax";
import { parkTrees, PLAN, poplarFootprint } from "./trees/plan";

export { poplarFootprint };
import { plantStand } from "./trees/stand";

const PHORMIUM = { min: 1.4, max: 2.2, seed: 11, width: 0.8, reach: 0.5, blade: 0.11, variegated: [0] as readonly number[] }; // índices variegados (verde/amarillo)
const SEED = 23;

/** Huella en planta de una copa: elipse de semiejes `rx`, `rz`; `radius` es el círculo conservador (el mayor). */
export type Crown = { x: number; z: number; rx: number; rz: number; radius: number; kind: "poplar" | "wallRow" | "other" };
const circle = (x: number, z: number, r: number): Crown => ({ x, z, rx: r, rz: r, radius: r, kind: "other" });

/** Huella de cada copa dentro del lote, para chequear despejes: lo que el layout reserva para cada árbol. La copa real
 * (ez-tree, plan.ts) se ajusta a ella; vegetation.test.ts lo verifica contra el radio medido de cada variante. */
export function treeCrowns(l: BarbatosLayout): Crown[] {
  const v = l.vegetation;
  return [
    ...v.saplings.map((s) => circle(s.x, s.z, s.height * PLAN.sapling.crownRadius)),
    ...v.tallSaplings.map((t) => circle(t.x, t.z, t.radius)),
    ...v.wallRow.map((w): Crown => ({ ...circle(w.x, w.z, w.radius * PLAN.wallRow.reach), kind: "wallRow" })),
    ...v.poplars.map((p): Crown => {
      const { rx, rz } = poplarFootprint(l, p.z);
      return { x: p.x, z: p.z, rx, rz, radius: Math.max(rx, rz), kind: "poplar" };
    }),
    ...v.phormiums.map((p) => circle(p.x, p.z, PHORMIUM.width / 2)),
    ...v.willows.map((w) => circle(w.x, w.z, PLAN.willow.footprint)),
    circle(v.photinia.x, v.photinia.z, PLAN.photinia.footprint),
  ];
}

// Vegetación del parque. Los árboles (álamos, plantines, árboles jóvenes, sauces, fotinia) son ez-tree generados fuera
// de línea (scripts/trees) y cargados como GLB después del montaje: el grupo nace vacío de ellos y `whenLoaded` avisa al
// visor cuando llegan (trees/stand.ts). Los formios siguen siendo procedurales y se arman en el acto: 1 draw call.
// Cada lugar sale del layout; fuera del muro solo hay la línea de árboles de los vecinos (backdrop.ts).
export const vegetation: SceneElement<BarbatosLayout> = {
  id: "vegetation",
  build({ layout: l, tier }) {
    const d = TREE_DETAIL[tier];
    const R = rng(SEED);
    const kit = new TreeKit();
    // formios: alto y giro propios por planta; el primero es variegado (verde con centro crema), el resto bronce
    const F = rng(PHORMIUM.seed);
    l.vegetation.phormiums.forEach((f, i) => {
      const height = PHORMIUM.min + F() * (PHORMIUM.max - PHORMIUM.min);
      flax(kit, R, d, { x: f.x, z: f.z, height, variegated: PHORMIUM.variegated.includes(i), reach: PHORMIUM.reach, width: PHORMIUM.blade, yaw: i * 2.1 });
    });

    const g = new THREE.Group();
    const foliage = new THREE.Mesh(kit.foliage.geometry(), createTreeMaterials().foliage);
    foliage.name = "foliage";
    if (!d.leafShadows) foliage.userData.noShadow = true;
    g.add(foliage);
    plantStand(g, parkTrees(l, tier), tier, { shadows: true, leafShadows: d.leafShadows });
    return g;
  },
};

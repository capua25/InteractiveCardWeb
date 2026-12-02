import * as THREE from "three";
import { TreeKit } from "@/tour/engine/procedural-trees/builder";
import { createVolumeMaterials } from "@/tour/engine/procedural-trees/foliage-material";
import { createTreeMaterials } from "@/tour/engine/procedural-trees/materials";
import { rng } from "@/tour/engine/textures";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { TREE_DETAIL } from "./trees/common";
import { flax } from "./trees/flax";
import { photinia } from "./trees/photinia";
import { column } from "./trees/poplar";
import { willow } from "./trees/willow";
import { youngTree } from "./trees/young";

// álamos contra el muro −x: columnas anchas que se tocan con las vecinas (cortina continua, como en las fotos). El
// jitter de ancho es chico para que el follaje no pase el muro; el de alto da la silueta despareja.
const POPLAR = {
  footprint: { x: 1.0, alongWall: 1.3, backWallGap: 0.5 }, // huella elíptica real del follaje (semiejes, m)
  lift: 0.3, seed: 5, heightJitter: 0.15, trunkRadius: 0.07, limbs: 20,
};
// fila del muro del fondo: columnas finas; la huella del follaje es `reach`·radio del layout
const WALL_ROW = { reach: 1.26, trunkRadius: 0.04, limbs: 12 };
const SAPLING = { trunkRadius: 0.06, crownRadius: 0.22, limbs: 9, startFrac: 1 / 3, leaf: 0.2 };
const TALL = { trunkRadius: 0.075, limbs: 10, startFrac: 0.4, twigs: 3, leaf: 0.4 };
const WILLOW = { trunkRadius: 0.11, trunkHeight: 1.2, crownY: 2.6, reach: 1, hangTo: 0.5, skirt: { scale: 0.7 } };
const PHOTINIA = { stems: 5, stemRadius: 0.05, crownRadius: 1.3, tipSpread: 0.8, foliageFrom: 0.3, leaf: 0.26, sprays: 120 }; // foliageFrom: fracción del alto
const PHORMIUM = { min: 1.4, max: 2.2, seed: 11, width: 0.8, reach: 0.5, blade: 0.11, variegated: [0] as readonly number[] }; // índices variegados (verde/amarillo)
const SEED = 23;

/** Huella en planta de una copa: elipse de semiejes `rx`, `rz`; `radius` es el círculo conservador (el mayor). */
export type Crown = { x: number; z: number; rx: number; rz: number; radius: number; kind: "poplar" | "wallRow" | "other" };
const circle = (x: number, z: number, r: number): Crown => ({ x, z, rx: r, rz: r, radius: r, kind: "other" });

/** Huella elíptica de un álamo: hasta 1.3 m a lo largo del muro (menos el último, que no se mete en el muro del
 * fondo) y 1 m de ancho. `column` confina toda su geometría a ella. */
export function poplarFootprint(l: BarbatosLayout, z: number): { rx: number; rz: number } {
  const f = POPLAR.footprint;
  return { rx: f.x, rz: Math.min(f.alongWall, z - l.lot.zBack - f.backWallGap) };
}

/** Huella de cada copa dentro del lote, para chequear despejes. Álamos y fila del fondo son exactas (su geometría
 * nunca sale de la elipse); el resto son radios de diseño. */
export function treeCrowns(l: BarbatosLayout): Crown[] {
  const v = l.vegetation;
  return [
    ...v.saplings.map((s) => circle(s.x, s.z, s.height * SAPLING.crownRadius)),
    ...v.tallSaplings.map((t) => circle(t.x, t.z, t.radius)),
    ...v.wallRow.map((w): Crown => ({ ...circle(w.x, w.z, w.radius * WALL_ROW.reach), kind: "wallRow" })),
    ...v.poplars.map((p): Crown => {
      const { rx, rz } = poplarFootprint(l, p.z);
      return { x: p.x, z: p.z, rx, rz, radius: Math.max(rx, rz), kind: "poplar" };
    }),
    ...v.phormiums.map((p) => circle(p.x, p.z, PHORMIUM.width / 2)),
    ...v.willows.map((w) => circle(w.x, w.z, WILLOW.skirt.scale * 2.2)),
    circle(v.photinia.x, v.photinia.z, PHOTINIA.crownRadius),
  ];
}

// Vegetación del parque en 3D procedural (sin tarjetas ni texturas): ramas y troncos ahusados en un mesh y hojas
// (racimos de hojas plegadas, sauces con hebras colgantes, formios con hojas en cinta) en otro: 2 draw calls en
// todos los niveles. Cada especie vive en ./trees; acá solo se colocan según el layout. Fuera del muro no hay árboles.
export const vegetation: SceneElement<BarbatosLayout> = {
  id: "vegetation",
  build({ layout: l, tier }) {
    const d = TREE_DETAIL[tier];
    const v = l.vegetation;
    const R = rng(SEED);
    const kit = new TreeKit();

    for (const s of v.saplings) {
      youngTree(kit, R, d, { x: s.x, z: s.z, height: s.height, radius: s.height * SAPLING.crownRadius, trunkRadius: SAPLING.trunkRadius * 0.75, limbs: SAPLING.limbs, startFrac: SAPLING.startFrac, twigs: 0, leaf: SAPLING.leaf });
    }
    for (const t of v.tallSaplings) {
      youngTree(kit, R, d, { x: t.x, z: t.z, height: t.height, radius: t.radius, trunkRadius: TALL.trunkRadius, limbs: TALL.limbs, startFrac: TALL.startFrac, twigs: TALL.twigs, leaf: TALL.leaf });
    }
    for (const w of v.wallRow) {
      const r = w.radius * WALL_ROW.reach;
      column(kit, R, d, { x: w.x, z: w.z, top: POPLAR.lift + w.height, rx: r, rz: r, limbs: WALL_ROW.limbs, trunkRadius: WALL_ROW.trunkRadius });
    }
    const J = rng(POPLAR.seed);
    for (const p of v.poplars) {
      const h = p.height * (1 - POPLAR.heightJitter + 2 * POPLAR.heightJitter * J());
      const { rx, rz } = poplarFootprint(l, p.z);
      column(kit, R, d, { x: p.x, z: p.z, top: POPLAR.lift + h, rx, rz, limbs: POPLAR.limbs, trunkRadius: POPLAR.trunkRadius });
    }
    for (const t of v.willows) {
      willow(kit, R, d, { x: t.x, z: t.z, trunkRadius: WILLOW.trunkRadius, trunkHeight: WILLOW.trunkHeight, crownY: WILLOW.crownY, reach: WILLOW.reach, hangTo: WILLOW.hangTo, footprint: WILLOW.skirt.scale * 2.2 });
    }
    const ph = v.photinia;
    photinia(kit, R, d, { x: ph.x, z: ph.z, height: ph.height, stems: PHOTINIA.stems, stemRadius: PHOTINIA.stemRadius, tipSpread: PHOTINIA.tipSpread, foliageFrom: PHOTINIA.foliageFrom, footprint: PHOTINIA.crownRadius, leaf: PHOTINIA.leaf, sprays: PHOTINIA.sprays });

    // formios: alto y giro propios por planta; el primero es variegado (verde con centro crema), el resto bronce
    const F = rng(PHORMIUM.seed);
    v.phormiums.forEach((f, i) => {
      const height = PHORMIUM.min + F() * (PHORMIUM.max - PHORMIUM.min);
      flax(kit, R, d, { x: f.x, z: f.z, height, variegated: PHORMIUM.variegated.includes(i), reach: PHORMIUM.reach, width: PHORMIUM.blade, yaw: i * 2.1 });
    });

    const mats = createTreeMaterials();
    const foliage = new THREE.Mesh(kit.foliage.geometry(), mats.foliage);
    if (!d.leafShadows) foliage.userData.noShadow = true; // en low las hojas no proyectan ni reciben sombra (barato y casi invisible)
    const g = new THREE.Group();
    const bark = new THREE.Mesh(kit.bark.geometry(), mats.bark);
    bark.name = "bark";
    foliage.name = "foliage";
    g.add(bark, foliage);
    // volumetric crowns (poplar, willow): lumpy clumps in one mesh and small leaves as one InstancedMesh
    const vol = createVolumeMaterials(tier !== "low");
    const clumps = new THREE.Mesh(kit.clumps.geometry(), vol.clumps);
    clumps.name = "clumps";
    g.add(clumps);
    if (kit.leaves.count > 0) {
      const leaves = kit.leaves.mesh(vol.leaves);
      leaves.name = "leaves";
      leaves.userData.noShadow = true; // tiny leaves: no shadow casting or receiving (cheap; the clumps carry the shading)
      g.add(leaves);
    }
    return g;
  },
};

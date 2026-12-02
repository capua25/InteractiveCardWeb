import * as THREE from "three";
import type { Primitives } from "@/tour/engine/primitives";
import type { QualityTier } from "@/tour/types";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const FLANGE = 0.012;

// Viga de chapa en I (alma + dos alas) a lo largo de x, con placas de cabeza que cierran los extremos; en high lleva
// además rigidizadores cada ~1 m. `y` es el centro de la sección y `h` su alto.
function ibeam(P: Primitives, tier: QualityTier, x0: number, x1: number, y: number, z: number, h: number, w: number): THREE.Group {
  const g = new THREE.Group();
  g.name = "pergola-beam";
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  g.add(P.box(len, h - 2 * FLANGE, 0.014, "metal", [cx, y, z])); // alma
  for (const dy of [-1, 1]) g.add(P.box(len, FLANGE, w, "metal", [cx, y + (dy * (h - FLANGE)) / 2, z])); // alas
  for (const x of [x0 + 0.007, x1 - 0.007]) g.add(P.box(0.014, h, w, "metal", [x, y, z])); // placas de cabeza
  if (tier === "high") {
    for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.0) for (const s of [-1, 1]) g.add(P.box(0.012, h - 2 * FLANGE, w / 2 - 0.01, "metal", [x, y, z + (s * (w / 4 + 0.005))]));
  }
  return g;
}

// Pérgola del frente: columnas de 8 listones, dos vigas paralelas al frente y lamas que corren hacia el muro. En medium y
// high las vigas son perfiles en I con placas de cabeza, cada columna lleva placa de base y de remate, y cada encuentro
// de viga y columna una chapa con bulones (en high, anclajes y mortero de nivelación bajo la base).
export const pergola: SceneElement<BarbatosLayout> = {
  id: "pergola",
  build({ layout: l, primitives: P, tier }) {
    const { hz } = l.hall;
    const { z: pz, height: ph, columnsX } = l.pergola;
    const midX = (columnsX[0] + columnsX[columnsX.length - 1]) / 2;
    const span = columnsX[columnsX.length - 1] - columnsX[0];
    const beamLength = span + 0.8;
    const g = new THREE.Group();
    for (const cx of columnsX) {
      for (let k = 0; k < 8; k++) g.add(P.box(0.05, ph, 0.1, "metal", [cx + (k - 3.5) * 0.09, ph / 2, pz]));
    }
    if (tier === "low") {
      g.add(P.box(beamLength, 0.2, 0.12, "metal", [midX, ph + 0.1, hz + 0.15]));
      g.add(P.box(beamLength, 0.2, 0.12, "metal", [midX, ph + 0.1, pz]));
    } else {
      for (const z of [hz + 0.15, pz]) g.add(ibeam(P, tier, midX - beamLength / 2, midX + beamLength / 2, ph + 0.1, z, 0.2, 0.12));
      for (const cx of columnsX) {
        g.add(P.box(0.8, 0.014, 0.2, "metal", [cx, 0.007 + (tier === "high" ? 0.02 : 0), pz])); // placa de base
        g.add(P.box(0.76, 0.02, 0.15, "metal", [cx, ph + 0.01, pz])); // remate bajo la viga
        // encuentro columna-viga: chapa a cada lado con bulones
        for (const s of [-1, 1]) {
          const plate = P.box(0.012, 0.26, 0.3, "metal", [cx + s * 0.385, ph + 0.1, pz]);
          plate.name = "pergola-joint";
          g.add(plate);
          for (const dz of tier === "high" ? [-0.09, 0.09] : [0]) {
            for (const dy of [-0.07, 0.07]) {
              const bolt = P.box(0.02, 0.026, 0.026, "metal", [cx + s * 0.397, ph + 0.1 + dy, pz + dz]);
              bolt.name = "pergola-bolt";
              g.add(bolt);
            }
          }
        }
        if (tier === "high") {
          g.add(P.box(0.86, 0.02, 0.26, "cement", [cx, 0.01, pz], { noShadow: true })); // mortero de nivelación
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(P.cyl(0.012, 0.025, "metal", [cx + sx * 0.36, 0.0265 + 0.0125, pz + sz * 0.075], 6)); // anclajes
        }
      }
    }
    const lamaZ0 = hz + 0.1;
    const lamaZ1 = pz + 0.1;
    const count = Math.floor(beamLength / 0.12) + 1;
    const x0 = midX - ((count - 1) * 0.12) / 2;
    for (let k = 0; k < count; k++) g.add(P.box(0.03, 0.1, lamaZ1 - lamaZ0, "metal", [x0 + k * 0.12, ph + 0.25, (lamaZ0 + lamaZ1) / 2]));
    return g;
  },
};

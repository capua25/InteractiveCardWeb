import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { offsetUV } from "./parts";

// Cantoneras del salón: en medium y high las cuatro esquinas verticales de los muros llevan un guardacanto a 45°
// (la arista viva queda achaflanada) con la misma textura del revoque. Sin nada en low.
export const corners: SceneElement<BarbatosLayout> = {
  id: "corners",
  build({ layout: l, primitives: P, tier }) {
    const g = new THREE.Group();
    if (tier === "low") return g;
    const { hx, hz, wallHeight: WH } = l.hall;
    const w = 0.06; // lado del guardacanto: girado 45° su arista queda 2 cm fuera del muro y tiene la textura del revoque
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bead = P.box(w, WH, w, "plaster", [sx * (hx - 0.02), WH / 2, sz * (hz - 0.02)], { ry: Math.PI / 4 });
        offsetUV(bead, 0.37, 0.2); // una zona representativa del revoque (no la esquina del tile)
        bead.name = "corner-bead";
        g.add(bead);
      }
    }
    return g;
  },
};

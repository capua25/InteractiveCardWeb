import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { slopePlanes } from "./slopes";

// Cerchas metálicas: pares inclinados bajo cada faldón, tirante y pendolón. Quedan visibles con "Sin techo".
export const trusses: SceneElement<BarbatosLayout> = {
  id: "trusses",
  build({ layout: l, primitives: P, tier }) {
    const { hz, wallHeight: WH, ridgeHeight: RH, wallThickness: T, slopeLen } = l.hall;
    const g = new THREE.Group();
    for (const { rx, normal, center } of slopePlanes(l.hall)) {
      for (const x of l.trussesX) {
        const b = P.box(0.14, 0.22, slopeLen - 0.4, "metal", [0, 0, 0], { rx });
        b.position.copy(center).addScaledVector(normal, -0.42);
        b.position.x = x;
        g.add(b);
      }
    }
    const kingPost = RH - WH - 0.6;
    for (const x of l.trussesX) {
      g.add(P.box(0.14, 0.2, 2 * hz - 2 * T, "metal", [x, WH - 0.1, 0]));
      g.add(P.box(0.14, kingPost, 0.14, "metal", [x, WH + kingPost / 2, 0]));
    }
    if (tier !== "low") {
      // cartelas de chapa a ambos lados de cada cercha: encuentro del par con el tirante (a cada lado), pie y punta del
      // pendolón. En high llevan dos bulones cada una.
      const plates: [number, number][] = [
        [WH - 0.15, -(hz - T - 0.25)],
        [WH - 0.15, hz - T - 0.25],
        [WH + 0.2, 0],
        [WH + kingPost - 0.05, 0],
      ];
      for (const x of l.trussesX) {
        for (const [y, z] of plates) {
          for (const side of [-1, 1]) {
            g.add(P.box(0.012, 0.3, 0.3, "metal", [x + side * 0.077, y, z]));
            if (tier === "high") for (const dz of [-0.07, 0.07]) g.add(P.box(0.02, 0.025, 0.025, "metal", [x + side * 0.09, y, z + dz]));
          }
        }
      }
    }
    return g;
  },
};

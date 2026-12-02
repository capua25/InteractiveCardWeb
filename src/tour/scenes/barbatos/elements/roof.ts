import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { roofSheet } from "./roof-sheet";
import { slopePlanes } from "./slopes";

// Dos faldones de chapa (vuelan lo que diga `roof` en hastiales y aleros) + cielorraso. En medium y high la chapa es
// acanalada y lleva remate de cumbrera, tabica de alero y rastreles claros en los hastiales (foto 01).
export const roof: SceneElement<BarbatosLayout> = {
  id: "roof",
  group: "roof",
  build({ layout: l, primitives: P, materials, tier }) {
    const { hx, wallThickness: T, slopeLen } = l.hall;
    const { gableOverhang, eaveOverhang } = l.roof;
    const g = new THREE.Group();
    const width = 2 * hx + 2 * gableOverhang;
    const length = slopeLen + 2 * eaveOverhang;
    for (const { sz, rx, normal, center } of slopePlanes(l.hall)) {
      // todo lo del faldón cuelga de un grupo girado: z local = a lo largo de la pendiente (el alero queda en sz * length / 2)
      const slope = new THREE.Group();
      slope.rotation.x = rx;
      slope.position.copy(center).addScaledVector(normal, 0.12).add(new THREE.Vector3(0, 0, sz * 0.12));
      slope.add(roofSheet(P, materials, tier, width, length));
      if (tier !== "low") {
        // tabica de chapa en el alero y cubrejunta de la cumbrera (a ambos lados queda un Λ continuo)
        slope.add(P.box(width, 0.12, 0.025, "metal", [0, -0.06, (sz * length) / 2]));
        slope.add(P.box(width, 0.03, 0.3, "roof", [0, 0.05, -sz * (slopeLen / 2 - 0.15)]));
        // rastreles claros en los dos hastiales, colgando del borde de la chapa
        for (const sx of [-1, 1]) slope.add(P.box(0.03, 0.16, length, "trim", [sx * (width / 2 + 0.015), -0.05, 0]));
      }
      g.add(slope);
      const ceil = P.box(2 * hx - 2 * T, 0.04, slopeLen - 0.15, "ceiling", [0, 0, 0], { rx });
      ceil.position.copy(center).addScaledVector(normal, -0.22);
      g.add(ceil);
    }
    return g;
  },
};

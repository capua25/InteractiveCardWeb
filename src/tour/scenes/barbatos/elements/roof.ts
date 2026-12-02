import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { eaveGutters } from "./gutters";
import { roofSheet } from "./roof-sheet";
import { slopePlanes } from "./slopes";

// Dos faldones de chapa (vuelan lo que diga `roof` en hastiales y aleros) + cielorraso. En medium y high la chapa es
// acanalada y lleva cumbrera (cubrejunta y caballete redondo), tabica de alero de 4 cm de espesor, rastreles claros en los
// hastiales (foto 01), y la canaleta del alero del frente con sus ménsulas y las dos bajadas con codos.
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
        slope.add(P.box(width, 0.14, 0.04, "metal", [0, -0.07, sz * (length / 2 - 0.02)]));
        if (tier === "high") slope.add(P.box(width, 0.016, 0.03, "metal", [0, -0.148, sz * (length / 2 + 0.005)])); // goterón
        slope.add(P.box(width, 0.03, 0.3, "roof", [0, 0.05, -sz * (slopeLen / 2 - 0.15)]));
        // rastreles claros en los dos hastiales, colgando del borde de la chapa
        for (const sx of [-1, 1]) slope.add(P.box(0.045, 0.16, length, "trim", [sx * (width / 2 + 0.0225), -0.05, 0]));
      }
      g.add(slope);
      const ceil = P.box(2 * hx - 2 * T, 0.04, slopeLen - 0.15, "ceiling", [0, 0, 0], { rx });
      ceil.position.copy(center).addScaledVector(normal, -0.22);
      g.add(ceil);
    }
    if (tier !== "low") {
      g.add(eaveGutters(P, materials, l, tier));
      // caballete redondo sobre la cumbrera: tapa la unión de las dos chapas
      const [front] = slopePlanes(l.hall);
      const p0 = front.center.clone().addScaledVector(front.normal, 0.12).add(new THREE.Vector3(0, 0, 0.12));
      const apexY = p0.y + (front.normal.z * p0.z) / front.normal.y;
      const ridge = P.cyl(0.07, width, "roof", [0, apexY + 0.05, 0], tier === "high" ? 12 : 8);
      ridge.rotation.z = Math.PI / 2;
      ridge.name = "ridge-roll";
      g.add(ridge);
    }
    return g;
  },
};

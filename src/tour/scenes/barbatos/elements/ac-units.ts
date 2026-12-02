import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

// Equipos de aire acondicionado contra el zócalo del hastial +x, cada uno sobre su losa de cemento. En medium y high
// llevan la parrilla circular del ventilador en la cara que mira al parque (con barras y hub; en high, aros
// concéntricos), tapa superior, dos patines y dos válvulas de servicio.
export const acUnits: SceneElement<BarbatosLayout> = {
  id: "ac-units",
  build({ layout: l, primitives: P, materials, tier }) {
    const { pads, units } = l.acUnits;
    const g = new THREE.Group();
    for (const p of pads) g.add(P.box(p.w, p.h, p.d, "cement", [p.x, p.h / 2, p.z]));
    for (const u of units) g.add(P.box(u.w, u.h, u.d, "acWhite", [u.x, u.y, u.z]));
    if (tier !== "low") {
      for (const u of units) {
        const face = u.x + u.w / 2; // cara que mira al parque (el equipo apoya contra el hastial por -x)
        const grille = P.cyl(0.2, 0.012, "metal", [face + 0.006, u.y, u.z], 20);
        grille.rotation.z = Math.PI / 2;
        grille.name = "ac-grille";
        g.add(grille);
        const hub = P.cyl(0.05, 0.03, "acWhite", [face + 0.02, u.y, u.z], 10);
        hub.rotation.z = Math.PI / 2;
        g.add(hub);
        for (const k of [-1, 0, 1]) g.add(P.box(0.012, 0.012, 0.4, "acWhite", [face + 0.012, u.y + k * 0.11, u.z], { noShadow: true })); // barras de la parrilla
        for (const dz of [-1, 1]) g.add(P.box(u.w + 0.02, 0.05, 0.05, "metal", [u.x, u.y - u.h / 2 - 0.025, u.z + dz * (u.d / 2 - 0.1)])); // patines
        g.add(P.box(u.w + 0.02, 0.02, u.d + 0.02, "acWhite", [u.x, u.y + u.h / 2 + 0.01, u.z])); // tapa superior
        for (const dy of [0.1, 0.16]) g.add(P.cyl(0.009, 0.14, "brass", [u.x - u.w / 2 + 0.05, u.y - u.h / 2 + dy, u.z + u.d / 2 + 0.07], 6)); // válvulas de servicio con su cañería
        if (tier === "high") {
          for (const r of [0.07, 0.115, 0.16]) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 4, 20), materials("metal"));
            ring.rotation.y = Math.PI / 2;
            ring.position.set(face + 0.014, u.y, u.z);
            ring.userData.noShadow = true;
            g.add(ring);
          }
        }
      }
    }
    return g;
  },
};

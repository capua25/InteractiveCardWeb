import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { sconce } from "./sconce";

// Galería trasera: piso de cemento, postes, viga gruesa, rollos de cortina y apliques del muro del fondo. En medium y
// high cada poste lleva placa de base sobre un dado de mortero y remate, la viga alas de perfil en I y placas de cabeza;
// en high, además, anclajes y chapas atornilladas en el encuentro del poste con la viga.
export const gallery: SceneElement<BarbatosLayout> = {
  id: "gallery",
  build({ layout: l, primitives: P, tier }) {
    const { hx } = l.hall;
    const { zInner, zPosts, depth, postHeight, fasciaHeight, postsX, curtains } = l.gallery;
    const { topY, rollRadius } = curtains;
    const g = new THREE.Group();
    g.add(P.box(2 * hx, 0.12, depth, "cement", [0, 0.06, zInner - depth / 2]));
    for (const x of postsX) {
      g.add(P.box(0.12, postHeight, 0.12, "metal", [x, postHeight / 2, zPosts]));
      if (tier !== "low") {
        // placa de apoyo sobre la losa y placa de remate bajo la viga
        g.add(P.box(0.2, 0.012, 0.2, "metal", [x, 0.12 + 0.006, zPosts]));
        g.add(P.box(0.2, 0.012, 0.2, "metal", [x, postHeight - fasciaHeight - 0.006, zPosts]));
        g.add(P.box(0.24, 0.02, 0.24, "cement", [x, 0.12 + 0.01 - 0.0095, zPosts], { noShadow: true })); // dado de mortero bajo la placa
      }
      if (tier === "high") {
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) g.add(P.cyl(0.011, 0.03, "metal", [x + dx * 0.08, 0.12 + 0.012 + 0.015, zPosts + dz * 0.08], 6)); // anclajes
        for (const s of [-1, 1]) g.add(P.box(0.012, 0.22, 0.12, "metal", [x + s * 0.066, postHeight - fasciaHeight - 0.12, zPosts])); // chapas del encuentro poste-viga
      }
    }
    g.add(P.box(2 * hx, fasciaHeight, 0.16, "metal", [0, postHeight - fasciaHeight / 2, zPosts]));
    if (tier !== "low") {
      // alas de la viga (sección en I) y placas de cabeza en los dos extremos
      for (const dy of [-1, 1]) g.add(P.box(2 * hx, 0.012, 0.22, "metal", [0, postHeight - fasciaHeight / 2 + dy * (fasciaHeight / 2 + 0.006), zPosts]));
      for (const x of [-hx - 0.006, hx + 0.006]) g.add(P.box(0.012, fasciaHeight + 0.024, 0.22, "metal", [x, postHeight - fasciaHeight / 2, zPosts]));
    }
    // Rollos de lona (estáticos): uno por tramo, con el eje a lo largo de x.
    for (const bay of curtains.bays) {
      const roll = P.cyl(rollRadius, bay.x1 - bay.x0, "canvas", [(bay.x0 + bay.x1) / 2, topY - rollRadius, curtains.z]);
      roll.rotation.z = Math.PI / 2;
      g.add(roll);
    }
    // Viga del extremo +x (a lo largo de z) de la que cuelga el rollo del cierre norte.
    const endLen = zInner - zPosts;
    g.add(P.box(0.16, fasciaHeight, endLen, "metal", [hx, postHeight - fasciaHeight / 2, (zInner + zPosts) / 2]));
    for (const bay of curtains.end.bays) {
      const roll = P.cyl(rollRadius, bay.z0 - bay.z1, "canvas", [curtains.end.x, topY - rollRadius, (bay.z0 + bay.z1) / 2]);
      roll.rotation.x = Math.PI / 2;
      g.add(roll);
    }
    for (const x of l.backSconcesX) g.add(sconce(P, [x, l.backSconceY, zInner], "-z", tier));
    return g;
  },
};

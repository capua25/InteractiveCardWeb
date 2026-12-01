import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const SLAB = 0.12; // annex-roof.ts: espesor de la losa
const STACK = { w: 0.9, d: 0.8, h: 1.1 };

// Chimenea de la parrilla de la cocina (fotos 01-02): bloque de revoque sobre el techo del anexo, encima de la
// campana, con un sombrero de chapa que vuela y se inclina apenas. Se esconde con "Sin techo" junto con el techo.
export const annexChimney: SceneElement<BarbatosLayout> = {
  id: "annex-chimney",
  group: "roof",
  build({ layout: l, primitives: P }) {
    const a = l.annex;
    const al = l.kitchen.fixtures.alcove;
    const x = (al.x0 + al.x1) / 2;
    const z = a.zBack + 0.65;
    const y0 = a.height + SLAB;
    const g = new THREE.Group();
    g.add(P.box(STACK.w, STACK.h, STACK.d, "greyStucco", [x, y0 + STACK.h / 2, z]));
    g.add(P.box(STACK.w + 0.35, 0.05, STACK.d + 0.3, "metal", [x, y0 + STACK.h + 0.04, z], { rx: 0.06 }));
    return g;
  },
};

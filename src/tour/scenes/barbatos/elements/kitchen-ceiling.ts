import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const SLAB = 0.05;
const LED_H = 0.04;

// Cielorraso de paneles blancos de la cocina, el pasillo y el vestíbulo, con paneles LED rectangulares emisivos (fotos
// 03, 09 y 10). Va en el grupo del techo: "Sin techo" lo esconde y deja ver la cocina desde arriba.
export const kitchenCeiling: SceneElement<BarbatosLayout> = {
  id: "kitchen-ceiling",
  group: "roof",
  build({ layout: l, primitives: P }) {
    const k = l.kitchen;
    const x0 = k.walls.west.x1;
    const x1 = k.walls.eastRear.x1;
    const z0 = l.annex.zBack + (k.walls.rear.z1 - k.walls.rear.z0);
    const z1 = k.walls.front.z0;
    const g = new THREE.Group();
    g.add(P.box(x1 - x0, SLAB, z1 - z0, "panelWhite", [(x0 + x1) / 2, k.ceilingY + SLAB / 2, (z0 + z1) / 2], { noShadow: true }));
    for (const led of k.leds) g.add(P.box(led.w, LED_H, led.d, "led", [led.x, k.ceilingY - LED_H / 2, led.z], { noShadow: true }));
    // el pasillo: un panel angosto a lo largo
    const c = k.corridor;
    g.add(P.box(c.x1 - c.x0 - 2.4, LED_H, 0.3, "led", [(c.x0 + c.x1) / 2, k.ceilingY - LED_H / 2, (c.z0 + c.z1) / 2], { noShadow: true }));
    return g;
  },
};

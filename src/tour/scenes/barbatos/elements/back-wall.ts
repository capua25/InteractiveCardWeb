import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { linedWall } from "./lined-wall";

// Muro del fondo (-z): tres vanos abiertos al parque (muesca por vano, sin vidrio ni marco; las mochetas son la jamba).
export const backWall: SceneElement<BarbatosLayout> = {
  id: "back-wall",
  build({ layout: l, primitives: P }) {
    const { hx, hz, wallHeight: WH, wallThickness: T } = l.hall;
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-hx, 0);
    for (const w of l.backWindows) {
      const x0 = w.x - w.width / 2;
      const x1 = w.x + w.width / 2;
      const h = w.sill + w.height;
      s.lineTo(x0, 0);
      s.lineTo(x0, h);
      s.lineTo(x1, h);
      s.lineTo(x1, 0);
    }
    s.lineTo(hx, 0);
    s.lineTo(hx, WH);
    s.lineTo(-hx, WH);
    s.closePath();
    const wall = linedWall(P, s, T, "end");
    wall.position.z = -hz;
    g.add(wall);
    return g;
  },
};

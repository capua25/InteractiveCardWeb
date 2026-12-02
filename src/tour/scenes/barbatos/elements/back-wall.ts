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
    // contorno del muro entre x = ±xe; el revoque llega a la esquina (xe = hx) y el bloque solo a las caras interiores de los hastiales
    const outline = (xe: number) => {
      const s = new THREE.Shape();
      s.moveTo(-xe, 0);
      for (const w of l.backWindows) {
        const x0 = w.x - w.width / 2;
        const x1 = w.x + w.width / 2;
        const h = w.sill + w.height;
        s.lineTo(x0, 0);
        s.lineTo(x0, h);
        s.lineTo(x1, h);
        s.lineTo(x1, 0);
      }
      s.lineTo(xe, 0);
      s.lineTo(xe, WH);
      s.lineTo(-xe, WH);
      s.closePath();
      return s;
    };
    const s = outline(hx);
    const wall = linedWall(P, s, T, "end", undefined, outline(hx - T));
    wall.position.z = -hz;
    g.add(wall);
    return g;
  },
};

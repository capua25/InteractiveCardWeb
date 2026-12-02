import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { linedWall } from "./lined-wall";
import { sconce } from "./sconce";

// Muro del frente (+z): contorno con muesca de puerta, huecos de ventanas, marcos y apliques.
export const frontWall: SceneElement<BarbatosLayout> = {
  id: "front-wall",
  build({ layout: l, primitives: P, tier }) {
    const { hx, hz, wallHeight: WH, wallThickness: T } = l.hall;
    const d = l.frontDoor;
    const g = new THREE.Group();
    // contorno del muro entre x = ±xe; el revoque llega a la esquina (xe = hx) y el bloque solo a las caras interiores de los hastiales
    const outline = (xe: number) => {
      const s = new THREE.Shape();
      s.moveTo(-xe, 0);
      s.lineTo(d.x - d.width / 2, 0);
      s.lineTo(d.x - d.width / 2, d.height);
      s.lineTo(d.x + d.width / 2, d.height);
      s.lineTo(d.x + d.width / 2, 0);
      s.lineTo(xe, 0);
      s.lineTo(xe, WH);
      s.lineTo(-xe, WH);
      s.closePath();
      for (const w of l.frontWindows) s.holes.push(P.rectHole(w.x - w.width / 2, w.sill, w.x + w.width / 2, w.sill + w.height));
      return s;
    };
    const s = outline(hx);
    const wall = linedWall(P, s, T, "start", undefined, outline(hx - T));
    wall.position.z = hz - T;
    g.add(wall);
    for (const w of l.frontWindows) g.add(P.frame("z", w.x, hz - T / 2, w.sill, w.width, w.height, T, { tier, sill: { side: 1 } }));
    g.add(P.frame("z", d.x, hz - T / 2, d.sill, d.width, d.height, T, { door: true, rows: d.rows, tier, handles: true }));
    for (const sc of l.frontSconces) g.add(sconce(P, [sc.x, sc.y, hz], "+z", tier));
    return g;
  },
};

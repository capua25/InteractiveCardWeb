import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { BLOCK_DEPTH, linedWall } from "./lined-wall";

// El hastial sur es casi todo bloque: los pasillos y marcos de sus aberturas (las jambas) se ven por dentro y no
// tienen que mostrar revoque terracota; fuera de las aberturas solo queda una piel de revoque hacia el exterior.
const SOUTH_BLOCK_DEPTH = 0.26;

// Hastiales en ±hx. El derecho (+x) con las ventanas a los lados del hogar; el izquierdo (−x, sur) con las aberturas
// de la barra: pasillo, puerta de la cocina, dos pasaplatos, ventana de 6 paños y puerta vidriada (los marcos y el
// resto de lo que se ve están en south-wall.ts). Cara interior de bloque gris, exterior de revoque.
export const gables: SceneElement<BarbatosLayout> = {
  id: "gables",
  build({ layout: l, primitives: P }) {
    const { hx, hz, wallHeight: WH, ridgeHeight: RH, wallThickness: T } = l.hall;
    const so = l.south;
    const g = new THREE.Group();
    for (const sx of [1, -1]) {
      const s = new THREE.Shape();
      s.moveTo(-hz, 0);
      s.lineTo(hz, 0);
      s.lineTo(hz, WH);
      s.lineTo(0, RH);
      s.lineTo(-hz, WH);
      s.closePath();
      if (sx > 0) {
        for (const w of l.gableWindows) s.holes.push(P.rectHole(w.z - w.width / 2, w.sill, w.z + w.width / 2, w.sill + w.height));
      } else {
        // girado π/2 en y, la x local del molde es −z del mundo
        const hole = (z0: number, z1: number, y0: number, y1: number) => s.holes.push(P.rectHole(-z1, y0, -z0, y1));
        hole(so.corridor.z0, so.corridor.z1, 0, so.corridor.height);
        hole(so.kitchenDoor.z0, so.kitchenDoor.z1, 0, so.kitchenDoor.height);
        for (const w of so.passWindows) hole(w.z0, w.z1, w.sill, w.sill + w.height);
        hole(so.paneWindow.z0, so.paneWindow.z1, so.paneWindow.sill, so.paneWindow.sill + so.paneWindow.height);
        hole(so.glazedDoor.z0, so.glazedDoor.z1, 0, so.glazedDoor.height);
      }
      // extruye de x = hx − T a hx (+x, cara interior primero) o de −hx a −hx + T (−x, cara interior al final)
      const m = linedWall(P, s, T, sx > 0 ? "start" : "end", sx > 0 ? BLOCK_DEPTH : SOUTH_BLOCK_DEPTH);
      m.rotation.y = Math.PI / 2;
      m.position.set(sx > 0 ? hx - T : -hx, 0, 0);
      g.add(m);
    }
    for (const w of l.gableWindows) g.add(P.frame("x", w.z, hx - T / 2, w.sill, w.width, w.height, T));
    return g;
  },
};

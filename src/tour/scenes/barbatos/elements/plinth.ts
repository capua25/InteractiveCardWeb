import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout, Segment } from "../layout";

const INSET = 0.01;

// Zócalo de piedra: frente y fondo (cortados en puerta y ventanales) y hastial derecho.
export const plinth: SceneElement<BarbatosLayout> = {
  id: "plinth",
  build({ layout: l, primitives: P, tier }) {
    const { hx, hz, wallThickness: T } = l.hall;
    const { height: zh, front, back } = l.plinth;
    // cuánto sobresale el zócalo del muro: lo que pasa de la esquina el último tramo del frente
    const overhang = front[front.length - 1].x1 - hx;
    // de la cara interior del muro (sin asomar al salón) hasta `overhang` por fuera de la cara exterior
    // (hundido 1 cm dentro del muro: coplanar con la cara del bloque se vería a trozos)
    const zt = T + overhang - INSET;
    const g = new THREE.Group();
    const run = (segments: Segment[], z: number) => {
      for (const s of segments) g.add(P.box(s.x1 - s.x0, zh, zt, "stone", [(s.x0 + s.x1) / 2, zh / 2, z]));
    };
    run(front, hz + overhang - zt / 2);
    run(back, -hz - overhang + zt / 2);
    g.add(P.box(zt, zh, 2 * hz + 2 * overhang, "stone", [hx - zt / 2 + overhang, zh / 2, 0]));
    if (tier !== "low") {
      // coronamiento: una hilada de piedra fina que vuela 2 cm por fuera de la cara exterior del zócalo (medium y high)
      const cap = 0.04;
      const lip = 0.02;
      const capRun = (segments: Segment[], z: number, outward: 1 | -1) => {
        for (const s of segments) g.add(P.box(s.x1 - s.x0, cap, zt + lip, "stone", [(s.x0 + s.x1) / 2, zh + cap / 2, z + (outward * lip) / 2]));
      };
      capRun(front, hz + overhang - zt / 2, 1);
      capRun(back, -hz - overhang + zt / 2, -1);
      g.add(P.box(zt + lip, cap, 2 * hz + 2 * overhang, "stone", [hx - zt / 2 + overhang + lip / 2, zh + cap / 2, 0]));
    }
    return g;
  },
};

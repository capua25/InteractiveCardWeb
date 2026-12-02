import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import { rng } from "@/tour/engine/textures";
import { offsetUV } from "./parts";
import type { BarbatosLayout, Segment } from "../layout";

const INSET = 0.01;

const STONE_SEED = 31;

// Zócalo de piedra: frente y fondo (cortados en puerta y ventanales) y hastial derecho. En medium y high lleva
// coronamiento con chaflán bajo el vuelo; en medium, además, tres hiladas en relieve; en high, las piedras sueltas
// de la cara exterior son geometría (lajas irregulares de 4 hiladas, con juntas) en vez de solo textura.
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

      // chaflán a 45° bajo el vuelo del coronamiento (aristas hacia afuera: frente, fondo y hastial +x)
      const chamfer = 0.035;
      const bevelX = (segments: Segment[], z: number, outward: 1 | -1) => {
        for (const s of segments) {
          const m = P.box(s.x1 - s.x0, chamfer, chamfer, "stone", [(s.x0 + s.x1) / 2, zh - 0.004, z + outward * (zt / 2 + lip - 0.012)], { rx: Math.PI / 4 });
          m.name = "plinth-chamfer";
          g.add(m);
        }
      };
      bevelX(front, hz + overhang - zt / 2, 1);
      bevelX(back, -hz - overhang + zt / 2, -1);
      const side = P.box(chamfer, chamfer, 2 * hz + 2 * overhang, "stone", [hx - zt / 2 + overhang + zt / 2 + lip - 0.012, zh - 0.004, 0]);
      side.rotation.z = Math.PI / 4;
      side.name = "plinth-chamfer";
      g.add(side);

      // relieve de la cara exterior: cada superficie es una lista de tramos (a lo largo) con su normal hacia afuera
      type Face = { from: number; to: number; at: number; axis: "x" | "z"; dir: 1 | -1 };
      const faces: Face[] = [
        ...front.map((s): Face => ({ from: s.x0, to: s.x1, at: hz + overhang, axis: "z", dir: 1 })),
        ...back.map((s): Face => ({ from: s.x0, to: s.x1, at: -hz - overhang, axis: "z", dir: -1 })),
        { from: -hz - overhang, to: hz + overhang, at: hx + overhang, axis: "x", dir: 1 },
      ];
      if (tier === "medium") {
        for (const f of faces) {
          const len = f.to - f.from;
          for (const y of [0.12, 0.3, 0.48]) {
            const band = f.axis === "z" ? P.box(len, 0.09, 0.016, "stone", [(f.from + f.to) / 2, y, f.at + f.dir * 0.008]) : P.box(0.016, 0.09, len, "stone", [f.at + f.dir * 0.008, y, (f.from + f.to) / 2]);
            band.name = "plinth-course";
            band.userData.noShadow = true;
            g.add(band);
          }
        }
      } else {
        const rand = rng(STONE_SEED);
        const rows = 4;
        const rowH = (zh - 0.02) / rows;
        for (const f of faces) {
          for (let r = 0; r < rows; r++) {
            let a = f.from + 0.01 + (r % 2) * 0.12;
            while (a < f.to - 0.02) {
              const w = Math.min(0.17 + rand() * 0.17, f.to - 0.01 - a);
              if (w > 0.06) {
                const hgt = rowH * (0.82 + rand() * 0.16);
                const proud = 0.012 + rand() * 0.014;
                const y = 0.01 + r * rowH + rowH / 2 + (rand() - 0.5) * 0.012;
                const c = a + w / 2;
                const m = f.axis === "z" ? P.box(w - 0.012, hgt, proud, "stone", [c, y, f.at + f.dir * (proud / 2 - 0.004)]) : P.box(proud, hgt, w - 0.012, "stone", [f.at + f.dir * (proud / 2 - 0.004), y, c]);
                offsetUV(m, rand(), rand()); // cada laja muestrea otra zona de la textura de piedra
                m.name = "plinth-stone";
                m.userData.noShadow = true;
                g.add(m);
              }
              a += w;
            }
          }
        }
      }
    }
    return g;
  },
};

import * as THREE from "three";
import type { MaterialKey } from "@/tour/engine/materials";
import type { Primitives } from "@/tour/engine/primitives";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { sconce } from "./sconce";
import { wallPanel } from "./wall-panel";

// Persiana de ventilación (foto 01-02): marco gris pegado al muro y 7 lamas inclinadas oscuras. `facing` es hacia
// dónde mira la cara exterior; `at` es el centro de la persiana sobre el muro.
function louvre(P: Primitives, materials: (k: MaterialKey) => THREE.Material, facing: "-z" | "-x", at: [number, number, number]): THREE.Group {
  const W = 0.5, H = 1.0, SLATS = 7;
  const g = new THREE.Group();
  g.name = "louvre";
  const along = facing === "-z" ? "x" : "z";
  const [x, y, z] = at;
  const off = facing === "-z" ? [0, 0, -0.015] : [-0.015, 0, 0];
  g.add(facing === "-z" ? P.box(W, H, 0.03, "frameGray", [x, y, z + off[2]]) : P.box(0.03, H, W, "frameGray", [x + off[0], y, z]));
  const geo = along === "x" ? new THREE.BoxGeometry(W - 0.08, 0.035, 0.05) : new THREE.BoxGeometry(0.05, 0.035, W - 0.08);
  for (let i = 0; i < SLATS; i++) {
    const m = new THREE.Mesh(geo, materials("woodDark"));
    const sy = y - H / 2 + 0.07 + (i * (H - 0.14)) / (SLATS - 1);
    if (facing === "-z") {
      m.position.set(x, sy, z - 0.035);
      m.rotation.x = 0.55;
    } else {
      m.position.set(x - 0.035, sy, z);
      m.rotation.z = -0.55;
    }
    g.add(m);
  }
  return g;
}

// Cáscara del anexo a la izquierda del salón (hueca: dentro van la cocina, el pasillo y los sanitarios, ver
// kitchen.ts): frente de piedra con ventana angosta esmerilada, fondo y lado oeste de revoque gris con zócalo de piedra,
// ventana horizontal de madera y dos apliques en el fondo, ventanita corrediza sobre el lado oeste y dos persianas.
export const annex: SceneElement<BarbatosLayout> = {
  id: "annex",
  build({ layout: l, primitives: P, materials, tier }) {
    const a = l.annex;
    const k = l.kitchen;
    const wallT = k.walls.west.x1 - k.walls.west.x0;
    const g = new THREE.Group();

    const fws = a.frontWindows;
    const rw = a.rearWindow;
    const kw = k.window;
    g.add(wallPanel(P, "annexStucco", "x", k.walls.west.x0, wallT, [a.zBack, a.zFront], a.height, [{ u0: kw.z0, u1: kw.z1, y0: kw.y0, y1: kw.y1 }]));
    g.add(wallPanel(P, "annexStucco", "z", a.zBack, wallT, [k.walls.rear.x0, k.walls.rear.x1], a.height, [{ u0: rw.x - rw.width / 2, u1: rw.x + rw.width / 2, y0: rw.sill, y1: rw.sill + rw.height }]));
    g.add(wallPanel(P, "stone", "z", a.zFront - wallT, wallT, [k.walls.front.x0, k.walls.front.x1], a.height, fws.map((fw) => ({ u0: fw.x - fw.width / 2, u1: fw.x + fw.width / 2, y0: fw.sill, y1: fw.sill + fw.height }))));
    const er = k.walls.eastRear;
    g.add(wallPanel(P, "stone", "x", er.x0, er.x1 - er.x0, [er.z0, er.z1], a.height));

    for (const fw of fws) g.add(P.frame("z", fw.x, a.zFront - wallT / 2, fw.sill, fw.width, fw.height, wallT, { cols: 1, rows: 3, frameKey: "frameGray", glassKey: "frostedGlass", tier, sill: { side: 1 } }));
    g.add(P.frame("x", (kw.z0 + kw.z1) / 2, kw.x, kw.y0, kw.z1 - kw.z0, kw.y1 - kw.y0, wallT, { cols: 2, rows: 1, glassKey: "glass", tier, sill: { side: -1 } }));

    g.add(P.box(a.width, a.rearPlinth, 0.04, "stone", [a.x, a.rearPlinth / 2, a.zBack - 0.02]));
    // el lado oeste también es revoque con zócalo de piedra (fotos 01-02); solo el frente es todo de piedra
    g.add(P.box(0.04, a.rearPlinth, a.zFront - a.zBack, "stone", [k.walls.west.x0 - 0.02, a.rearPlinth / 2, (a.zBack + a.zFront) / 2]));
    g.add(P.frame("z", rw.x, a.zBack + wallT / 2, rw.sill, rw.width, rw.height, wallT, { cols: 1, rows: 1, frameKey: "woodDark", glassKey: "glass", tier, sill: { side: -1 } }));
    for (const s of a.rearSconces) g.add(sconce(P, [s.x, s.y, a.zBack], "-z", tier));

    // persianas: una en el fondo bajo la chimenea y otra en el lado oeste, cerca de la esquina (foto 02)
    g.add(louvre(P, materials, "-z", [k.room.x0 + 0.55, 1.85, a.zBack]));
    g.add(louvre(P, materials, "-x", [k.walls.west.x0, 1.85, a.zBack + 1.3]));
    return g;
  },
};

import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { flutedStrips } from "./fluted";

const POST = 0.1; // postes estructurales (walk.ts: ENTREPISO_POST)
const RAIL = 0.05;
const RAIL_SPACING = 1.5;

// Entrepiso de acero negro a `level`: viga frontal, vigas de borde, correas bajo un cielorraso de madera, piso fino y
// baranda arriba. Apoya en el hastial sur, en la columna acanalada y en dos postes. Va de la columna al muro −z.
export const entrepiso: SceneElement<BarbatosLayout> = {
  id: "entrepiso",
  build({ layout: l, primitives: P, tier }) {
    const e = l.south.entrepiso;
    const { level, beam } = e;
    const depth = e.x1 - e.x0;
    const length = e.z1 - e.z0;
    const cx = (e.x0 + e.x1) / 2;
    const cz = (e.z0 + e.z1) / 2;
    const g = new THREE.Group();

    // vigas de borde (frontal en x1, y en cada extremo z) y piso
    g.add(P.box(0.1, beam, length, "metal", [e.x1 - 0.05, level - beam / 2, cz]));
    for (const z of [e.z0 + 0.05, e.z1 - 0.05]) g.add(P.box(depth, beam, 0.1, "metal", [cx, level - beam / 2, z]));
    g.add(P.box(depth, 0.03, length, "metal", [cx, level - 0.01, cz]));

    // correas bajo el cielorraso de madera (la madera queda entre ellas, más arriba)
    const joistY = level - beam + 0.05;
    for (let z = e.z0 + e.joistSpacing / 2; z < e.z1 - 0.1; z += e.joistSpacing) g.add(P.box(depth, 0.1, 0.05, "metal", [cx, joistY, z]));
    g.add(P.box(depth, 0.03, length, "wood", [cx, level - beam + 0.115, cz]));

    // postes estructurales y columna acanalada
    for (const p of e.posts) {
      g.add(P.box(POST, level - beam, POST, "metal", [p.x, (level - beam) / 2, p.z]));
      if (tier !== "low") g.add(P.box(POST + 0.1, 0.012, POST + 0.1, "metal", [p.x, 0.006, p.z])); // placa de apoyo
    }
    const col = l.south.column;
    g.add(P.box(col.x1 - col.x0, col.height, col.z1 - col.z0, "fluted", [(col.x0 + col.x1) / 2, col.height / 2, (col.z0 + col.z1) / 2]));

    if (tier === "high") {
      // listones en relieve en las tres caras visibles de la columna (frente y dos costados)
      const top = col.height - 0.04;
      g.add(flutedStrips(P, "x", col.x1, 1, col.z0 + 0.03, col.z1 - 0.03, 0.04, top));
      g.add(flutedStrips(P, "z", col.z0, -1, col.x0 + 0.03, col.x1 - 0.03, 0.04, top));
      g.add(flutedStrips(P, "z", col.z1, 1, col.x0 + 0.03, col.x1 - 0.03, 0.04, top));
    }

    // baranda: frente (x1) y cierre del extremo +z, con pasamanos y travesaño intermedio
    const top = level + e.railHeight;
    const front = e.x1 - RAIL / 2;
    const end = e.z1 - RAIL / 2;
    const postsAlong = (from: number, to: number) => {
      const n = Math.max(1, Math.ceil(Math.abs(to - from) / RAIL_SPACING));
      return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
    };
    for (const z of postsAlong(e.z0 + RAIL / 2, end)) g.add(P.box(RAIL, e.railHeight, RAIL, "metal", [front, level + e.railHeight / 2, z]));
    for (const x of postsAlong(e.x0 + RAIL / 2, front).slice(0, -1)) g.add(P.box(RAIL, e.railHeight, RAIL, "metal", [x, level + e.railHeight / 2, end]));
    for (const y of [top, level + e.railHeight / 2]) {
      g.add(P.box(RAIL, RAIL, length - RAIL, "metal", [front, y, (e.z0 + RAIL / 2 + end) / 2]));
      g.add(P.box(depth - RAIL, RAIL, RAIL, "metal", [(e.x0 + front) / 2, y, end]));
    }
    return g;
  },
};

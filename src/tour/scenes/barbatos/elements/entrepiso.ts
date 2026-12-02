import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const POST = 0.1; // postes estructurales (walk.ts: ENTREPISO_POST)
const RAIL = 0.05;
const RAIL_SPACING = 1.5;

// Entrepiso de acero negro a `level`: viga frontal, vigas de borde, correas bajo un cielorraso de madera, piso fino y
// baranda arriba. Apoya en el hastial sur, en dos postes y en la columna acanalada (column.ts). Va del muro −z al frente de la
// columna y sale del hastial solo hasta la cara de la barra que mira al salón (ver layout: `south.entrepiso.x1`).
// En medium y high las vigas llevan alas (sección en I), las correas escuadras de apoyo, los postes capitel y escuadras
// y la baranda base, tapas y bridas; en high, además, bulones y cartelas.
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

    // postes estructurales
    const beamBottom = level - beam;
    for (const p of e.posts) {
      g.add(P.box(POST, beamBottom, POST, "metal", [p.x, beamBottom / 2, p.z]));
      // las placas se achican si el poste queda cerca de un extremo, para no pasar del largo del entrepiso
      const room = Math.min(p.z - e.z0, e.z1 - p.z);
      const plateZ = Math.min(POST + 0.1, 2 * room);
      if (tier !== "low") {
        g.add(P.box(POST + 0.1, 0.012, plateZ, "metal", [p.x, 0.006, p.z])); // placa de apoyo
        g.add(P.box(POST + 0.08, 0.012, Math.min(POST + 0.08, 2 * room), "metal", [p.x, beamBottom - 0.006, p.z])); // capitel bajo la viga
        // cartelas a los lados del poste, en el sentido de la viga frontal (solo las que quedan dentro del largo del entrepiso)
        for (const s of [-1, 1]) {
          if (p.z + s * (POST / 2 + 0.22) < e.z0 || p.z + s * (POST / 2 + 0.22) > e.z1) continue;
          g.add(P.beam([p.x, beamBottom - 0.3, p.z + s * POST / 2], [p.x, beamBottom, p.z + s * (POST / 2 + 0.22)], 0.02, 0.04, "metal"));
        }
      }
      if (tier === "high") {
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) g.add(P.cyl(0.011, 0.02, "metal", [p.x + dx * 0.075, 0.022, p.z + dz * Math.min(0.075, plateZ / 2 - 0.013)], 6)); // bulones de anclaje
      }
    }
    if (tier !== "low") {
      // alas de las vigas (sección en I): arriba y abajo de la viga frontal y de las dos de cabecera
      for (const y of [level + 0.005, level - beam - 0.005]) {
        g.add(P.box(0.18, 0.012, length, "metal", [e.x1 - 0.05, y, cz]));
        for (const z of [e.z0 + 0.08, e.z1 - 0.08]) g.add(P.box(depth, 0.012, 0.16, "metal", [cx, y, z]));
      }
      // escuadras de apoyo de cada correa sobre la viga frontal
      for (let z = e.z0 + e.joistSpacing / 2; z < e.z1 - 0.1; z += e.joistSpacing) g.add(P.box(0.08, 0.1, 0.1, "metal", [e.x1 - 0.14, joistY, z]));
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
    if (tier !== "low") {
      // brida y tapa de cada montante de la baranda
      const rp: [number, number][] = [
        ...postsAlong(e.z0 + RAIL / 2, end).map((z): [number, number] => [front, z]),
        ...postsAlong(e.x0 + RAIL / 2, front).slice(0, -1).map((x): [number, number] => [x, end]),
      ];
      for (const [x, z] of rp) {
        const half = Math.min(0.045, z - e.z0, e.z1 - z); // la brida no se sale del largo del entrepiso...
        const halfX = Math.min(0.045, x - e.x0); // ...ni del hastial
        g.add(P.box(2 * halfX, 0.008, 2 * half, "metal", [x, level + 0.004, z], { noShadow: true }));
        g.add(P.box(Math.min(RAIL + 0.01, 2 * halfX), 0.012, Math.min(RAIL + 0.01, 2 * half), "metal", [x, top + RAIL / 2 + 0.006, z], { noShadow: true }));
      }
    }
    return g;
  },
};

import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const PILLAR = { size: 0.55, height: 1.9 };
const BAND = { height: 0.1, proud: 0.02, ys: [0.4, 0.85, 1.3] };

// Muro perimetral de bloques del lote (fondo, laterales y frente con la entrada abierta), dos pilares de
// piedra con hiladas de ladrillo flanqueando la entrada. En medium y high el muro lleva albardilla de cemento que vuela
// 3 cm de cada cara y pilastras en las cuatro esquinas del lote; los pilares de la entrada, zapata, capitel y remate
// piramidal. No hay portón: las fotos muestran la entrada abierta.
export const park: SceneElement<BarbatosLayout> = {
  id: "park",
  build({ layout: l, primitives: P, materials, tier }) {
    const { zBack, zFront, halfWidth: hw, wallHeight: h, frontWallHeight: fh, wallThickness: t, entrance, frontSegments } = l.lot;
    const g = new THREE.Group();
    g.add(P.box(2 * hw + t, h, t, "wallLow", [0, h / 2, zBack]));
    for (const sx of [-1, 1]) g.add(P.box(t, h, zFront - zBack, "wallLow", [sx * hw, h / 2, (zBack + zFront) / 2]));
    for (const s of frontSegments) g.add(P.box(s.x1 - s.x0, fh, t, "wallLow", [(s.x0 + s.x1) / 2, fh / 2, zFront]));
    // pilares junto a la entrada: piedra gris oscura con hiladas de ladrillo (material plaster, terracota)
    for (const x of [entrance.x0 - PILLAR.size / 2, entrance.x1 + PILLAR.size / 2]) {
      g.add(P.box(PILLAR.size, PILLAR.height, PILLAR.size, "stone", [x, PILLAR.height / 2, zFront]));
      for (const y of BAND.ys) {
        const w = PILLAR.size + 2 * BAND.proud;
        g.add(P.box(w, BAND.height, w, "plaster", [x, y, zFront]));
      }
    }
    if (tier !== "low") {
      const lip = 0.03;
      const cap = (name: string, w: number, d: number, x: number, z: number, wallH: number) => {
        const m = P.box(w, 0.05, d, "cement", [x, wallH + 0.025, z]);
        m.name = name;
        g.add(m);
      };
      cap("wall-coping", 2 * hw + t + 2 * lip, t + 2 * lip, 0, zBack, h);
      for (const sx of [-1, 1]) cap("wall-coping", t + 2 * lip, zFront - zBack + 2 * lip, sx * hw, (zBack + zFront) / 2, h);
      for (const s of frontSegments) cap("wall-coping", s.x1 - s.x0 + 2 * lip, t + 2 * lip, (s.x0 + s.x1) / 2, zFront, fh);
      // pilastras de esquina: fuste y capitel
      for (const sx of [-1, 1]) {
        for (const [z, wallH] of [[zBack, h], [zFront, fh]] as const) {
          const px = sx * hw;
          const pil = P.box(0.42, wallH + 0.12, 0.42, "wallLow", [px, (wallH + 0.12) / 2, z]);
          pil.name = "wall-pier";
          g.add(pil, P.box(0.5, 0.06, 0.5, "cement", [px, wallH + 0.12 + 0.03, z]));
        }
      }
      for (const x of [entrance.x0 - PILLAR.size / 2, entrance.x1 + PILLAR.size / 2]) {
        const foot = P.box(PILLAR.size + 0.14, 0.2, PILLAR.size + 0.14, "stone", [x, 0.1, zFront]);
        foot.name = "pillar-foot";
        const capital = P.box(PILLAR.size + 0.12, 0.08, PILLAR.size + 0.12, "cement", [x, PILLAR.height + 0.04, zFront]);
        capital.name = "pillar-cap";
        const roof = new THREE.Mesh(new THREE.ConeGeometry((PILLAR.size + 0.04) / Math.SQRT2, 0.2, 4), materials("cement"));
        roof.rotation.y = Math.PI / 4;
        roof.position.set(x, PILLAR.height + 0.08 + 0.1, zFront);
        roof.name = "pillar-roof";
        g.add(foot, capital, roof);
      }
    }
    return g;
  },
};

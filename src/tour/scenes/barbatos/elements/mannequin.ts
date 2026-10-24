import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const SEGMENTS = 8;
const LEG = { radius: 0.07, height: 0.85, offsetX: 0.09 };
const TORSO = { radius: 0.17, height: 0.6 };
const NECK = { radius: 0.05, height: 0.08 };
const HEAD = { radius: 0.1, height: 0.22 };

// Maniquí de escala (1.75 m): cilindros de un solo material, sin sombra especial ni noMerge, para que el
// visitante compare su altura con el salón. Visible también en la vista aérea.
export const mannequin: SceneElement<BarbatosLayout> = {
  id: "mannequin",
  build({ layout, primitives: P }) {
    const { x, z } = layout.mannequin;
    const g = new THREE.Group();
    let y = 0;
    for (const side of [-1, 1]) {
      g.add(P.cyl(LEG.radius, LEG.height, "mannequin", [x + side * LEG.offsetX, LEG.height / 2, z], SEGMENTS));
    }
    y += LEG.height;
    g.add(P.cyl(TORSO.radius, TORSO.height, "mannequin", [x, y + TORSO.height / 2, z], SEGMENTS));
    y += TORSO.height;
    g.add(P.cyl(NECK.radius, NECK.height, "mannequin", [x, y + NECK.height / 2, z], SEGMENTS));
    y += NECK.height;
    g.add(P.cyl(HEAD.radius, HEAD.height, "mannequin", [x, y + HEAD.height / 2, z], SEGMENTS));
    return g;
  },
};

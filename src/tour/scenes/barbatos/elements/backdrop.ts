import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { backdropTrees } from "./trees/plan";
import { plantStand } from "./trees/stand";

// The neighbours' trees: in the photos a continuous backdrop of green crowns, 7 to 14 m tall, standing right behind the
// perimeter wall (back and both sides). They are ez-tree light variants (scripts/trees) on the lot's outside, each with
// its trunk just far enough back for the crown to clear the wall; seen only from afar, so no shadows in or out.
// Everything stays outside the wall, so walk colliders (which come from the layout) are untouched.
export const backdrop: SceneElement<BarbatosLayout> = {
  id: "backdrop",
  build({ layout: l, tier }) {
    const g = new THREE.Group();
    plantStand(g, backdropTrees(l, tier), tier, { shadows: false, leafShadows: false });
    return g;
  },
};

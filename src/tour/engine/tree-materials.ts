import * as THREE from "three";
import { foliageShader } from "./materials";
import type { TreeTextures } from "./tree-assets";

// Materials of the ez-tree trees. Colour = texture x material tint x per-vertex tint (tree-batch.ts). The tints go above
// 1 on purpose (they only brighten): the leaf atlas is dark and the sunset light is warm, like the grass and plaster
// materials in materials.ts. Leaves reuse `foliageShader` (crown normals on both faces, no specular halo).
const tint = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

export const LEAF_TINT = tint(1.4, 1.7, 1.1);
export const BARK_TINT = tint(0.8, 0.95, 1.35);
export const LEAF_ALPHA_TEST = 0.5;

export type TreeStandMaterials = { birch: THREE.MeshStandardMaterial; oak: THREE.MeshStandardMaterial; leaves: THREE.MeshStandardMaterial };

export function createTreeStandMaterials(t: TreeTextures): TreeStandMaterials {
  const bark = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, vertexColors: true, color: BARK_TINT, roughness: 1 });
  const leaves = new THREE.MeshStandardMaterial({
    map: t.leaf,
    vertexColors: true,
    color: LEAF_TINT,
    roughness: 0.9,
    side: THREE.DoubleSide,
    alphaTest: LEAF_ALPHA_TEST,
  });
  leaves.onBeforeCompile = foliageShader;
  return { birch: bark(t.birch), oak: bark(t.oak), leaves };
}

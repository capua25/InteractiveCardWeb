import * as THREE from "three";
import { foliageShader } from "../materials";

// Materials for the procedural vegetation. Colour comes from vertex colours (linear), so there are no textures to
// load and one material serves every species. The tint (blue > 1) compensates the warm sunset light, like the grass
// and plaster materials in materials.ts. Foliage reuses `foliageShader` (crown normals on both faces, no
// specular halo against the low sun).
const tint = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

export type TreeMaterials = { bark: THREE.MeshStandardMaterial; foliage: THREE.MeshStandardMaterial };

export function createTreeMaterials(): TreeMaterials {
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint(0.95, 1, 1.25), roughness: 1 });
  const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint(0.8, 1, 1.5), roughness: 0.9, side: THREE.DoubleSide });
  foliage.onBeforeCompile = foliageShader;
  return { bark, foliage };
}

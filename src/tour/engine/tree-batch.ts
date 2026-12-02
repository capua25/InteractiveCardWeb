import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Many instances of a few tree variants as ONE geometry per part (a draw call per material, not per tree): every
// instance is a copy of the shared variant geometry baked with its own position, yaw and size, plus a per-vertex tint
// (so no two trees of one variant look alike). Placement itself is the caller's (scene layout). Nothing ends up below
// the grass: a weeping whip or a low leaf that dips under y = 0 is laid on it.

export type TreeInstance = {
  geometry: THREE.BufferGeometry; // a variant's `branches` or `leaves` (position, normal, uv, index)
  x: number;
  z: number;
  height: number; // metres (the variants are 1 high)
  squeeze: number; // horizontal scale relative to the height (1 = natural proportions)
  yaw: number;
  tint: THREE.Color;
};

const matrix = new THREE.Matrix4();
const rotation = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export function mergeTreeInstances(instances: readonly TreeInstance[]): THREE.BufferGeometry | null {
  const parts = instances.map((t) => {
    const g = t.geometry.clone();
    rotation.setFromAxisAngle(UP, t.yaw);
    g.applyMatrix4(matrix.compose(new THREE.Vector3(t.x, 0, t.z), rotation, new THREE.Vector3(t.height * t.squeeze, t.height, t.height * t.squeeze)));
    const position = g.getAttribute("position");
    const count = position.count;
    for (let i = 0; i < count; i++) if (position.getY(i) < 0) position.setY(i, 0);
    const color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) t.tint.toArray(color, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(color, 3));
    return g;
  });
  const merged = parts.length > 0 ? mergeGeometries(parts, false) : null;
  for (const g of parts) g.dispose();
  merged?.computeBoundingSphere();
  return merged;
}

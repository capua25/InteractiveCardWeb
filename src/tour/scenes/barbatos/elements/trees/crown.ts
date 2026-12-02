import * as THREE from "three";
import type { TreeKit } from "@/tour/engine/procedural-trees/builder";
import { pick, pointAt, STAKE, unit, V3 } from "./common";

/** How the small leaves of a species sit on its branches. */
export type LeafStyle = {
  length: [number, number]; // m, at leafScale 1
  aspect: [number, number]; // width / length
  palette: readonly THREE.Color[];
  up: number; // 0..1: how much leaves lean toward the sky (poplar) ...
  down: number; // ... or hang down (willow)
};

/** One small leaf at `at` pointing along `axis`, with a random roll. Colour: light palette with a little variation. */
export function leaf(kit: TreeKit, R: () => number, at: THREE.Vector3, axis: THREE.Vector3, style: LeafStyle, scale: number, shade = 1): void {
  const length = (style.length[0] + (style.length[1] - style.length[0]) * R()) * scale;
  const width = length * (style.aspect[0] + (style.aspect[1] - style.aspect[0]) * R());
  const face = unit(R).add(V3(0, 0.6, 0));
  kit.leaves.add(at, axis, face, length, width, pick(R, style.palette).multiplyScalar(shade * (0.92 + 0.16 * R())));
}

/**
 * Scatters `count` leaves along a branch from fraction `from` to its tip, alternating sides: each leaf sits on the
 * branch (within a couple of cm) and points along it, spread outward with a random tilt, and leans up or down.
 */
export function leavesAlong(kit: TreeKit, R: () => number, pts: THREE.Vector3[], count: number, style: LeafStyle, scale: number, from = 0.25): void {
  for (let i = 0; i < count; i++) {
    const u = from + (1 - from) * ((i + R() * 0.8) / Math.max(1, count));
    const at = pointAt(pts, u).addScaledVector(unit(R), 0.015);
    const tangent = pointAt(pts, Math.min(1, u + 0.1)).sub(pointAt(pts, Math.max(0, u - 0.1))).normalize();
    const axis = tangent.multiplyScalar(0.5).addScaledVector(unit(R), 0.9).add(V3(0, style.up * 0.6 - style.down * 1.1, 0)).normalize();
    leaf(kit, R, at, axis, style, scale, 0.8 + 0.3 * u);
  }
}

/** Wooden stake (tutor) tied beside a young tree: a thin slightly leaning post standing 12 cm off the trunk. */
export function stake(kit: TreeKit, x: number, z: number, height: number, away: number): void {
  const dx = Math.cos(away) * 0.12, dz = Math.sin(away) * 0.12;
  const h = Math.min(height * 0.6, 2.2);
  kit.stake([V3(x + dx, 0, z + dz), V3(x + dx * 1.05, h * 0.5, z + dz * 1.05), V3(x + dx * 1.1, h, z + dz * 1.1)], [0.014, 0.013, 0.011], 4, STAKE);
}

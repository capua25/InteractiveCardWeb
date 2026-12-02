import * as THREE from "three";
import type { QualityTier } from "@/tour/types";

export type V = THREE.Vector3;
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Detail per quality tier of the procedural plants that remain (phormium; the lavender has its own table). Every table
 * is keyed by all three tiers. The trees themselves are ez-tree GLBs (see plan.ts and scripts/trees).
 */
export type TierDetail = {
  blades: number; // flax blades per plant
  bladeRows: number; // rows along a flax blade
  leafShadows: boolean; // does foliage cast shadows
};

export const TREE_DETAIL = {
  high: { blades: 14, bladeRows: 7, leafShadows: true },
  medium: { blades: 9, bladeRows: 5, leafShadows: true },
  low: { blades: 6, bladeRows: 4, leafShadows: false },
} as const satisfies Record<QualityTier, TierDetail>;

export const PALETTES = {
  bronze: new THREE.Color("#5b3a26"),
  bronzeEdge: new THREE.Color("#3e2a1e"),
  flaxGreen: new THREE.Color("#52703a"),
  flaxCream: new THREE.Color("#d9d29a"),
};

export function unit(R: () => number): V {
  const z = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return V3(r * Math.cos(a), z, r * Math.sin(a));
}

export function pick(R: () => number, palette: readonly THREE.Color[]): THREE.Color {
  return palette[Math.floor(R() * palette.length)].clone().multiplyScalar(0.82 + 0.36 * R());
}

/** Quadratic arc from `a` to `b` bulging by `bulge`, as `segs + 1` points. */
export function arc(a: V, b: V, bulge: V, segs: number): V[] {
  const c = a.clone().lerp(b, 0.5).add(bulge);
  return Array.from({ length: segs + 1 }, (_, i) => {
    const t = i / segs;
    return a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * (1 - t) * t).addScaledVector(b, t * t);
  });
}

export function taper(n: number, r0: number, r1: number): number[] {
  return Array.from({ length: n }, (_, i) => r0 + (r1 - r0) * (i / Math.max(1, n - 1)));
}

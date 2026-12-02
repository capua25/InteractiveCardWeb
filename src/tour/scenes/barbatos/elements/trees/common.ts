import * as THREE from "three";
import { addLeaf, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import type { QualityTier } from "@/tour/types";

export type V = THREE.Vector3;
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * Detail per quality tier. Every table is keyed by all three tiers. High: full branching and dense leaf sprays.
 * Medium: about half the limbs/sprays/strands. Low: coarser branching, fewer but larger leaves, thinner tubes
 * (still real 3D, no cards). The number of meshes never changes with the tier: bark and foliage are one mesh each.
 */
/**
 * Volumetric crown detail per tier (poplar and willow, see crown.ts): closed noise-displaced clumps plus small
 * instanced leaves. High: fine clumps, the most leaves. Medium: coarser clumps, about half the leaf instances.
 * Low: coarse clumps only, no instanced leaves (cheap).
 */
export type CrownDetail = {
  sub: 0 | 1 | 2; // icosphere subdivisions of the visible clumps (20 / 80 / 320 triangles)
  coreSub: 0 | 1 | 2; // same for the interior core clumps of a column
  levels: number; // poplar: clump levels along the leader
  ring: number; // poplar: clumps per level around the leader
  leaves: number; // leaf instances per visible clump (0 = none)
  drapes: number; // willow: hanging masses per limb
  strands: number; // willow: whips per tree
  strandLeaves: number; // willow: leaf instances per whip
};

export type TierDetail = {
  crown: CrownDetail;
  density: number; // multiplier on limb and spray counts (species base counts are the high values)
  sides: { trunk: number; limb: number; twig: number }; // radial segments of the tubes
  segs: number; // segments along a limb
  sprays: number; // leaf sprays along each limb
  leaves: number; // leaves per spray
  leafScale: number; // leaf size multiplier (low: fewer, larger leaves keep crowns full)
  strands: number; // willow whips per tree
  strandLeaves: number; // leaves per whip
  blades: number; // flax blades per plant
  bladeRows: number; // rows along a flax blade
  leafShadows: boolean; // does foliage cast shadows
};

export const TREE_DETAIL = {
  high: { crown: { sub: 1, coreSub: 0, levels: 10, ring: 2, leaves: 40, drapes: 4, strands: 110, strandLeaves: 18 }, density: 1, sides: { trunk: 7, limb: 4, twig: 3 }, segs: 3, sprays: 4, leaves: 5, leafScale: 1, strands: 60, strandLeaves: 9, blades: 14, bladeRows: 7, leafShadows: true },
  medium: { crown: { sub: 1, coreSub: 0, levels: 5, ring: 2, leaves: 38, drapes: 3, strands: 60, strandLeaves: 10 }, density: 0.6, sides: { trunk: 6, limb: 3, twig: 3 }, segs: 2, sprays: 3, leaves: 4, leafScale: 1.3, strands: 34, strandLeaves: 6, blades: 9, bladeRows: 5, leafShadows: true },
  low: { crown: { sub: 0, coreSub: 0, levels: 4, ring: 2, leaves: 0, drapes: 2, strands: 20, strandLeaves: 0 }, density: 0.36, sides: { trunk: 5, limb: 3, twig: 3 }, segs: 2, sprays: 2, leaves: 3, leafScale: 1.5, strands: 16, strandLeaves: 3, blades: 6, bladeRows: 4, leafShadows: false },
} as const satisfies Record<QualityTier, TierDetail>;

export const BARK = new THREE.Color("#6b645a");
export const PALETTES = {
  poplar: ["#4a7a35", "#55883a", "#3f6a2e", "#6d9a44", "#5f8a35"].map((c) => new THREE.Color(c)),
  young: ["#5f9040", "#6fa047", "#4f7e35", "#82aa4c"].map((c) => new THREE.Color(c)),
  willow: ["#7d9d3f", "#8fae4a", "#6f8f38", "#a0b857"].map((c) => new THREE.Color(c)),
  photinia: ["#a3281f", "#c0392b", "#6c2a1c", "#2f4a26", "#b4321f"].map((c) => new THREE.Color(c)),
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

/** Point at fraction `u` (0…1) along a polyline, by point index interpolation. */
export function pointAt(pts: V[], u: number): V {
  const f = Math.min(1, Math.max(0, u)) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  return pts[i].clone().lerp(pts[i + 1], f - i);
}

export function taper(n: number, r0: number, r1: number): number[] {
  return Array.from({ length: n }, (_, i) => r0 + (r1 - r0) * (i / Math.max(1, n - 1)));
}

export type SprayOptions = { at: V; dir: V; size: number; palette: readonly THREE.Color[]; crown: V; bend?: number; spread?: number; aspect?: number; count: number };

/** Cluster of `count` leaves fanned around `dir` from `at`: the foliage unit sitting on a twig tip. */
export function spray(kit: TreeKit, R: () => number, o: SprayOptions): void {
  kit.sprays.push(o.at.clone());
  const d = o.dir.clone().normalize();
  for (let i = 0; i < o.count; i++) {
    const dir = d.clone().addScaledVector(unit(R), o.spread ?? 0.9).normalize();
    const length = o.size * (0.8 + 0.4 * R());
    addLeaf(kit.foliage, {
      base: o.at.clone().addScaledVector(unit(R), o.size * 0.12),
      dir, up: unit(R), length, width: length * (o.aspect ?? 0.8), fold: 0.5, color: pick(R, o.palette), crown: o.crown, bend: o.bend ?? 0.65,
    });
  }
}

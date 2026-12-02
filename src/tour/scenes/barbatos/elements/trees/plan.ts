import * as THREE from "three";
import { rng } from "@/tour/engine/textures";
import type { QualityTier } from "@/tour/types";
import type { BarbatosLayout } from "../../layout";
import manifest from "./tree-manifest.json";

// Where each ez-tree goes (scripts/trees builds the variants; the positions come from the layout, never from here) and
// how it is sized: a variant is 1 m high with its trunk at the origin, so a tree is a height, a yaw and a horizontal
// squeeze. The squeeze keeps a crown inside the footprint the layout reserves for it, so the clearance tests of the
// layout (lot, building, fire pit) stay true for the real geometry.

export type Species = "poplar" | "broadleaf" | "willow" | "neighbour";
export type Planted = {
  species: Species;
  variant: string; // GLB file name without extension
  x: number;
  z: number;
  height: number; // m
  squeeze: number; // horizontal scale relative to the height
  yaw: number;
  tint: THREE.Color; // multiplier of the leaves' colour (linear)
};

type VariantInfo = { species: string; tier: string; radius: number; bytes: number; triangles: number };
const VARIANTS = manifest.variants as Record<string, VariantInfo>;

/** Quality tier of the park trees -> which variant tier to load. */
export const VARIANT_TIER: Record<QualityTier, "full" | "light" | "lite"> = { high: "full", medium: "light", low: "lite" };
/** The neighbours' trees are only seen from afar: light on high, the cheapest on medium and low (low also plants fewer). */
export const NEIGHBOUR_TIER: Record<QualityTier, "light" | "lite"> = { high: "light", medium: "lite", low: "lite" };

/** Variant ids (sorted) of a species and variant tier. */
export function variantsOf(species: Species, tier: string): string[] {
  return Object.keys(VARIANTS).filter((id) => VARIANTS[id].species === species && VARIANTS[id].tier === tier).sort();
}
/** Crown radius of a variant, per metre of height (farthest vertex from the trunk axis). */
export const crownPerMetre = (variant: string): number => VARIANTS[variant].radius;
export const variantBytes = (variant: string): number => VARIANTS[variant].bytes;

/** Footprint of a poplar on the left wall: an ellipse of 1 m across the lot and up to 1.3 m along the wall (less for the
 * last one, which does not reach the back wall). Each poplar is squeezed (plan below) so its crown circle fits it. */
export function poplarFootprint(l: BarbatosLayout, z: number): { rx: number; rz: number } {
  return { rx: PLAN.poplar.footprint, rz: Math.min(1.3, z - l.lot.zBack - 0.5) };
}

/** Horizontal radius of a planted tree's crown in metres. */
export const crownRadius = (t: Planted): number => crownPerMetre(t.variant) * t.height * t.squeeze;

// Design numbers (m). Footprints are the crown radii the layout reserves (see treeCrowns in ../vegetation.ts).
export const PLAN = {
  poplar: { heightScale: 0.93, jitter: 0.03, footprint: 1.0, squeeze: 1, lowEvery: 2 },
  wallRow: { reach: 1.26 }, // footprint = layout radius x reach
  sapling: { crownRadius: 0.28 }, // footprint = height x crownRadius
  lawn: { heightScale: 0.76, squeeze: 0.8 },
  willow: { footprint: 1.54, squeeze: 0.62 },
  photinia: { footprint: 1.3, squeeze: 0.8 },
  backdrop: { spacing: { back: 5.5, side: 6, low: 1.5 }, reach: 5, heights: [7.5, 4], squeeze: 0.78, gap: [0.6, 1.6] },
} as const;

const SEED = 23;
const LEAF = {
  poplar: new THREE.Color(1, 1, 1),
  broadleaf: new THREE.Color(1.04, 1.04, 0.92),
  willow: new THREE.Color(1.4, 1.3, 0.9),
  photinia: new THREE.Color(1.9, 0.62, 0.5),
  neighbour: new THREE.Color(0.72, 0.82, 0.62),
};
const shade = (c: THREE.Color, R: () => number, spread = 0.16) => c.clone().multiplyScalar(1 - spread + 2 * spread * R());

/** Tree of `species` with its crown fitted to `footprint` (m) at the given squeeze; picks variants in rotation. */
function plant(species: Species, variants: string[], i: number, x: number, z: number, height: number, squeeze: number, footprint: number, tint: THREE.Color, R: () => number): Planted {
  const variant = variants[i % variants.length];
  const fit = footprint / (crownPerMetre(variant) * height);
  return { species, variant, x, z, height, squeeze: Math.min(squeeze, fit), yaw: R() * Math.PI * 2, tint };
}

/** Park trees of the lot (poplars, wall row, saplings, lawn trees, willows, photinia) for a quality tier. */
export function parkTrees(l: BarbatosLayout, tier: QualityTier): Planted[] {
  const t = VARIANT_TIER[tier];
  const poplars = variantsOf("poplar", t), broad = variantsOf("broadleaf", t), willows = variantsOf("willow", t);
  const R = rng(SEED);
  const v = l.vegetation;
  const out: Planted[] = [];
  v.poplars.forEach((p, i) => {
    if (tier === "low" && i % PLAN.poplar.lowEvery !== 0) return; // low: every other one (they stand 1.2 m apart), crowns still meet
    const h = p.height * PLAN.poplar.heightScale * (1 - PLAN.poplar.jitter + 2 * PLAN.poplar.jitter * R());
    const f = poplarFootprint(l, p.z);
    out.push(plant("poplar", poplars, i, p.x, p.z, h, PLAN.poplar.squeeze, Math.min(f.rx, f.rz), shade(LEAF.poplar, R), R));
  });
  v.wallRow.forEach((w, i) => out.push(plant("poplar", poplars, i + 1, w.x, w.z, w.height, PLAN.poplar.squeeze, w.radius * PLAN.wallRow.reach, shade(LEAF.poplar, R), R)));
  v.saplings.forEach((s, i) => out.push(plant("broadleaf", broad, i, s.x, s.z, s.height, PLAN.lawn.squeeze, s.height * PLAN.sapling.crownRadius, shade(LEAF.broadleaf, R), R)));
  v.tallSaplings.forEach((s, i) => out.push(plant("broadleaf", broad, i + 1, s.x, s.z, s.height * PLAN.lawn.heightScale, PLAN.lawn.squeeze, s.radius, shade(LEAF.broadleaf, R), R)));
  v.willows.forEach((w, i) => out.push(plant("willow", willows, i, w.x, w.z, w.height, PLAN.willow.squeeze, PLAN.willow.footprint, shade(LEAF.willow, R), R)));
  out.push(plant("broadleaf", broad, 2, v.photinia.x, v.photinia.z, v.photinia.height, PLAN.photinia.squeeze, PLAN.photinia.footprint, shade(LEAF.photinia, R, 0.12), R));
  return out;
}

/**
 * The neighbours' tree line behind the perimeter wall (back and both sides): their trunks stand right behind it, far
 * enough for their crowns to clear the wall's outer face, with crowns 7.5 to 11.5 m high that touch each other.
 */
export function backdropTrees(l: BarbatosLayout, tier: QualityTier): Planted[] {
  const b = PLAN.backdrop;
  const variants = variantsOf("neighbour", NEIGHBOUR_TIER[tier]);
  const R = rng(41);
  const { halfWidth, zBack, zFront, wallThickness } = l.lot;
  const face = wallThickness / 2;
  const more = tier === "low" ? b.spacing.low : 1;
  const out: Planted[] = [];
  const add = (i: number, side: "back" | "left" | "right", along: number) => {
    const height = b.heights[0] + b.heights[1] * R() + (R() < 0.12 ? 2.5 * R() : 0);
    const radius = crownPerMetre(variants[i % variants.length]) * height * b.squeeze;
    const offset = radius + b.gap[0] + (b.gap[1] - b.gap[0]) * R();
    const x = side === "back" ? along : side === "left" ? -halfWidth - face - offset : halfWidth + face + offset;
    const z = side === "back" ? zBack - face - offset : along;
    out.push({ species: "neighbour", variant: variants[i % variants.length], x, z, height, squeeze: b.squeeze, yaw: R() * Math.PI * 2, tint: shade(LEAF.neighbour, R, 0.22) });
  };
  let i = 0;
  for (let x = -halfWidth - b.reach; x <= halfWidth + b.reach; x += b.spacing.back * more) add(i++, "back", x + (R() - 0.5) * 2);
  for (let z = zBack - 5; z <= zFront + 2; z += b.spacing.side * more) {
    add(i++, "left", z + (R() - 0.5) * 2);
    add(i++, "right", z + (R() - 0.5) * 2);
  }
  return out;
}

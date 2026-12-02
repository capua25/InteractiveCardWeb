import * as THREE from "three";
import { addLeaf, addTube, MeshBuffers } from "@/tour/engine/procedural-trees/builder";
import { rng } from "@/tour/engine/textures";
import type { QualityTier } from "@/tour/types";
import { arc, pick, taper, unit, V3 } from "./common";

/** Size of one bush: footprint diameter and total height (m), base at y = 0. */
export const LAVENDER = { width: 0.85, height: 0.8 } as const;

export type LavenderDetail = {
  stems: number; // flower stems per bush
  buds: number; // flower buds along the spike of each stem
  leaves: number; // grey-green strap leaves at the foot of the bush
  sides: number; // radial segments of a stem
};

/** Per tier (all three keyed): full mound on high, about two thirds on medium, a sparse but still 3D tuft on low. */
export const LAVENDER_DETAIL = {
  high: { stems: 22, buds: 7, leaves: 12, sides: 3 },
  medium: { stems: 14, buds: 5, leaves: 8, sides: 3 },
  low: { stems: 9, buds: 4, leaves: 5, sides: 3 },
} as const satisfies Record<QualityTier, LavenderDetail>;

const SEED = 31;
const STEM = new THREE.Color("#6f7f4a");
const LEAF = [new THREE.Color("#7f9168"), new THREE.Color("#8a9b72"), new THREE.Color("#72835b")];
const FLOWER = [new THREE.Color("#a27fd6"), new THREE.Color("#9068c8"), new THREE.Color("#b99ee6"), new THREE.Color("#8466bd")];

/**
 * One lavender bush as real 3D geometry in a single vertex-coloured buffer: thin curved flower stems fanning out of a
 * crown at the ground, each ending in a spike of small folded purple buds, plus grey-green strap leaves around the foot.
 * Deterministic (seeded). Everything stays inside a cylinder of radius `width / 2` and height `height`.
 */
export function lavenderGeometry(tier: QualityTier): THREE.BufferGeometry {
  const d = LAVENDER_DETAIL[tier];
  const R = rng(SEED);
  const buf = new MeshBuffers();
  const reach = LAVENDER.width / 2;
  const crown = V3(0, -LAVENDER.height * 0.3, 0);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < d.stems; i++) {
    const f = (i + 0.5) / d.stems;
    const az = phase + i * 2.39996 + (R() - 0.5) * 0.3; // golden angle: even spread without rows
    const out = V3(Math.cos(az), 0, Math.sin(az));
    // outer stems lean farther and end lower: a mound, not a broom
    const spread = reach * (0.3 + 0.62 * Math.sqrt(f)) * (0.9 + 0.1 * R());
    const top = LAVENDER.height * (0.97 - 0.3 * f) * (0.94 + 0.06 * R());
    const base = V3(out.x * 0.03, 0, out.z * 0.03);
    const tip = V3(out.x * spread, top, out.z * spread);
    const pts = arc(base, tip, V3(out.x * 0.02, 0, out.z * 0.02), 2);
    addTube(buf, pts, taper(pts.length, 0.006, 0.0035), d.sides, STEM);
    // flower spike: buds packed along the last 38% of the stem, pointing along the stem and a little outward
    const axis = tip.clone().sub(pts[1]).normalize();
    for (let b = 0; b < d.buds; b++) {
      const t = 1 - 0.38 * (b / d.buds);
      const at = base.clone().lerp(tip, t).addScaledVector(unit(R), 0.008);
      addLeaf(buf, {
        base: at, dir: axis.clone().addScaledVector(unit(R), 0.55).normalize(), up: unit(R),
        length: 0.08 * (1 - 0.35 * (b / d.buds)), width: 0.05, fold: 0.6, color: pick(R, FLOWER), crown, bend: 0.5,
      });
    }
  }
  for (let i = 0; i < d.leaves; i++) {
    const az = phase + (i / d.leaves) * Math.PI * 2 + (R() - 0.5) * 0.4;
    const dir = V3(Math.cos(az) * 0.8, 0.6 + 0.3 * R(), Math.sin(az) * 0.8).normalize();
    const length = 0.26 + 0.1 * R();
    addLeaf(buf, {
      base: V3(Math.cos(az) * 0.03, 0.01, Math.sin(az) * 0.03), dir, up: unit(R),
      length, width: 0.03, fold: 0.5, color: pick(R, LEAF), crown, bend: 0.5,
    });
  }
  // the lean/arc never goes past the declared footprint; clamp the few vertices (spike buds) that overshoot
  const max = reach, maxY = LAVENDER.height;
  buf.mapFrom(0, (p) => {
    const r = Math.hypot(p.x, p.z);
    if (r > max) { p.x *= max / r; p.z *= max / r; }
    p.y = Math.min(Math.max(p.y, 0.005), maxY);
  });
  return buf.geometry();
}

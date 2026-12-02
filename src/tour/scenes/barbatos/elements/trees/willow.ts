import * as THREE from "three";
import { addLeaf, ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, PALETTES, pick, pointAt, taper, type TierDetail, unit, V3 } from "./common";

export type WillowSpec = {
  x: number;
  z: number;
  trunkRadius: number;
  trunkHeight: number; // where the trunk forks into limbs
  crownY: number; // height of the limb tips' arch
  reach: number; // horizontal reach of the limbs
  hangTo: number; // lowest the whips hang (m above grass)
  footprint: number; // clamp radius
};

const WHIP = new THREE.Color("#8a9c4d");
const TRUNK = new THREE.Color("#5f574c");

/**
 * Weeping willow: short trunk forking into arching limbs, and from the limbs many thin pendulous whips (tapered
 * 3D tubes, gently swaying) hanging nearly to the grass, each carrying pairs of narrow lanceolate leaves.
 */
export function willow(kit: TreeKit, R: () => number, d: TierDetail, s: WillowSpec): void {
  const m = kit.mark();
  const crown = V3(s.x, s.crownY * 0.8, s.z);
  const fork = V3(s.x, s.trunkHeight, s.z);
  const trunk = [V3(s.x, 0, s.z), V3(s.x + 0.04, s.trunkHeight * 0.5, s.z), fork, V3(s.x, s.crownY * 0.78, s.z)];
  kit.tube(trunk, taper(4, s.trunkRadius, s.trunkRadius * 0.3), d.sides.trunk, TRUNK);

  const nLimbs = d.density >= 0.9 ? 5 : 4;
  const whipsPerLimb = Math.ceil(d.strands / nLimbs);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < nLimbs; i++) {
    const az = phase + (i / nLimbs) * Math.PI * 2 + (R() - 0.5) * 0.4;
    const out = V3(Math.cos(az), 0, Math.sin(az));
    const tip = fork.clone().addScaledVector(out, s.reach).add(V3(0, s.crownY - s.trunkHeight, 0));
    const pts = arc(fork, tip, V3(0, s.reach * 0.25, 0), 3);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.45, s.trunkRadius * 0.12), d.sides.limb, TRUNK);

    for (let w = 0; w < whipsPerLimb; w++) {
      const u = 0.3 + 0.7 * ((w + R() * 0.6) / whipsPerLimb);
      const along = pointAt(pts, u);
      const outward = V3(along.x - s.x, 0, along.z - s.z).normalize();
      const drop = Math.max(0.6, along.y - s.hangTo - R() * 0.35);
      const sway = (R() - 0.5) * 0.25, ph = R() * 6;
      const rows = 5;
      const whip = Array.from({ length: rows }, (_, k) => {
        const t = k / (rows - 1);
        return along.clone().addScaledVector(outward, 0.18 * Math.sqrt(t) + sway * t).add(V3(Math.sin(ph + t * 3) * 0.05 * t, -drop * t, Math.cos(ph + t * 3) * 0.05 * t));
      });
      kit.tube(whip, taper(rows, 0.008, 0.0015), 3, WHIP);
      kit.sprays.push(whip[rows - 1].clone());
      for (let l = 0; l < d.strandLeaves; l++) {
        const t = 0.15 + 0.85 * (l / d.strandLeaves);
        const at = whip[Math.min(rows - 1, Math.floor(t * (rows - 1)))].clone().lerp(whip[Math.min(rows - 1, Math.ceil(t * (rows - 1)))], 0.5);
        const len = 0.24 * d.leafScale * (0.8 + 0.4 * R());
        addLeaf(kit.foliage, {
          base: at, dir: V3(0.5 * (R() - 0.5) + outward.x * 0.3, -1, 0.5 * (R() - 0.5) + outward.z * 0.3), up: unit(R), length: len, width: len * 0.17, fold: 0.3,
          color: pick(R, PALETTES.willow), crown, bend: 0.5,
        });
      }
    }
  }
  kit.confine(m, ellipseClamp(s.x, s.z, s.footprint, s.footprint));
}

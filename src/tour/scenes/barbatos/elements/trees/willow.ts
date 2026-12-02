import * as THREE from "three";
import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, PALETTES, pointAt, taper, type TierDetail, V3 } from "./common";
import { leaf, leavesAlong, stake, type LeafStyle } from "./crown";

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

const WHIP = new THREE.Color("#9fb556");
const TRUNK = new THREE.Color("#6a6350");
/** Young willow leaves: 8 to 12 cm, narrow lanceolate, light green, hanging. */
const LEAF: LeafStyle = { length: [0.08, 0.12], aspect: [0.12, 0.2], palette: PALETTES.youngWillow, up: 0, down: 1 };

/**
 * Young weeping willow as in the photos: a thin trunk with a stake, a few thin limbs arching out, and a soft fringe
 * of thin whips hanging from them down to the grass, each carrying small narrow light-green leaves. Sparse: you see
 * through it.
 */
export function willow(kit: TreeKit, R: () => number, d: TierDetail, s: WillowSpec): void {
  const y = d.young;
  const m = kit.mark();
  const fork = V3(s.x, s.trunkHeight, s.z);
  const trunk = [V3(s.x, 0, s.z), V3(s.x + 0.03, s.trunkHeight * 0.5, s.z), fork, V3(s.x, s.crownY * 0.78, s.z)];
  kit.tube(trunk, taper(4, s.trunkRadius, s.trunkRadius * 0.3), d.sides.trunk, TRUNK);
  stake(kit, s.x, s.z, s.crownY, 0.8);

  const nLimbs = d.density >= 0.9 ? 5 : 4;
  const whipsPerLimb = Math.ceil(y.whips / nLimbs);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < nLimbs; i++) {
    const az = phase + (i / nLimbs) * Math.PI * 2 + (R() - 0.5) * 0.4;
    const out = V3(Math.cos(az), 0, Math.sin(az));
    const tip = fork.clone().addScaledVector(out, s.reach).add(V3(0, s.crownY - s.trunkHeight, 0));
    const pts = arc(fork, tip, V3(0, s.reach * 0.25, 0), 3);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.4, s.trunkRadius * 0.1), d.sides.limb, TRUNK);
    leavesAlong(kit, R, pts, Math.max(2, Math.round(0.9 * y.leafPerM * 0.3)), { ...LEAF, down: 0.2, up: 0.3 }, y.leafScale, 0.5);

    for (let w = 0; w < whipsPerLimb; w++) {
      const u = 0.3 + 0.7 * ((w + R() * 0.6) / whipsPerLimb);
      const along = pointAt(pts, u);
      const outward = V3(along.x - s.x, 0, along.z - s.z).normalize();
      const drop = Math.max(0.5, along.y - s.hangTo - R() * 0.3);
      const sway = (R() - 0.5) * 0.2, ph = R() * 6;
      const rows = 5;
      const whip = Array.from({ length: rows }, (_, r) => {
        const t = r / (rows - 1);
        return along.clone().addScaledVector(outward, 0.14 * Math.sqrt(t) + sway * t).add(V3(Math.sin(ph + t * 3) * 0.04 * t, -drop * t, Math.cos(ph + t * 3) * 0.04 * t));
      });
      kit.tube(whip, taper(rows, 0.006, 0.0012), 3, WHIP);
      kit.sprays.push(whip[rows - 1].clone());
      for (let l = 0; l < y.whipLeaves; l++) {
        const t = 0.15 + 0.85 * ((l + R() * 0.8) / y.whipLeaves);
        const at = pointAt(whip, t);
        const axis = V3(0.5 * (R() - 0.5) + outward.x * 0.3, -1, 0.5 * (R() - 0.5) + outward.z * 0.3);
        leaf(kit, R, at, axis, LEAF, y.leafScale, 0.75 + 0.35 * t);
      }
    }
  }
  kit.confine(m, ellipseClamp(s.x, s.z, s.footprint, s.footprint), ellipseClamp(s.x, s.z, s.footprint - 0.1, s.footprint - 0.1));
}

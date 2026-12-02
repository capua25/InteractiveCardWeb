import * as THREE from "three";
import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { clump, type LeafStyle } from "./crown";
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
/** Willow leaves: 8 to 12 cm, narrow lanceolate, hanging. */
const LEAF: LeafStyle = { length: [0.08, 0.12], aspect: [0.12, 0.2], palette: PALETTES.willow, down: 1 };

/**
 * Weeping willow: short trunk forking into arching limbs. The crown is a low dome of volumetric foliage masses on the
 * limbs; from the limbs hang long, narrow, lumpy masses (the curtain's volume), and between and below them many thin
 * pendulous whips, each carrying small narrow leaves that hang straight down. Leaves sit on the whips and on the
 * hanging masses (high and medium); low keeps masses and whips only.
 */
export function willow(kit: TreeKit, R: () => number, d: TierDetail, s: WillowSpec): void {
  const c = d.crown;
  const m = kit.mark();
  const crown = V3(s.x, s.crownY * 0.75, s.z);
  const crownRadii = V3(s.reach * 1.25, s.crownY * 0.7, s.reach * 1.25);
  const fork = V3(s.x, s.trunkHeight, s.z);
  const trunk = [V3(s.x, 0, s.z), V3(s.x + 0.04, s.trunkHeight * 0.5, s.z), fork, V3(s.x, s.crownY * 0.78, s.z)];
  kit.tube(trunk, taper(4, s.trunkRadius, s.trunkRadius * 0.3), d.sides.trunk, TRUNK);

  const mass = (centre: THREE.Vector3, radii: THREE.Vector3, sub: 0 | 1 | 2, leaves: number) =>
    clump(kit, R, { centre, radii, crown, crownRadii, sub, lump: 0.55, seed: Math.floor(R() * 1e6), color: pick(R, PALETTES.willow).multiplyScalar(0.85) }, leaves, LEAF);

  // cap of the dome over the trunk
  mass(trunk[3].clone(), V3(0.4, 0.24, 0.4), c.sub, c.leaves);

  const nLimbs = d.density >= 0.9 ? 5 : 4;
  const whipsPerLimb = Math.ceil(c.strands / nLimbs);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < nLimbs; i++) {
    const az = phase + (i / nLimbs) * Math.PI * 2 + (R() - 0.5) * 0.4;
    const out = V3(Math.cos(az), 0, Math.sin(az));
    const tip = fork.clone().addScaledVector(out, s.reach).add(V3(0, s.crownY - s.trunkHeight, 0));
    const pts = arc(fork, tip, V3(0, s.reach * 0.25, 0), 3);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.45, s.trunkRadius * 0.12), d.sides.limb, TRUNK);

    // dome masses on the limb (middle and tip)
    for (const u of [0.55, 1]) mass(pointAt(pts, u), V3(0.22 + 0.06 * R(), 0.16 + 0.04 * R(), 0.22 + 0.06 * R()), c.sub, c.leaves);

    // hanging masses: long narrow lumpy drapes on a stiff core strand; the clump centre sits on the strand
    for (let k = 0; k < c.drapes; k++) {
      const along = pointAt(pts, 0.3 + (0.7 * (k + 0.3 + 0.4 * R())) / c.drapes);
      const outward = V3(along.x - s.x, 0, along.z - s.z).normalize();
      const drop = Math.max(0.7, along.y - s.hangTo - 0.55 - R() * 0.35);
      const top = along.clone().addScaledVector(outward, 0.08);
      const mid = top.clone().addScaledVector(outward, 0.1).add(V3(0, -drop * 0.5, 0));
      const end = top.clone().addScaledVector(outward, 0.12).add(V3(0, -drop, 0));
      kit.tube([top, mid, end], taper(3, 0.012, 0.003), 3, WHIP);
      // the lumpy mass is a string of beads along the strand, narrowing downward and wobbling sideways
      const w = 0.07 + 0.035 * R();
      const path = [top, mid, end];
      for (let b = 0; b < 3; b++) {
        const at = pointAt(path, 0.2 + 0.3 * b);
        const bw = w * (1 - 0.22 * b);
        mass(at, V3(bw, drop * 0.17, bw), Math.max(0, c.sub - 1) as 0 | 1, Math.round(c.leaves * 0.5));
      }
    }

    // whips: many thin pendulous strands
    for (let w = 0; w < whipsPerLimb; w++) {
      const u = 0.3 + 0.7 * ((w + R() * 0.6) / whipsPerLimb);
      const along = pointAt(pts, u);
      const outward = V3(along.x - s.x, 0, along.z - s.z).normalize();
      const drop = Math.max(0.6, along.y - s.hangTo - R() * 0.35);
      const sway = (R() - 0.5) * 0.25, ph = R() * 6;
      const rows = 5;
      const whip = Array.from({ length: rows }, (_, r) => {
        const t = r / (rows - 1);
        return along.clone().addScaledVector(outward, 0.18 * Math.sqrt(t) + sway * t).add(V3(Math.sin(ph + t * 3) * 0.05 * t, -drop * t, Math.cos(ph + t * 3) * 0.05 * t));
      });
      kit.tube(whip, taper(rows, 0.008, 0.0015), 3, WHIP);
      kit.sprays.push(whip[rows - 1].clone());
      for (let l = 0; l < c.strandLeaves; l++) {
        const t = 0.12 + 0.88 * ((l + R() * 0.8) / c.strandLeaves);
        const at = pointAt(whip, t);
        const length = LEAF.length[0] + (LEAF.length[1] - LEAF.length[0]) * R();
        const axis = V3(0.5 * (R() - 0.5) + outward.x * 0.3, -1, 0.5 * (R() - 0.5) + outward.z * 0.3);
        const color = pick(R, PALETTES.willow).multiplyScalar(0.7 + 0.5 * t);
        kit.leaves.add(at.addScaledVector(unit(R), 0.01), axis, unit(R), length, length * (LEAF.aspect[0] + (LEAF.aspect[1] - LEAF.aspect[0]) * R()), color);
      }
    }
  }
  kit.confine(m, ellipseClamp(s.x, s.z, s.footprint, s.footprint), ellipseClamp(s.x, s.z, s.footprint - 0.1, s.footprint - 0.1));
}

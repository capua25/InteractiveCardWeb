import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, BARK, GOLDEN, PALETTES, pointAt, taper, type TierDetail, V3 } from "./common";
import { leaf, leavesAlong, stake, type LeafStyle } from "./crown";

export type YoungSpec = {
  x: number;
  z: number;
  height: number;
  radius: number; // crown (footprint) radius
  trunkRadius: number;
  limbs: number; // limb count at the high tier
  startFrac: number; // first limb height / height
  twigs: number; // side twigs per limb at the high tier
};

/** Young deciduous lawn tree: light green leaves of 6 to 10 cm. */
const LEAF: LeafStyle = { length: [0.06, 0.1], aspect: [0.6, 0.9], palette: PALETTES.youngLawn, up: 0.3, down: 0 };

/**
 * Spindly young lawn tree as in the photos: a thin leader with a stake, a few thin limbs fanning up and out from
 * `startFrac` of its height, short twigs on them, and small light leaves scattered along the limbs: an open crown with
 * plenty of sky through it, no masses.
 */
export function youngTree(kit: TreeKit, R: () => number, d: TierDetail, s: YoungSpec): void {
  const y = d.young;
  const m = kit.mark();
  const trunk = Array.from({ length: 4 }, (_, i) => V3(s.x + 0.025 * Math.sin(i * 2 + s.z), (s.height * 0.98 * i) / 3, s.z + 0.025 * Math.cos(i * 1.4 + s.x)));
  kit.tube(trunk, taper(4, s.trunkRadius, s.trunkRadius * 0.2), d.sides.trunk, BARK);
  stake(kit, s.x, s.z, s.height, 2.4 + s.x);

  const n = Math.max(4, Math.round(s.limbs * y.branches));
  const twigs = Math.round(s.twigs * y.twigs);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1);
    const y0 = s.height * (s.startFrac + (0.9 - s.startFrac) * f);
    const az = phase + i * GOLDEN;
    const reach = s.radius * 0.7 * (0.65 + 0.35 * R()) * (1 - 0.45 * f);
    const from = pointAt(trunk, y0 / (s.height * 0.98));
    const tip = from.clone().add(V3(Math.cos(az) * reach, Math.min(s.radius * (0.35 + 0.3 * R()), s.height - y0), Math.sin(az) * reach));
    const pts = arc(from, tip, V3(0, s.radius * 0.12, 0), d.segs);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.4, s.trunkRadius * 0.08), d.sides.limb, BARK);
    kit.sprays.push(tip.clone());
    leavesAlong(kit, R, pts, Math.max(3, Math.round(Math.hypot(reach, s.radius * 0.5) * y.leafPerM * 0.7)), LEAF, y.leafScale, 0.3);
    for (let k = 0; k < twigs; k++) {
      const at = pointAt(pts, 0.4 + 0.4 * (k / Math.max(1, twigs)));
      const side = V3(Math.cos(az + (k % 2 ? 1 : -1) * 1.1), 0.5, Math.sin(az + (k % 2 ? 1 : -1) * 1.1)).normalize();
      const end = at.clone().addScaledVector(side, s.radius * 0.28);
      const tw = arc(at, end, V3(0, 0.03, 0), 2);
      kit.tube(tw, taper(3, s.trunkRadius * 0.14, s.trunkRadius * 0.05), d.sides.twig, BARK);
      leavesAlong(kit, R, tw, Math.max(2, Math.round(0.4 * y.leafPerM * 0.7)), LEAF, y.leafScale, 0.3);
    }
  }
  const top = trunk[3];
  kit.sprays.push(top.clone());
  for (let i = 0; i < Math.max(3, Math.round(y.leafPerM * 0.1)); i++) leaf(kit, R, top.clone().add(V3((R() - 0.5) * 0.08, -R() * 0.15, (R() - 0.5) * 0.08)), V3((R() - 0.5), 1, (R() - 0.5)), LEAF, y.leafScale);
  kit.confine(m, ellipseClamp(s.x, s.z, s.radius, s.radius), ellipseClamp(s.x, s.z, s.radius - 0.1, s.radius - 0.1));
}

import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, BARK, GOLDEN, PALETTES, pointAt, taper, type TierDetail, V3 } from "./common";
import { leaf, leavesAlong, stake, type LeafStyle } from "./crown";

export type ColumnSpec = {
  x: number;
  z: number;
  top: number; // height of the tip
  rx: number; // footprint semi-axis across the wall (x)
  rz: number; // footprint semi-axis along the wall (z)
  limbs: number; // branch count at the high tier
  trunkRadius: number;
};

/** Young poplar leaves: 5 to 8 cm, broad, light yellow-green, held up and out. */
const LEAF: LeafStyle = { length: [0.05, 0.08], aspect: [0.7, 0.95], palette: PALETTES.youngPoplar, up: 0.6, down: 0 };
const HALF_WIDTH = 0.11; // reach of the lowest branch as a fraction of height: crown width stays well under 0.35 of the height

/**
 * Young Lombardy poplar as in the photos: a thin sinuous leader (3 to 6 cm) with a stake beside it, and a few thin
 * upright branches (shorter toward the tip, so the crown is a slim spindle) carrying small light leaves, with the
 * sky visible through it. Clamped to the declared elliptical footprint.
 */
export function column(kit: TreeKit, R: () => number, d: TierDetail, s: ColumnSpec): void {
  const y = d.young;
  const m = kit.mark();
  const H = s.top;
  const trunk = Array.from({ length: 5 }, (_, i) => V3(s.x + 0.03 * Math.sin(i * 1.7 + s.z), (H * 0.98 * i) / 4, s.z + 0.03 * Math.cos(i * 1.3 + s.x)));
  kit.tube(trunk, taper(5, s.trunkRadius, s.trunkRadius * 0.2), d.sides.trunk, BARK);
  stake(kit, s.x, s.z, H, Math.atan2(0, 1) + 0.4 * Math.sin(s.z));

  const n = Math.max(5, Math.round(s.limbs * y.branches));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; // 0 lowest ... 1 top
    const y0 = H * (0.28 + 0.66 * t);
    const az = i * GOLDEN + (R() - 0.5) * 0.5;
    const len = H * (0.26 * (1 - t) ** 0.8 + 0.1) * (0.85 + 0.3 * R());
    const lean = Math.min(HALF_WIDTH * H * (1 - 0.6 * t) * (0.7 + 0.3 * R()), len * 0.6);
    const from = pointAt(trunk, y0 / (H * 0.98));
    const tip = from.clone().add(V3(Math.cos(az) * lean, Math.sqrt(Math.max(0.01, len * len - lean * lean)), Math.sin(az) * lean));
    const pts = arc(from, tip, V3(Math.cos(az) * 0.03, 0.02, Math.sin(az) * 0.03), 2);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.4, s.trunkRadius * 0.08), d.sides.limb, BARK);
    kit.sprays.push(tip.clone());
    leavesAlong(kit, R, pts, Math.max(3, Math.round(len * y.leafPerM * 0.33)), LEAF, y.leafScale, 0.2);
    if (y.twigs > 0 && t < 0.85) {
      const at = pointAt(pts, 0.5);
      const end = at.clone().add(V3(Math.cos(az + 1.2) * 0.12, 0.14, Math.sin(az + 1.2) * 0.12));
      const tw = arc(at, end, V3(0, 0.02, 0), 2);
      kit.tube(tw, taper(3, s.trunkRadius * 0.15, s.trunkRadius * 0.05), d.sides.twig, BARK);
      leavesAlong(kit, R, tw, Math.max(2, Math.round(0.12 * y.leafPerM)), LEAF, y.leafScale, 0.3);
    }
  }
  // leader tip: a small tuft
  const top = trunk[4];
  kit.sprays.push(top.clone());
  for (let i = 0; i < Math.max(3, Math.round(y.leafPerM * 0.1)); i++) leaf(kit, R, top.clone().add(V3((R() - 0.5) * 0.06, -R() * 0.2, (R() - 0.5) * 0.06)), V3((R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8), LEAF, y.leafScale);
  kit.confine(m, ellipseClamp(s.x, s.z, s.rx, s.rz), ellipseClamp(s.x, s.z, s.rx - 0.1, s.rz - 0.1));
}

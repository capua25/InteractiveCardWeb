import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, BARK, GOLDEN, PALETTES, spray, taper, type TierDetail, V3 } from "./common";

export type ColumnSpec = {
  x: number;
  z: number;
  top: number; // height of the crown tip
  rx: number; // footprint semi-axis across the wall (x)
  rz: number; // footprint semi-axis along the wall (z)
  limbs: number; // limb count at the high tier
  trunkRadius: number;
  leaf: number; // leaf size at the high tier (m)
};

/**
 * Columnar (Lombardy) poplar: a tapered, slightly sinuous leader with ascending limbs in a golden-angle spiral, each
 * reaching to an envelope that is widest around the middle and narrows to the tip. Leaf sprays sit along and at the
 * end of every limb. Everything is clamped to the declared elliptical footprint.
 */
export function column(kit: TreeKit, R: () => number, d: TierDetail, s: ColumnSpec): void {
  const m = kit.mark();
  const centre = V3(s.x, s.top * 0.5, s.z);
  const trunkPts = Array.from({ length: 5 }, (_, i) => {
    const y = (s.top * 0.97 * i) / 4;
    return V3(s.x + 0.03 * Math.sin(i * 1.7 + s.z), y, s.z + 0.03 * Math.cos(i * 1.3 + s.x));
  });
  kit.tube(trunkPts, taper(5, s.trunkRadius, s.trunkRadius * 0.18), d.sides.trunk, BARK);

  const n = Math.max(5, Math.round(s.limbs * d.density));
  const perLimb = d.sprays + 1;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); // from the lowest limb (25 cm) to the tip limb
    const y0 = 0.25 + (s.top * 0.96 - 0.25) * t;
    const frac = y0 / s.top;
    const az = i * GOLDEN + (R() - 0.5) * 0.5;
    const cx = Math.cos(az), sz = Math.sin(az);
    const edge = 1 / Math.sqrt((cx / s.rx) ** 2 + (sz / s.rz) ** 2);
    const reach = edge * 0.92 * (0.28 + 0.72 * Math.sin(Math.PI * Math.min(1, frac)) ** 0.6);
    const from = V3(s.x, y0, s.z);
    const tip = V3(s.x + cx * reach, Math.min(s.top, y0 + reach * 1.5), s.z + sz * reach);
    const pts = arc(from, tip, V3(cx * reach * 0.12, reach * 0.3, sz * reach * 0.12), d.segs);
    kit.tube(pts, taper(pts.length, 0.03 * (1 - 0.5 * frac), 0.004), d.sides.limb, BARK);
    const dir = tip.clone().sub(from).normalize();
    for (let k = 0; k < perLimb; k++) {
      const u = 0.12 + (0.88 * k) / (perLimb - 1); // from near the trunk (fills the core) to the tip
      const at = pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))];
      spray(kit, R, { at, dir: dir.clone().add(V3(0, 0.5, 0)), size: s.leaf * d.leafScale, palette: PALETTES.poplar, crown: centre, count: d.leaves, spread: 0.9 });
    }
  }
  // leader tip
  const top = trunkPts[4];
  spray(kit, R, { at: top, dir: V3(0, 1, 0), size: s.leaf * d.leafScale, palette: PALETTES.poplar, crown: centre, count: d.leaves, spread: 0.7 });
  kit.confine(m, ellipseClamp(s.x, s.z, s.rx, s.rz));
}

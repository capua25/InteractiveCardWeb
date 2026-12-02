import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, BARK, GOLDEN, PALETTES, spray, taper, type TierDetail, V3 } from "./common";

export type YoungSpec = {
  x: number;
  z: number;
  height: number;
  radius: number; // crown (footprint) radius
  trunkRadius: number;
  limbs: number; // limb count at the high tier
  startFrac: number; // first limb height / height
  twigs: number; // side twigs per limb at the high tier
  leaf: number; // leaf size at the high tier (m)
};

/**
 * Airy young tree: a thin leader with limbs fanning up and out in a golden-angle spiral from `startFrac` of its
 * height, side twigs on the limbs, and small leaf sprays on the twig and limb tips, leaving daylight between them.
 */
export function youngTree(kit: TreeKit, R: () => number, d: TierDetail, s: YoungSpec): void {
  const m = kit.mark();
  const crown = V3(s.x, s.height * 0.72, s.z);
  const top = V3(s.x, s.height * 0.97, s.z);
  const trunk = Array.from({ length: 4 }, (_, i) => V3(s.x + 0.02 * Math.sin(i * 2 + s.z), (s.height * 0.97 * i) / 3, s.z + 0.02 * Math.cos(i * 1.4 + s.x)));
  kit.tube(trunk, taper(4, s.trunkRadius, s.trunkRadius * 0.2), d.sides.trunk, BARK);

  const n = Math.max(3, Math.round(s.limbs * d.density));
  const twigs = Math.round(s.twigs * d.density);
  const phase = R() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1);
    const y0 = s.height * (s.startFrac + (0.92 - s.startFrac) * f);
    const az = phase + i * GOLDEN;
    const out = V3(Math.cos(az), 0, Math.sin(az));
    const reach = s.radius * (0.65 + 0.25 * R()) * (1 - 0.4 * f);
    const from = V3(s.x, y0, s.z);
    const tip = from.clone().addScaledVector(out, reach).add(V3(0, s.radius * (0.4 + 0.3 * R()), 0));
    const pts = arc(from, tip, V3(0, s.radius * 0.18, 0), d.segs);
    kit.tube(pts, taper(pts.length, s.trunkRadius * 0.5, s.trunkRadius * 0.1), d.sides.limb, BARK);
    const dir = tip.clone().sub(from).normalize();
    spray(kit, R, { at: tip, dir: dir.clone().add(V3(0, 0.4, 0)), size: s.leaf * d.leafScale, palette: PALETTES.young, crown, count: d.leaves });
    for (let k = 0; k < twigs; k++) {
      const u = 0.45 + 0.4 * ((k + R() * 0.5) / Math.max(1, twigs));
      const at = pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))];
      const side = dir.clone().applyAxisAngle(V3(0, 1, 0), (k % 2 ? 1 : -1) * (0.7 + 0.5 * R())).add(V3(0, 0.3, 0)).normalize();
      const end = at.clone().addScaledVector(side, s.radius * 0.35);
      const tw = arc(at, end, V3(0, 0.05, 0), 2);
      kit.tube(tw, taper(3, s.trunkRadius * 0.16, s.trunkRadius * 0.05), d.sides.twig, BARK);
      spray(kit, R, { at: end, dir: side, size: s.leaf * 0.85 * d.leafScale, palette: PALETTES.young, crown, count: d.leaves });
    }
  }
  spray(kit, R, { at: top, dir: V3(0, 1, 0), size: s.leaf * d.leafScale, palette: PALETTES.young, crown, count: d.leaves, spread: 0.7 });
  kit.confine(m, ellipseClamp(s.x, s.z, s.radius, s.radius));
}

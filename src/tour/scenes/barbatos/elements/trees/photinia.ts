import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { arc, BARK, PALETTES, pointAt, spray, taper, type TierDetail, V3 } from "./common";

export type ShrubSpec = {
  x: number;
  z: number;
  height: number;
  stems: number;
  stemRadius: number;
  tipSpread: number;
  foliageFrom: number; // fraction of the height below which stems are bare
  footprint: number;
  leaf: number;
  sprays: number; // leaf sprays at the high tier (two per side branch)
};

/** Photinia: several stems opening upward from the foot, red and green leaf sprays only on the upper two thirds. */
export function photinia(kit: TreeKit, R: () => number, d: TierDetail, s: ShrubSpec): void {
  const m = kit.mark();
  const crown = V3(s.x, s.height * 0.68, s.z);
  const phase = R() * Math.PI * 2;
  const stems = Array.from({ length: s.stems }, (_, i) => {
    const a = phase + (i / s.stems) * Math.PI * 2 + (R() - 0.5) * 0.4;
    const base = V3(s.x + Math.cos(a) * 0.08, 0, s.z + Math.sin(a) * 0.08);
    const tip = V3(s.x + Math.cos(a) * s.tipSpread, s.height * (0.88 + R() * 0.1), s.z + Math.sin(a) * s.tipSpread);
    const pts = arc(base, tip, V3(Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45), d.segs + 1);
    kit.tube(pts, taper(pts.length, s.stemRadius, s.stemRadius * 0.3), d.sides.trunk, BARK);
    return { pts, a };
  });
  // side branches off every stem (more of them toward the top), each ending in leaf sprays: a vase-shaped bush, not poles
  const perStem = Math.max(3, Math.round((s.sprays * d.density) / (s.stems * 2)));
  for (const { pts, a } of stems) {
    for (let j = 0; j < perStem; j++) {
      const t = s.foliageFrom + (0.97 - s.foliageFrom) * ((j + 0.5 + (R() - 0.5) * 0.6) / perStem);
      const p = pointAt(pts, t);
      const ang = a + (R() - 0.5) * 2.2;
      const out = V3(Math.cos(ang), 0.45, Math.sin(ang)).normalize();
      const end = p.clone().addScaledVector(out, 0.3 + 0.35 * R() * (1.2 - t));
      const tw = arc(p, end, V3(0, 0.06, 0), 2);
      kit.tube(tw, taper(3, s.stemRadius * 0.35, s.stemRadius * 0.1), d.sides.twig, BARK);
      const size = s.leaf * d.leafScale;
      spray(kit, R, { at: end, dir: out, size, palette: PALETTES.photinia, crown, count: d.leaves, aspect: 0.55 });
      spray(kit, R, { at: tw[1], dir: out, size: size * 0.9, palette: PALETTES.photinia, crown, count: d.leaves, aspect: 0.55 });
    }
  }
  kit.confine(m, ellipseClamp(s.x, s.z, s.footprint, s.footprint));
}

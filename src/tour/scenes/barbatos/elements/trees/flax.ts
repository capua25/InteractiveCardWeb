import { addBlade, ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { PALETTES, type TierDetail, V3 } from "./common";

export type FlaxSpec = { x: number; z: number; height: number; variegated: boolean; reach: number; width: number; yaw: number };

/**
 * Phormium (New Zealand flax): a fan of stiff strap blades from a crown at the ground, upright in the middle and
 * arching outward at the sides with drooping tips. Bronze plants are dark; the variegated one is green with cream
 * centres. Each blade is a keeled 3D ribbon.
 */
export function flax(kit: TreeKit, R: () => number, d: TierDetail, s: FlaxSpec): void {
  const m = kit.mark();
  for (let i = 0; i < d.blades; i++) {
    const f = i / Math.max(1, d.blades - 1);
    const az = s.yaw + i * 2.4 + (R() - 0.5) * 0.3;
    const out = V3(Math.cos(az), 0, Math.sin(az));
    const lean = i === 0 ? 0.03 : 0.12 + 0.88 * f; // 0 upright … 1 widest arch
    const h = i === 0 ? s.height : s.height * (0.55 + 0.4 * (1 - f * 0.6) * (0.8 + 0.2 * R()));
    const base = V3(s.x + out.x * 0.04, 0, s.z + out.z * 0.04);
    const dist = s.reach * lean;
    const p = [base, base.clone().add(V3(0, h * 0.5, 0)).addScaledVector(out, dist * 0.15), base.clone().add(V3(0, h * 0.88, 0)).addScaledVector(out, dist * 0.55), base.clone().add(V3(0, h * (i === 0 ? 1 : 0.95 - 0.35 * lean), 0)).addScaledVector(out, dist)];
    const path = Array.from({ length: d.bladeRows }, (_, k) => {
      const t = k / (d.bladeRows - 1), u = 1 - t;
      return p[0].clone().multiplyScalar(u * u * u).addScaledVector(p[1], 3 * u * u * t).addScaledVector(p[2], 3 * u * t * t).addScaledVector(p[3], t * t * t);
    });
    path[0].y = 0;
    const widths = path.map((_, k) => {
      const t = k / (d.bladeRows - 1);
      return s.width * (0.55 + 0.45 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5)) * (1 - 0.85 * t ** 3);
    });
    const side = V3(-out.z, 0, out.x);
    const edge = s.variegated ? PALETTES.flaxGreen.clone().multiplyScalar(0.85 + 0.3 * R()) : PALETTES.bronzeEdge.clone().multiplyScalar(0.8 + 0.4 * R());
    const centre = s.variegated ? PALETTES.flaxCream.clone().multiplyScalar(0.85 + 0.2 * R()) : PALETTES.bronze.clone().multiplyScalar(0.9 + 0.3 * R());
    addBlade(kit.foliage, path, widths, side, 0.7, edge, centre);
  }
  kit.confine(m, ellipseClamp(s.x, s.z, 0.6, 0.6));
}

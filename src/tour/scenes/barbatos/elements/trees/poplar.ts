import * as THREE from "three";
import { ellipseClamp, type TreeKit } from "@/tour/engine/procedural-trees/builder";
import { clump, type LeafStyle } from "./crown";
import { arc, BARK, GOLDEN, PALETTES, pick, pointAt, taper, type TierDetail, V3 } from "./common";

export type ColumnSpec = {
  x: number;
  z: number;
  top: number; // height of the crown tip
  rx: number; // footprint semi-axis across the wall (x)
  rz: number; // footprint semi-axis along the wall (z)
  limbs: number; // legacy limb count (the crown now follows `CrownDetail.levels`; kept so callers stay unchanged)
  trunkRadius: number;
};

/** Poplar leaves: 5 to 8 cm, broad, held outward and slightly down. */
const LEAF: LeafStyle = { length: [0.05, 0.08], aspect: [0.7, 0.95], palette: PALETTES.poplar, down: 0.5 };
/** Half-width of a columnar crown as a fraction of its height: width / height stays below 0.35 with the leaf fringe. */
const HALF_WIDTH = 0.15;
const LOBE = 1.25; // a displaced clump reaches up to ~1.25x its radius

/** Envelope width factor at `u` (0 = crown base, 1 = tip): slim at both ends, widest below the middle. */
const envelope = (u: number) => 0.2 + 0.8 * Math.sin(Math.PI * Math.min(1, Math.max(0, u)) ** 0.78) ** 0.55;

/**
 * Columnar (Lombardy) poplar. The crown is a column of overlapping volumetric foliage masses: at every level of the
 * leader an interior core clump and a couple of ring clumps at the ends of short ascending limbs, all inside an
 * envelope that is widest below the middle and slim at both ends (crown width <= 0.35 of its height). Small leaves
 * sit on the clump surfaces (high and medium). Everything is clamped to the declared elliptical footprint.
 */
export function column(kit: TreeKit, R: () => number, d: TierDetail, s: ColumnSpec): void {
  const c = d.crown;
  const m = kit.mark();
  const H = s.top;
  const ex = Math.min(HALF_WIDTH * H, 0.84 * s.rx), ez = Math.min(HALF_WIDTH * H, 0.84 * s.rz);
  const yb = Math.min(0.6, 0.14 * H);
  const span = H - yb;
  const crown = V3(s.x, yb + span / 2, s.z);
  const crownRadii = V3(ex * 1.05, span / 2, ez * 1.05);

  const trunk = Array.from({ length: 5 }, (_, i) => {
    const y = (H * 0.97 * i) / 4;
    return V3(s.x + 0.03 * Math.sin(i * 1.7 + s.z), y, s.z + 0.03 * Math.cos(i * 1.3 + s.x));
  });
  kit.tube(trunk, taper(5, s.trunkRadius, s.trunkRadius * 0.18), d.sides.trunk, BARK);

  const mass = (centre: THREE.Vector3, radii: THREE.Vector3, sub: 0 | 1 | 2, leaves: number) =>
    clump(kit, R, { centre, radii, crown, crownRadii, sub, lump: 0.45, seed: Math.floor(R() * 1e6), color: pick(R, PALETTES.poplar) }, leaves, LEAF);

  for (let k = 0; k < c.levels; k++) {
    const u = (k + 0.5) / c.levels;
    const w = envelope(u);
    const y = yb + u * span;
    const spacing = span / c.levels;
    const onLeader = (yy: number) => pointAt(trunk, yy / (H * 0.97));
    const top = k === c.levels - 1;
    // interior core on the leader: mass that blocks see-through and anchors the shading depth
    const core = onLeader(y);
    mass(core, V3(0.6 * ex * w, Math.min(spacing * (top ? 0.85 : 1), (H * 1.02 - y) / LOBE), 0.6 * ez * w), c.coreSub, top ? c.leaves : 0);
    if (top) continue;
    for (let j = 0; j < c.ring; j++) {
      const az = k * GOLDEN + (j * Math.PI * 2) / c.ring + (R() - 0.5) * 0.5;
      const cx = Math.cos(az), cz = Math.sin(az);
      const sz = 0.78 + 0.4 * R();
      const rhx = 0.4 * ex * w * sz, rhz = 0.4 * ez * w * sz;
      const off = 0.7 + 0.3 * R();
      const yy = y + (R() - 0.5) * 0.32;
      const centre = V3(s.x + cx * (ex * w - rhx * LOBE) * off, yy, s.z + cz * (ez * w - rhz * LOBE) * off);
      const ry = Math.min(spacing * 0.8, (H * 1.02 - yy) / LOBE);
      const from = onLeader(Math.max(0.15, yy - 0.2));
      const limb = arc(from, centre, V3(0, 0.1, 0), d.segs);
      kit.tube(limb, taper(limb.length, 0.026 * (1 - 0.5 * u), 0.004), d.sides.limb, BARK);
      mass(centre, V3(rhx, ry, rhz), c.sub, c.leaves);
    }
  }
  // leaves extend a few cm past their base: clamp their bases to a slightly smaller ellipse
  kit.confine(m, ellipseClamp(s.x, s.z, s.rx, s.rz), ellipseClamp(s.x, s.z, s.rx - 0.1, s.rz - 0.1));
}

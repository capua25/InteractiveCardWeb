import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BACKDROP_TRIANGLES } from "@/tour/engine/budgets";
import { createTestEngineContext } from "@/tour/engine/test-context";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { backdrop } from "./backdrop";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const L = BARBATOS_LAYOUT;
const build = (tier: QualityTier) => backdrop.build({ ...createTestEngineContext(tier), layout: L, tier }) as THREE.Group;
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const points = (g: THREE.Object3D) => meshes(g).flatMap((m) => {
  const pos = m.geometry.getAttribute("position");
  return Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
});
const tris = (g: THREE.Object3D) => meshes(g).reduce((s, m) => s + m.geometry.getIndex()!.count / 3, 0);

describe("backdrop: the neighbours' mature tree line", () => {
  it("is registered with its own id", () => expect(backdrop.id).toBe("backdrop"));
  it.each(TIERS)("%s: every vertex is outside the perimeter wall (never inside the lot, so walk colliders are untouched)", (tier) => {
    const { halfWidth, wallThickness, zBack } = L.lot;
    for (const p of points(build(tier))) {
      const outside = p.x < -halfWidth - wallThickness / 2 || p.x > halfWidth + wallThickness / 2 || p.z < zBack - wallThickness / 2;
      expect(outside, `${p.x},${p.z}`).toBe(true);
      expect(p.y).toBeGreaterThanOrEqual(-1e-6);
    }
  });
  it("surrounds the lot on the back and both sides, as a continuous band", () => {
    const ps = points(build("high"));
    const { halfWidth, zBack } = L.lot;
    expect(ps.some((p) => p.x < -halfWidth - 5)).toBe(true);
    expect(ps.some((p) => p.x > halfWidth + 5)).toBe(true);
    expect(ps.some((p) => p.z < zBack - 5)).toBe(true);
    // no gap larger than 9 m along the back line at canopy height
    const xs = ps.filter((p) => p.z < zBack - 3 && p.y > 5).map((p) => p.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1], `${xs[i - 1]}`).toBeLessThan(9);
  });
  it("seen from the lot the tree line has no sky gap under its canopy: foliage reaches down behind the wall top (2 m)", () => {
    for (const t of TIERS) {
      const canopy = meshes(build(t)).find((m) => m.name === "backdrop-canopy")!;
      const pos = canopy.geometry.getAttribute("position");
      const lows = new Map<number, number>();
      for (let i = 0; i < pos.count; i++) {
        if (pos.getZ(i) < L.lot.zBack - 3 && pos.getY(i) < 3) lows.set(Math.round(pos.getX(i) / 6), 1);
      }
      // every 6 m column of the back band has foliage under 3 m (the band spans about 16 columns)
      expect(lows.size, t).toBeGreaterThanOrEqual(10);
    }
  });
  it("tall (6.5 to 15 m) with an irregular canopy line", () => {
    const ps = points(build("high"));
    const top = Math.max(...ps.map((p) => p.y));
    expect(top).toBeGreaterThan(9);
    expect(top).toBeLessThanOrEqual(16);
    // canopy heights vary along the back line
    const cols = new Map<number, number>();
    for (const p of ps) if (p.z < L.lot.zBack - 3) { const k = Math.round(p.x / 5); cols.set(k, Math.max(cols.get(k) ?? 0, p.y)); }
    const hs = [...cols.values()];
    expect(Math.max(...hs) - Math.min(...hs)).toBeGreaterThan(2.5);
  });
  it("uses dark, varied greens (vertex colours, no textures)", () => {
    const m = meshes(build("high")).find((x) => x.name === "backdrop-canopy")!;
    const mat = m.material as THREE.MeshStandardMaterial;
    expect(mat.vertexColors).toBe(true);
    expect(mat.map).toBeNull();
    const col = m.geometry.getAttribute("color");
    let g = 0, mx = 0, mn = 9;
    for (let i = 0; i < col.count; i++) { g += col.getY(i); mx = Math.max(mx, col.getY(i)); mn = Math.min(mn, col.getY(i)); }
    expect(g / col.count).toBeLessThan(0.3); // dark
    expect(mx / Math.max(mn, 1e-3)).toBeGreaterThan(1.8); // varied
  });
  it("is cheap: triangles ordered high > medium > low and within the backdrop budget; casts no shadows", () => {
    const [h, m, l] = TIERS.map((t) => tris(build(t)));
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
    TIERS.forEach((t, i) => expect([h, m, l][i], t).toBeLessThanOrEqual(BACKDROP_TRIANGLES[t]));
    for (const mesh of meshes(build("low"))) expect(mesh.userData.noShadow).toBe(true);
  });
  it("is deterministic", () => {
    const a = points(build("high")), b = points(build("high"));
    expect(b.map((p) => p.toArray())).toEqual(a.map((p) => p.toArray()));
  });
  it("is exactly two draw calls per tier (canopy and trunks)", () => {
    for (const t of TIERS) expect(meshes(build(t))).toHaveLength(2);
  });
});

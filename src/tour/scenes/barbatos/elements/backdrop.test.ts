import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BACKDROP_TRIANGLES } from "@/tour/engine/budgets";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { createDiskTreeSource } from "@/tour/engine/test-tree-source";
import { useTreeSource } from "@/tour/engine/tree-assets";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { backdrop } from "./backdrop";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const L = BARBATOS_LAYOUT;
let restore: () => void;
beforeAll(() => { restore = useTreeSource(createDiskTreeSource()); });
afterAll(() => restore());

const cache = new Map<QualityTier, Promise<THREE.Group>>();
const build = (tier: QualityTier) => {
  let p = cache.get(tier);
  if (!p) {
    const g = backdrop.build({ ...createTestEngineContext(tier), layout: L, tier }) as THREE.Group;
    p = (g.userData.whenLoaded as Promise<void>).then(() => g);
    cache.set(tier, p);
  }
  return p;
};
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
const { halfWidth, wallThickness, zBack } = L.lot;
const outside = (p: THREE.Vector3) => p.x < -halfWidth - wallThickness / 2 || p.x > halfWidth + wallThickness / 2 || p.z < zBack - wallThickness / 2;

describe("backdrop: the neighbours' tree line (ez-tree light variants)", () => {
  it("is registered with its own id; build() is synchronous and empty until the GLBs arrive", async () => {
    expect(backdrop.id).toBe("backdrop");
    const g = backdrop.build({ ...createTestEngineContext("high"), layout: L, tier: "high" });
    expect(meshes(g)).toHaveLength(0);
    await g.userData.whenLoaded;
    expect(meshes(g).length).toBeGreaterThan(0);
  });
  it.each(TIERS)("%s: every vertex is outside the perimeter wall (never inside the lot, so walk colliders are untouched)", async (tier) => {
    const bad = points(await build(tier)).filter((p) => !outside(p) || p.y < -1e-6);
    expect(bad.slice(0, 3)).toEqual([]);
  });
  it("stands right behind the wall: foliage within 2 m of the wall plane on the back and both sides (it floated 20 to 30 m back before)", async () => {
    const ps = points(await build("high"));
    const gapBack = Math.min(...ps.filter((p) => p.y > 3 && Math.abs(p.x) < halfWidth).map((p) => zBack - wallThickness / 2 - p.z));
    const gapLeft = Math.min(...ps.filter((p) => p.y > 3 && p.x < 0 && p.z > zBack && p.z < L.lot.zFront).map((p) => -halfWidth - wallThickness / 2 - p.x));
    const gapRight = Math.min(...ps.filter((p) => p.y > 3 && p.x > 0 && p.z > zBack && p.z < L.lot.zFront).map((p) => p.x - halfWidth - wallThickness / 2));
    for (const gap of [gapBack, gapLeft, gapRight]) {
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(2);
    }
  });
  it("surrounds the lot as a continuous band, with foliage low behind the wall (no sky gap under the crowns)", async () => {
    const ps = points(await build("high"));
    expect(ps.some((p) => p.x < -halfWidth - 5)).toBe(true);
    expect(ps.some((p) => p.x > halfWidth + 5)).toBe(true);
    expect(ps.some((p) => p.z < zBack - 5)).toBe(true);
    const xs = ps.filter((p) => p.z < zBack - 1 && p.y > 5).map((p) => p.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1], `${xs[i - 1]}`).toBeLessThan(6);
    const lows = new Set(ps.filter((p) => p.z < zBack - 1 && p.y < 3.5).map((p) => Math.round(p.x / 6)));
    expect(lows.size).toBeGreaterThanOrEqual(7);
  });
  it("is tall (up to about 14 m) with an irregular canopy line", async () => {
    const ps = points(await build("high"));
    const top = Math.max(...ps.map((p) => p.y));
    expect(top).toBeGreaterThan(9);
    expect(top).toBeLessThanOrEqual(14.5);
    const cols = new Map<number, number>();
    for (const p of ps) if (p.z < zBack - 1) cols.set(Math.round(p.x / 5), Math.max(cols.get(Math.round(p.x / 5)) ?? 0, p.y));
    const hs = [...cols.values()];
    expect(Math.max(...hs) - Math.min(...hs)).toBeGreaterThan(2);
  });
  it.each(TIERS)("%s: casts and receives no shadows, and is two draw calls (oak bark, leaves)", async (tier) => {
    const ms = meshes(await build(tier));
    expect(ms.map((m) => m.name).sort()).toEqual(["leaves", "oak-bark"]);
    for (const m of ms) expect([m.castShadow, m.receiveShadow, m.userData.noShadow]).toEqual([false, false, true]);
  });
  it("uses the leaf atlas, dark and varied per tree (vertex colours)", async () => {
    const leaves = meshes(await build("high")).find((m) => m.name === "leaves")!;
    expect((leaves.material as THREE.MeshStandardMaterial).map).not.toBeNull();
    const col = leaves.geometry.getAttribute("color");
    let sum = 0, mx = 0, mn = 9;
    for (let i = 0; i < col.count; i++) { sum += col.getY(i); mx = Math.max(mx, col.getY(i)); mn = Math.min(mn, col.getY(i)); }
    expect(sum / col.count).toBeLessThan(0.95);
    expect(mx / mn).toBeGreaterThan(1.2);
  });
  it("is cheap: triangles ordered high > medium > low, within the backdrop budget", async () => {
    const [h, m, l] = [tris(await build("high")), tris(await build("medium")), tris(await build("low"))];
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
    TIERS.forEach((t, i) => expect([h, m, l][i], t).toBeLessThanOrEqual(BACKDROP_TRIANGLES[t]));
  });
  it("a loader failure leaves it empty and does not throw", async () => {
    const undo = useTreeSource({ geometry: () => Promise.reject(new Error("x")), textures: () => Promise.reject(new Error("x")) });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const g = backdrop.build({ ...createTestEngineContext("low"), layout: L, tier: "low" });
      await expect(g.userData.whenLoaded).resolves.toBeUndefined();
      expect(meshes(g)).toHaveLength(0);
    } finally {
      warn.mockRestore();
      undo();
    }
  });
});

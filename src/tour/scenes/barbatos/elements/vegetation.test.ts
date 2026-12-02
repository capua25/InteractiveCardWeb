import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { VEGETATION_TRIANGLES } from "@/tour/engine/budgets";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { createDiskTreeSource } from "@/tour/engine/test-tree-source";
import { useTreeSource, type TreeSource } from "@/tour/engine/tree-assets";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";
import { crownRadius, parkTrees } from "./trees/plan";
import { treeCrowns } from "./vegetation";

const L = BARBATOS_LAYOUT;
const TIERS: QualityTier[] = ["high", "medium", "low"];
const v = L.vegetation;
const element = ELEMENTS.find((e) => e.id === "vegetation")!;
const build = (tier: QualityTier) => element.build({ ...createTestEngineContext(tier), layout: L, tier }) as THREE.Group;
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const triangles = (m: THREE.Mesh) => m.geometry.getIndex()!.count / 3;
const verts = (m: THREE.Mesh) => {
  const pos = m.geometry.getAttribute("position");
  return Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
};

let restore: () => void;
const source = createDiskTreeSource();
beforeAll(() => { restore = useTreeSource(source); });
afterAll(() => restore());

// one built and loaded group per tier
const loaded = new Map<QualityTier, Promise<THREE.Group>>();
const park = (tier: QualityTier) => {
  let p = loaded.get(tier);
  if (!p) {
    const g = build(tier);
    p = (g.userData.whenLoaded as Promise<void>).then(() => g);
    loaded.set(tier, p);
  }
  return p;
};
const named = (g: THREE.Group, name: string) => meshes(g).find((m) => m.name === name)!;
// every vertex of the merged tree meshes within `r` m of (x, z)
const near = async (tier: QualityTier, p: { x: number; z: number }, r: number) => {
  const g = await park(tier);
  return ["birch-bark", "oak-bark", "leaves"].flatMap((n) => verts(named(g, n))).filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < r);
};

describe("vegetation: ez-tree trees loaded after the build, phormium built at once", () => {
  it("build() is synchronous and already holds the phormium; the trees arrive when whenLoaded resolves", async () => {
    const g = build("medium");
    expect(meshes(g).map((m) => m.name)).toEqual(["foliage"]);
    expect(g.userData.whenLoaded).toBeInstanceOf(Promise);
    await g.userData.whenLoaded;
    expect(meshes(g).map((m) => m.name).sort()).toEqual(["birch-bark", "foliage", "leaves", "oak-bark"]);
  });
  it.each(TIERS)("%s: 4 draw calls however many trees (birch bark, oak bark, leaves, phormium)", async (tier) => {
    expect(meshes(await park(tier))).toHaveLength(4);
  });
  it.each(TIERS)("%s: leaves are alpha-tested double-sided with the leaf atlas and per-vertex tint; bark is textured", async (tier) => {
    const g = await park(tier);
    const leaves = named(g, "leaves").material as THREE.MeshStandardMaterial;
    expect(leaves.alphaTest).toBeGreaterThan(0);
    expect(leaves.side).toBe(THREE.DoubleSide);
    expect(leaves.vertexColors).toBe(true);
    expect(leaves.map).not.toBeNull();
    expect((named(g, "birch-bark").material as THREE.MeshStandardMaterial).map).not.toBeNull();
    expect(named(g, "birch-bark").material).not.toBe(named(g, "oak-bark").material);
  });
  it("loads only the variants of its tier", async () => {
    const before = source.requested.length;
    await park("high");
    await park("medium");
    await park("low");
    const ids = new Set(source.requested.slice(before));
    for (const id of ids) expect(id).toMatch(/-(full|light|lite)-/);
    expect(parkTrees(L, "high").every((t) => t.variant.includes("-full-"))).toBe(true);
  });
  it("triangles: high > medium > low, each within the vegetation budget", async () => {
    const tri = async (tier: QualityTier) => meshes(await park(tier)).reduce((s, m) => s + triangles(m), 0);
    const [h, m, l] = [await tri("high"), await tri("medium"), await tri("low")];
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
    TIERS.forEach((t, i) => expect([h, m, l][i], t).toBeLessThanOrEqual(VEGETATION_TRIANGLES[t]));
  });
  it("shadows: high and medium trees cast and receive them; low's leaves do not cast (and low has no shadow map anyway)", async () => {
    for (const tier of ["high", "medium"] as const) {
      const g = await park(tier);
      for (const name of ["birch-bark", "oak-bark", "leaves"]) expect([name, named(g, name).castShadow, named(g, name).receiveShadow], tier).toEqual([name, true, true]);
    }
    const low = await park("low");
    expect(named(low, "leaves").castShadow).toBe(false);
    expect(named(low, "foliage").userData.noShadow).toBe(true);
  });
  it("is deterministic: two builds give the same trees", async () => {
    const a = await park("medium");
    const b = build("medium");
    await b.userData.whenLoaded;
    expect(Array.from(named(b, "leaves").geometry.getAttribute("position").array)).toEqual(Array.from(named(a, "leaves").geometry.getAttribute("position").array));
  });

  describe("species in their place (geometry of the real GLBs)", () => {
    it.each(TIERS)("%s: a trunk starts on the grass at every layout position and fits the 0.2 m walk collider", async (tier) => {
      const g = await park(tier);
      const bark = ["birch-bark", "oak-bark"].flatMap((n) => verts(named(g, n)));
      const placed = parkTrees(L, tier);
      for (const t of placed) {
        const base = bark.filter((q) => q.y < 0.05 && Math.hypot(q.x - t.x, q.z - t.z) < 0.5);
        const trunk = base.filter((q) => Math.hypot(q.x - t.x, q.z - t.z) <= 0.2);
        expect(trunk.length, `${t.species} ${t.x},${t.z}`).toBeGreaterThan(0);
        // willow whips may reach the grass around the trunk; every other trunk stays inside the collider
        if (t.species !== "willow") expect(base.length, `${t.species} ${t.x},${t.z}`).toBe(trunk.length);
      }
    });
    it.each(TIERS)("%s: poplars are dense columns 4 to 5.1 m high, narrow (crown wider than 0.5 m but within the footprint)", async (tier) => {
      for (const p of v.poplars.filter((_, i) => tier !== "low" || i % 2 === 0)) {
        const mine = await near(tier, p, 1.3);
        const top = Math.max(...mine.map((q) => q.y));
        expect(top, `${p.z}`).toBeGreaterThan(3.9);
        expect(top, `${p.z}`).toBeLessThan(5.1);
        const width = Math.max(...mine.map((q) => q.x)) - Math.min(...mine.map((q) => q.x));
        expect(width, `${p.z}`).toBeGreaterThan(0.5);
        expect(width, `${p.z}`).toBeLessThanOrEqual(2.0 + 1e-6);
      }
    });
    it.each(TIERS)("%s: lawn trees are 4 to 4.7 m (the layout's 6 and 5.5 m saplings, scaled to the photos)", async (tier) => {
      for (const p of v.tallSaplings) {
        const top = Math.max(...(await near(tier, p, 1.3)).map((q) => q.y));
        expect(top).toBeGreaterThan(3.9);
        expect(top).toBeLessThan(4.8);
      }
    });
    it.each(TIERS)("%s: willows hang: foliage from near the top down to under 1 m, 3.2 m tall at most", async (tier) => {
      for (const w of v.willows) {
        const ys = (await near(tier, w, 1.6)).map((q) => q.y);
        expect(Math.max(...ys)).toBeLessThanOrEqual(3.3);
        expect(Math.max(...ys)).toBeGreaterThan(2.4);
        expect(Math.min(...ys)).toBeLessThan(1);
      }
    });
    it("the photinia is red: its leaf vertex colours have red above green, nobody else's do", async () => {
      const leaves = named(await park("high"), "leaves");
      const pos = leaves.geometry.getAttribute("position"), col = leaves.geometry.getAttribute("color");
      let red = 0, green = 0;
      for (let i = 0; i < pos.count; i++) {
        const isRed = col.getX(i) > 1.5 * col.getY(i);
        const nearPhotinia = Math.hypot(pos.getX(i) - v.photinia.x, pos.getZ(i) - v.photinia.z) < 1.5;
        if (isRed) { red++; expect(nearPhotinia).toBe(true); } else green++;
      }
      expect(red).toBeGreaterThan(100);
      expect(green).toBeGreaterThan(red);
    });
  });

  describe("huellas honestas", () => {
    it.each(TIERS)("%s: no vertex of any tree leaves the footprint declared in treeCrowns (ellipse or circle)", async (tier) => {
      const crowns = treeCrowns(L).filter((c) => c.radius !== 0.4);
      const g = await park(tier);
      for (const name of ["birch-bark", "oak-bark", "leaves"]) {
        for (const p of verts(named(g, name))) {
          const ok = crowns.some((c) => ((p.x - c.x) / (c.rx + 1e-6)) ** 2 + ((p.z - c.z) / (c.rz + 1e-6)) ** 2 <= 1 + 1e-6);
          expect(ok, `${name} ${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(true);
        }
      }
    });
    it.each(TIERS)("%s: no tree enters the walls of the lot, the building or the open front", async (tier) => {
      const { halfWidth, wallThickness, zBack, zFront } = L.lot;
      const { hall } = L;
      const g = await park(tier);
      const bad: string[] = [];
      for (const m of meshes(g)) {
        for (const p of verts(m)) {
          const inHall = p.x > hall.hx && p.x < hall.hx + 9 && Math.abs(p.z) < hall.hz;
          if (p.x <= -halfWidth + wallThickness / 2 || p.x >= halfWidth || p.z <= zBack + wallThickness / 2 || p.z >= zFront || p.y < -1e-6 || inHall) bad.push(`${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
        }
      }
      expect(bad.slice(0, 5)).toEqual([]);
    }, 30000);
    it("the real crown of every park tree is no bigger than the radius the plan fits (variants' measured radius x height x squeeze)", async () => {
      const placed = parkTrees(L, "high");
      // only trees standing apart from the rest (a poplar row's vertices overlap those of its neighbours)
      const alone = placed.filter((t) => placed.every((o) => o === t || Math.hypot(o.x - t.x, o.z - t.z) > crownRadius(t) + crownRadius(o) + 1));
      expect(alone.length).toBeGreaterThanOrEqual(4);
      for (const t of alone) {
        const farthest = Math.max(...(await near("high", t, crownRadius(t) + 1)).map((q) => Math.hypot(q.x - t.x, q.z - t.z)));
        expect(farthest, `${t.species} ${t.x},${t.z}`).toBeLessThanOrEqual(crownRadius(t) + 0.02);
      }
    });
    it("park ya no planta árboles", () => {
      let trunks = 0;
      ELEMENTS.find((e) => e.id === "park")!.build({ ...createTestEngineContext(), layout: L }).traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === createTestEngineContext().materials("trunk")) trunks++; });
      expect(trunks).toBe(0);
    });
  });

  describe("when the GLBs cannot be loaded", () => {
    it("the scene survives: no throw, a warning, and the phormium is still there", async () => {
      const broken: TreeSource = { geometry: () => Promise.reject(new Error("404")), textures: () => Promise.reject(new Error("404")) };
      const undo = useTreeSource(broken);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const g = build("high");
        await expect(g.userData.whenLoaded).resolves.toBeUndefined();
        expect(meshes(g).map((m) => m.name)).toEqual(["foliage"]);
        expect(warn).toHaveBeenCalledTimes(1);
      } finally {
        warn.mockRestore();
        undo();
      }
    });
  });
});

describe("treeCrowns", () => {
  it("one footprint per tree of the layout plus the phormium", () => {
    expect(treeCrowns(L)).toHaveLength(v.saplings.length + v.tallSaplings.length + v.wallRow.length + v.poplars.length + v.phormiums.length + v.willows.length + 1);
  });
});

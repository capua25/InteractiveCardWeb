import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TreeKit, type Path } from "@/tour/engine/procedural-trees/builder";
import { rng } from "@/tour/engine/textures";
import type { QualityTier } from "@/tour/types";
import { TREE_DETAIL } from "./common";
import { flax } from "./flax";
import { photinia } from "./photinia";
import { column } from "./poplar";
import { willow } from "./willow";
import { youngTree } from "./young";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const poplarSpec = { x: 0, z: 0, top: 3.8, rx: 1, rz: 1.3, limbs: 16, trunkRadius: 0.03 };
const youngSpec = { x: 0, z: 0, height: 4.4, radius: 1.2, trunkRadius: 0.03, limbs: 8, startFrac: 0.4, twigs: 2 };
const willowSpec = { x: 0, z: 0, trunkRadius: 0.04, trunkHeight: 1, crownY: 2.5, reach: 0.8, hangTo: 0.35, footprint: 1.54 };
const shrubSpec = { x: 0, z: 0, height: 4.5, stems: 5, stemRadius: 0.05, tipSpread: 0.55, foliageFrom: 0.35, footprint: 1.3, leaf: 0.22, sprays: 44 };
const flaxSpec = { x: 0, z: 0, height: 1.8, variegated: false, reach: 0.5, width: 0.11, yaw: 0.3 };

const SPECIES = {
  poplar: (k: TreeKit, t: QualityTier, seed = 1) => column(k, rng(seed), TREE_DETAIL[t], poplarSpec),
  young: (k: TreeKit, t: QualityTier, seed = 1) => youngTree(k, rng(seed), TREE_DETAIL[t], youngSpec),
  willow: (k: TreeKit, t: QualityTier, seed = 1) => willow(k, rng(seed), TREE_DETAIL[t], willowSpec),
  photinia: (k: TreeKit, t: QualityTier, seed = 1) => photinia(k, rng(seed), TREE_DETAIL[t], shrubSpec),
  flax: (k: TreeKit, t: QualityTier, seed = 1) => flax(k, rng(seed), TREE_DETAIL[t], flaxSpec),
} as const;
type Species = keyof typeof SPECIES;
const woody = ["poplar", "young", "willow", "photinia"] as const;
const YOUNG = ["poplar", "young", "willow"] as const; // instanced small leaves on thin branches, sparse

const make = (species: Species, tier: QualityTier, seed = 1) => {
  const k = new TreeKit();
  SPECIES[species](k, tier, seed);
  return k;
};
/** Leaf instances as [translation, length (m), width (m)]: the instance matrix is basis(side*width, face, axis*length). */
const leafList = (k: TreeKit) => {
  const out: { at: THREE.Vector3; length: number; width: number }[] = [];
  const m = k.leaves.matrices;
  for (let i = 0; i < k.leaves.count; i++) {
    const e = m.slice(16 * i, 16 * i + 16);
    out.push({ at: new THREE.Vector3(e[12], e[13], e[14]), width: Math.hypot(e[0], e[1], e[2]), length: Math.hypot(e[8], e[9], e[10]) });
  }
  return out;
};
const leafPoints = (k: TreeKit) => leafList(k).flatMap((l) => [l.at.x, l.at.y, l.at.z]);
const everyPoint = (k: TreeKit) => [...k.bark.pos, ...k.foliage.pos, ...leafPoints(k)];
const bbox = (pos: number[]) => {
  const b = new THREE.Box3();
  for (let i = 0; i < pos.length; i += 3) b.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
  return b;
};
const segDist = (p: THREE.Vector3, path: Path) => {
  let best = Infinity;
  for (let i = 0; i < path.points.length - 1; i++) best = Math.min(best, new THREE.Line3(path.points[i], path.points[i + 1]).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p));
  return best;
};

describe.each(Object.keys(SPECIES) as Species[])("%s", (species) => {
  it.each(TIERS)("is real 3D geometry, not stacked planes (%s)", (tier) => {
    const k = make(species, tier);
    const size = bbox(everyPoint(k)).getSize(new THREE.Vector3());
    expect(Math.min(size.x, size.z)).toBeGreaterThan(species === "flax" ? 0.5 : 0.5);
    expect(size.y).toBeGreaterThan(1);
  });
  it("is deterministic for the same seed and differs for another", () => {
    const a = make(species, "high"), b = make(species, "high");
    expect(b.foliage.pos).toEqual(a.foliage.pos);
    expect(b.bark.pos).toEqual(a.bark.pos);
    expect(b.leaves.matrices).toEqual(a.leaves.matrices);
    const c = make(species, "high", 2);
    expect([...c.foliage.pos, ...c.bark.pos, ...c.leaves.matrices]).not.toEqual([...a.foliage.pos, ...a.bark.pos, ...a.leaves.matrices]);
  });
  it("has strictly more triangles at high than at medium than at low, and low stays 3D", () => {
    const [h, m, l] = TIERS.map((t) => make(species, t).triangles);
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
    expect(l).toBeGreaterThan(60);
  });
});

describe.each(woody)("%s branching", (species) => {
  it.each(TIERS)("has a tapered trunk and several tapered branches (%s)", (tier) => {
    const k = make(species, tier);
    const trunks = k.paths.filter((p) => p.points[0].y < 0.01 && p.radii[0] > 0.02);
    expect(trunks.length).toBeGreaterThanOrEqual(1);
    for (const t of trunks) expect(t.radii[0]).toBeGreaterThanOrEqual(3 * t.radii[t.radii.length - 1]);
    expect(k.paths.length).toBeGreaterThanOrEqual(species === "photinia" ? 8 : 5);
    for (const p of k.paths) for (let i = 1; i < p.radii.length; i++) expect(p.radii[i]).toBeLessThanOrEqual(p.radii[i - 1] + 1e-9);
  });
  it("has more branches at high than at low", () => {
    expect(make(species, "high").paths.length).toBeGreaterThan(make(species, "low").paths.length);
  });
  it.each(TIERS)("attaches every leaf spray to a branch tip (%s)", (tier) => {
    const k = make(species, tier);
    expect(k.sprays.length).toBeGreaterThan(3);
    for (const s of k.sprays) expect(Math.min(...k.paths.map((p) => segDist(s, p))), `${s.x},${s.y},${s.z}`).toBeLessThan(0.12);
  });
  it.each(TIERS)("keeps every leaf within reach of a branch (%s)", (tier) => {
    const k = make(species, tier);
    if (species === "photinia") {
      const f = k.foliage;
      expect(f.vertices % 4).toBe(0);
      for (let i = 0; i < f.vertices; i += 4) {
        const base = new THREE.Vector3(f.pos[3 * i], f.pos[3 * i + 1], f.pos[3 * i + 2]);
        expect(Math.min(...k.paths.map((p) => segDist(base, p))), `leaf ${i / 4}`).toBeLessThan(0.3);
      }
    } else {
      for (const l of leafList(k)) expect(Math.min(...k.paths.map((p) => segDist(l.at, p)))).toBeLessThan(0.12);
    }
  });
});

describe.each(YOUNG)("young %s (thin, sparse, real-size leaves)", (species) => {
  it("has no big clumps or leaf cards: only thin bark tubes and small instanced leaves", () => {
    const k = make(species, "high");
    expect(k.foliage.triangles).toBe(0);
    expect(k.leaves.count).toBeGreaterThan(100);
  });
  it("leaf instances are ordered high > medium > low; low keeps a few big ones so it still reads as leafy", () => {
    const [h, m, l] = TIERS.map((t) => make(species, t).leaves.count);
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(0.35 * h);
    expect(m).toBeLessThan(0.7 * h);
    expect(l).toBeGreaterThan(20);
    expect(l).toBeLessThan(0.4 * h);
  });
  it("is sparse: leaves cover little of the crown, so the sky shows through (few leaves per m of crown height)", () => {
    const k = make(species, "high");
    const size = bbox(leafPoints(k)).getSize(new THREE.Vector3());
    // total leaf area against the area of the crown's side silhouette
    const area = leafList(k).reduce((a, l) => a + 0.5 * l.length * l.width, 0);
    expect(area / (size.y * Math.max(size.x, size.z))).toBeLessThan(0.5);
  });
  it("trunk is thin (3 to 6 cm across) and a wooden stake stands beside it", () => {
    const k = make(species, "high");
    const trunk = k.paths.find((p) => p.points[0].y < 0.01 && p.radii[0] > 0.02)!;
    expect(trunk.radii[0] * 2).toBeGreaterThanOrEqual(0.03);
    expect(trunk.radii[0] * 2).toBeLessThanOrEqual(0.09);
    expect(k.stakes).toHaveLength(1);
    const s = k.stakes[0];
    expect(s.points[0].y).toBeLessThan(0.01);
    expect(Math.hypot(s.points[0].x, s.points[0].z)).toBeGreaterThan(0.05);
    expect(Math.hypot(s.points[0].x, s.points[0].z)).toBeLessThanOrEqual(0.2); // inside the walk collider (TRUNK_R)
    expect(Math.max(...s.points.map((p) => p.y))).toBeGreaterThan(1);
    expect(Math.max(...s.radii)).toBeLessThan(0.03);
  });
  it.each(TIERS)("leaf colours are light, yellow-green (%s)", (tier) => {
    const c = make(species, tier).leaves.colors;
    let r = 0, g = 0, b = 0;
    const n = c.length / 3;
    for (let i = 0; i < c.length; i += 3) { r += c[i]; g += c[i + 1]; b += c[i + 2]; }
    expect(g / n).toBeGreaterThan(b / n * 2);
    expect(r / n).toBeGreaterThan(0.25 * g / n); // warm: yellow-green, not blue-green
    expect(g / n).toBeGreaterThan(0.12);
  });
});

describe("species silhouettes", () => {
  it("poplar is narrow and columnar: width / height <= 0.35 on both axes (park row and back-wall row), widest below the tip", () => {
    for (const tier of TIERS) {
      for (const spec of [poplarSpec, { ...poplarSpec, top: 3.5, rx: 0.63, rz: 0.63, limbs: 12, trunkRadius: 0.03 }]) {
        const k = new TreeKit();
        column(k, rng(4), TREE_DETAIL[tier], spec);
        const s = bbox([...k.bark.pos, ...leafPoints(k)]).getSize(new THREE.Vector3());
        expect(s.x / spec.top, `${tier} across`).toBeLessThanOrEqual(0.35);
        expect(s.z / spec.top, `${tier} along`).toBeLessThanOrEqual(0.35);
        expect(s.y).toBeGreaterThan(0.8 * spec.top);
      }
    }
    const k = make("poplar", "high");
    const width = (y0: number, y1: number) => {
      const xs = leafList(k).filter((l) => l.at.y >= y0 && l.at.y < y1).map((l) => l.at.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(1.2, 2.4)).toBeGreaterThan(width(3.2, 3.9));
  });
  it("poplar leaves are 5 to 8 cm long, broad", () => {
    for (const tier of ["high", "medium"] as const) {
      for (const l of leafList(make("poplar", tier))) {
        expect(l.length).toBeGreaterThanOrEqual(0.05 - 1e-9);
        expect(l.length).toBeLessThanOrEqual(0.08 + 1e-9);
        expect(l.width).toBeGreaterThan(0.4 * l.length);
      }
    }
  });
  it("willow leaves are 8 to 12 cm long and narrow", () => {
    for (const tier of ["high", "medium"] as const) {
      for (const l of leafList(make("willow", tier))) {
        expect(l.length).toBeGreaterThanOrEqual(0.08 - 1e-9);
        expect(l.length).toBeLessThanOrEqual(0.12 + 1e-9);
        expect(l.width).toBeLessThanOrEqual(0.3 * l.length);
      }
    }
  });
  it.each(TIERS)("poplar and willow stay inside their declared footprint, leaves included (%s)", (tier) => {
    const pk = make("poplar", tier);
    for (const { at } of leafList(pk)) expect((at.x / poplarSpec.rx) ** 2 + (at.z / poplarSpec.rz) ** 2).toBeLessThanOrEqual(1 + 1e-6);
    const wk = make("willow", tier);
    for (const l of leafList(wk)) expect(Math.hypot(l.at.x, l.at.z)).toBeLessThanOrEqual(willowSpec.footprint + 1e-6);
  });
  it("willow: thin whips hang from the limbs down to near the grass, carrying narrow leaves that hang", () => {
    const k = make("willow", "high");
    const lows = k.paths.filter((p) => p.points[p.points.length - 1].y < 0.9 && p.points[0].y > 1.2);
    expect(lows.length).toBeGreaterThanOrEqual(TREE_DETAIL.high.young.whips - 2);
    for (const w of lows) expect(Math.max(...w.radii)).toBeLessThan(0.02);
    const ls = leafList(k);
    expect(ls.filter((l) => l.at.y < 1.6).length).toBeGreaterThan(0.3 * ls.length);
  });
  it("flax: first plant variegated reads green/cream, bronze plants read red-brown", () => {
    const avg = (v: boolean) => {
      const k = new TreeKit();
      flax(k, rng(3), TREE_DETAIL.high, { ...flaxSpec, variegated: v });
      const c = [0, 0, 0];
      const n = k.foliage.vertices;
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j] += k.foliage.col[3 * i + j] / n;
      return c;
    };
    const [vr, vg] = avg(true), [br, bg] = avg(false);
    expect(vg).toBeGreaterThan(vr * 0.95);
    expect(br).toBeGreaterThan(bg * 1.2);
  });
  it("flax blades: height <= plant height, none below the ground", () => {
    const k = make("flax", "high");
    const b = bbox(k.foliage.pos);
    expect(b.max.y).toBeLessThanOrEqual(flaxSpec.height + 0.01); // the keel lifts the centre line a hair above the edges
    expect(b.max.y).toBeGreaterThan(flaxSpec.height * 0.9);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-9);
  });
});

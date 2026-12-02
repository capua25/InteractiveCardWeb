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
const poplarSpec = { x: 0, z: 0, top: 5, rx: 1, rz: 1.3, limbs: 22, trunkRadius: 0.07 };
const youngSpec = { x: 0, z: 0, height: 6, radius: 1.2, trunkRadius: 0.096, limbs: 7, startFrac: 0.42, twigs: 2, leaf: 0.3 };
const willowSpec = { x: 0, z: 0, trunkRadius: 0.11, trunkHeight: 1.2, crownY: 2.6, reach: 1, hangTo: 0.5, footprint: 1.54 };
const shrubSpec = { x: 0, z: 0, height: 4.5, stems: 5, stemRadius: 0.05, tipSpread: 0.55, foliageFrom: 0.35, footprint: 1.3, leaf: 0.22, sprays: 44 };
const flaxSpec = { x: 0, z: 0, height: 1.8, variegated: false, reach: 0.5, width: 0.11, yaw: 0.3 };

const SPECIES = {
  poplar: (k: TreeKit, t: QualityTier) => column(k, rng(1), TREE_DETAIL[t], poplarSpec),
  young: (k: TreeKit, t: QualityTier) => youngTree(k, rng(1), TREE_DETAIL[t], youngSpec),
  willow: (k: TreeKit, t: QualityTier) => willow(k, rng(1), TREE_DETAIL[t], willowSpec),
  photinia: (k: TreeKit, t: QualityTier) => photinia(k, rng(1), TREE_DETAIL[t], shrubSpec),
  flax: (k: TreeKit, t: QualityTier) => flax(k, rng(1), TREE_DETAIL[t], flaxSpec),
} as const;
const woody = ["poplar", "young", "willow", "photinia"] as const;
const VOLUMETRIC = ["poplar", "willow"] as const;

const make = (species: keyof typeof SPECIES, tier: QualityTier) => {
  const k = new TreeKit();
  SPECIES[species](k, tier);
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
/** Every vertex of the tree: bark, legacy leaves, volumetric clumps and the leaf instances' anchor points. */
const everyPoint = (k: TreeKit) => [...k.bark.pos, ...k.foliage.pos, ...k.clumps.pos, ...leafList(k).flatMap((l) => [l.at.x, l.at.y, l.at.z])];
const crownPoints = (k: TreeKit) => [...k.clumps.pos, ...leafList(k).flatMap((l) => [l.at.x, l.at.y, l.at.z])];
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

describe.each(Object.keys(SPECIES) as (keyof typeof SPECIES)[])("%s", (species) => {
  it.each(TIERS)("is a real 3D volume, not stacked planes (%s)", (tier) => {
    const k = make(species, tier);
    const size = bbox(everyPoint(k)).getSize(new THREE.Vector3());
    expect(Math.min(size.x, size.z)).toBeGreaterThan(species === "flax" ? 0.5 : 0.8);
    expect(size.y).toBeGreaterThan(1);
  });
  it("is deterministic for the same seed and differs for another", () => {
    const a = make(species, "high"), b = make(species, "high");
    expect(b.foliage.pos).toEqual(a.foliage.pos);
    expect(b.bark.pos).toEqual(a.bark.pos);
    expect(b.clumps.pos).toEqual(a.clumps.pos);
    expect(b.leaves.matrices).toEqual(a.leaves.matrices);
    const c = new TreeKit();
    (species === "poplar" ? () => column(c, rng(2), TREE_DETAIL.high, poplarSpec) : species === "young" ? () => youngTree(c, rng(2), TREE_DETAIL.high, youngSpec) : species === "willow" ? () => willow(c, rng(2), TREE_DETAIL.high, willowSpec) : species === "photinia" ? () => photinia(c, rng(2), TREE_DETAIL.high, shrubSpec) : () => flax(c, rng(2), TREE_DETAIL.high, flaxSpec))();
    expect([...c.foliage.pos, ...c.clumps.pos]).not.toEqual([...a.foliage.pos, ...a.clumps.pos]);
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
    // confinement may nudge a spray by at most a few cm; tips sit on their tube skeleton
    for (const s of k.sprays) expect(Math.min(...k.paths.map((p) => segDist(s, p))), `${s.x},${s.y},${s.z}`).toBeLessThan(0.12);
  });
  it.each(TIERS)("keeps every leaf within reach of a branch (%s)", (tier) => {
    if (VOLUMETRIC.includes(species as never)) return; // covered by the volumetric tests below
    const k = make(species, tier);
    const f = k.foliage;
    expect(f.vertices % 4).toBe(0);
    // leaf base = first vertex of each 4-vertex leaf
    for (let i = 0; i < f.vertices; i += 4) {
      const base = new THREE.Vector3(f.pos[3 * i], f.pos[3 * i + 1], f.pos[3 * i + 2]);
      expect(Math.min(...k.paths.map((p) => segDist(base, p))), `leaf ${i / 4}`).toBeLessThan(0.3);
    }
  });
});

describe("species silhouettes", () => {
  it("poplar is columnar: much taller than wide, widest in the middle", () => {
    const k = make("poplar", "high");
    const s = bbox(crownPoints(k)).getSize(new THREE.Vector3());
    expect(s.y).toBeGreaterThan(2 * s.x);
    const width = (y0: number, y1: number) => {
      const xs: number[] = [];
      for (let i = 0; i < k.clumps.vertices; i++) {
        const y = k.clumps.pos[3 * i + 1];
        if (y >= y0 && y < y1) xs.push(k.clumps.pos[3 * i]);
      }
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(2, 3)).toBeGreaterThan(width(4.5, 5.2));
  });
  it("willow whips hang from the limbs down to near the grass", () => {
    const k = make("willow", "high");
    const lows = k.paths.filter((p) => p.points[p.points.length - 1].y < 0.9 && p.points[0].y > 1.5);
    expect(lows.length).toBeGreaterThanOrEqual(TREE_DETAIL.high.crown.strands - 2);
    for (const w of lows) expect(Math.max(...w.radii)).toBeLessThan(0.02); // thin strands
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
  it("flax blades: height ≤ plant height, none below the ground", () => {
    const k = make("flax", "high");
    const b = bbox(k.foliage.pos);
    expect(b.max.y).toBeLessThanOrEqual(flaxSpec.height + 0.01) // the keel lifts the centre line a hair above the edges;
    expect(b.max.y).toBeGreaterThan(flaxSpec.height * 0.9);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-9);
  });
});

describe("volumetric crowns (poplar and willow)", () => {
  const closed = (k: TreeKit) => {
    const edges = new Map<string, number>();
    for (let t = 0; t < k.clumps.triangles; t++) {
      for (let j = 0; j < 3; j++) {
        const a = k.clumps.idx[3 * t + j], c = k.clumps.idx[3 * t + ((j + 1) % 3)];
        const key = a < c ? `${a}-${c}` : `${c}-${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    return [...edges.values()].every((n) => n === 2);
  };
  it.each(VOLUMETRIC)("%s: crowns are built from closed volumetric clumps, not flat shapes", (species) => {
    for (const tier of TIERS) {
      const k = make(species, tier);
      expect(k.clumps.triangles, tier).toBeGreaterThan(0);
      expect(closed(k), tier).toBe(true);
      expect(k.foliage.triangles, "no folded leaf quads in the crown buffer").toBe(0);
    }
  });
  it.each(VOLUMETRIC)("%s: leaf instances are ordered high > medium > low and low has none", (species) => {
    const [h, m, l] = TIERS.map((t) => make(species, t).leaves.count);
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(0.35 * h);
    expect(m).toBeLessThan(0.7 * h);
    expect(l).toBe(0);
  });
  it.each(VOLUMETRIC)("%s: clumps get coarser at lower tiers", (species) => {
    const [h, m, l] = TIERS.map((t) => make(species, t).clumps.triangles);
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThanOrEqual(l);
  });
  it("poplar leaves are 5 to 8 cm long", () => {
    for (const tier of ["high", "medium"] as const) {
      const ls = leafList(make("poplar", tier));
      expect(ls.length).toBeGreaterThan(100);
      for (const l of ls) {
        expect(l.length).toBeGreaterThanOrEqual(0.05 - 1e-9);
        expect(l.length).toBeLessThanOrEqual(0.08 + 1e-9);
        expect(l.width).toBeGreaterThan(0.4 * l.length);
      }
    }
  });
  it("willow leaves are 8 to 12 cm long and narrow", () => {
    for (const tier of ["high", "medium"] as const) {
      const ls = leafList(make("willow", tier));
      expect(ls.length).toBeGreaterThan(100);
      for (const l of ls) {
        expect(l.length).toBeGreaterThanOrEqual(0.08 - 1e-9);
        expect(l.length).toBeLessThanOrEqual(0.12 + 1e-9);
        expect(l.width).toBeLessThanOrEqual(0.3 * l.length);
      }
    }
  });
  it.each(TIERS)("poplar crown is narrow: width / height <= 0.35 on both axes, for the park row and the back-wall row (%s)", (tier) => {
    for (const spec of [poplarSpec, { ...poplarSpec, top: 3.5, rx: 0.63, rz: 0.63, limbs: 12, trunkRadius: 0.04 }]) {
      const k = new TreeKit();
      column(k, rng(4), TREE_DETAIL[tier], spec);
      const s = bbox(crownPoints(k)).getSize(new THREE.Vector3());
      expect(s.x / spec.top, "across the wall").toBeLessThanOrEqual(0.35);
      expect(s.z / spec.top, "along the wall").toBeLessThanOrEqual(0.35);
      expect(s.y).toBeGreaterThan(0.6 * spec.top);
    }
  });
  it.each(TIERS)("poplar and willow stay inside their declared footprint, leaves included (%s)", (tier) => {
    const pk = make("poplar", tier);
    for (const { at } of leafList(pk)) expect((at.x / poplarSpec.rx) ** 2 + (at.z / poplarSpec.rz) ** 2).toBeLessThanOrEqual(1 + 1e-6);
    for (let i = 0; i < pk.clumps.pos.length; i += 3) expect((pk.clumps.pos[i] / poplarSpec.rx) ** 2 + (pk.clumps.pos[i + 2] / poplarSpec.rz) ** 2).toBeLessThanOrEqual(1 + 1e-6);
    const wk = make("willow", tier);
    for (const l of leafList(wk)) expect(Math.hypot(l.at.x, l.at.z)).toBeLessThanOrEqual(willowSpec.footprint + 1e-6);
    const vs = wk.clumps.pos;
    for (let i = 0; i < vs.length; i += 3) expect(Math.hypot(vs[i], vs[i + 2])).toBeLessThanOrEqual(willowSpec.footprint + 1e-6);
  });
  it("willow: a dense curtain of thin pendulous strands, leaves hanging down", () => {
    const k = make("willow", "high");
    const ls = leafList(k);
    expect(ls.length).toBeGreaterThan(800);
    expect(ls.filter((l) => l.at.y < 1.6).length).toBeGreaterThan(0.3 * ls.length);
    expect(Math.min(...ls.map((l) => l.at.y))).toBeLessThan(1);
  });
  it.each(VOLUMETRIC)("%s: every clump anchor sits on a branch and every leaf lies near the crown skeleton (high)", (species) => {
    const k = make(species, "high");
    for (const a of k.sprays) expect(Math.min(...k.paths.map((p) => segDist(a, p)))).toBeLessThan(0.12);
    for (const l of leafList(k)) expect(Math.min(...k.paths.map((p) => segDist(l.at, p)))).toBeLessThan(0.75);
  });
});

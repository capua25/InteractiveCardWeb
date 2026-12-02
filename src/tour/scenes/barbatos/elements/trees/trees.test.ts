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
const poplarSpec = { x: 0, z: 0, top: 5, rx: 1, rz: 1.3, limbs: 22, trunkRadius: 0.07, leaf: 0.2 };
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

const make = (species: keyof typeof SPECIES, tier: QualityTier) => {
  const k = new TreeKit();
  SPECIES[species](k, tier);
  return k;
};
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
    const size = bbox([...k.bark.pos, ...k.foliage.pos]).getSize(new THREE.Vector3());
    expect(Math.min(size.x, size.z)).toBeGreaterThan(species === "flax" ? 0.5 : 0.8);
    expect(size.y).toBeGreaterThan(1);
  });
  it("is deterministic for the same seed and differs for another", () => {
    const a = make(species, "high"), b = make(species, "high");
    expect(b.foliage.pos).toEqual(a.foliage.pos);
    expect(b.bark.pos).toEqual(a.bark.pos);
    const c = new TreeKit();
    (species === "poplar" ? () => column(c, rng(2), TREE_DETAIL.high, poplarSpec) : species === "young" ? () => youngTree(c, rng(2), TREE_DETAIL.high, youngSpec) : species === "willow" ? () => willow(c, rng(2), TREE_DETAIL.high, willowSpec) : species === "photinia" ? () => photinia(c, rng(2), TREE_DETAIL.high, shrubSpec) : () => flax(c, rng(2), TREE_DETAIL.high, flaxSpec))();
    expect(c.foliage.pos).not.toEqual(a.foliage.pos);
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
    const s = bbox(k.foliage.pos).getSize(new THREE.Vector3());
    expect(s.y).toBeGreaterThan(2 * s.x);
    const width = (y0: number, y1: number) => {
      const xs: number[] = [];
      for (let i = 0; i < k.foliage.vertices; i++) {
        const y = k.foliage.pos[3 * i + 1];
        if (y >= y0 && y < y1) xs.push(k.foliage.pos[3 * i]);
      }
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(2, 3)).toBeGreaterThan(width(4.5, 5.2));
  });
  it("willow whips hang from the limbs down to near the grass", () => {
    const k = make("willow", "high");
    const lows = k.paths.filter((p) => p.points[p.points.length - 1].y < 0.9 && p.points[0].y > 1.5);
    expect(lows.length).toBeGreaterThanOrEqual(TREE_DETAIL.high.strands - 2);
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

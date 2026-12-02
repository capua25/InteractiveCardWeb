import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TreeKit } from "@/tour/engine/procedural-trees/builder";
import { rng } from "@/tour/engine/textures";
import type { QualityTier } from "@/tour/types";
import { TREE_DETAIL } from "./common";
import { flax } from "./flax";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const spec = { x: 0, z: 0, height: 1.8, variegated: false, reach: 0.5, width: 0.11, yaw: 0.3 };
const make = (tier: QualityTier, seed = 1, over = {}) => {
  const k = new TreeKit();
  flax(k, rng(seed), TREE_DETAIL[tier], { ...spec, ...over });
  return k;
};
const bbox = (pos: number[]) => {
  const b = new THREE.Box3();
  for (let i = 0; i < pos.length; i += 3) b.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
  return b;
};

describe("flax (phormium)", () => {
  it.each(TIERS)("is real 3D geometry, not stacked planes (%s)", (tier) => {
    const size = bbox(make(tier).foliage.pos).getSize(new THREE.Vector3());
    expect(Math.min(size.x, size.z)).toBeGreaterThan(0.5);
    expect(size.y).toBeGreaterThan(1);
  });
  it("is deterministic for the same seed and differs for another", () => {
    expect(make("high").foliage.pos).toEqual(make("high").foliage.pos);
    expect(make("high", 2).foliage.pos).not.toEqual(make("high").foliage.pos);
  });
  it("has strictly more triangles at high than at medium than at low", () => {
    const [h, m, l] = TIERS.map((t) => make(t).triangles);
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
  });
  it("first plant variegated reads green/cream, bronze plants read red-brown", () => {
    const avg = (variegated: boolean) => {
      const k = make("high", 3, { variegated });
      const c = [0, 0, 0];
      const n = k.foliage.vertices;
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) c[j] += k.foliage.col[3 * i + j] / n;
      return c;
    };
    const [vr, vg] = avg(true), [br, bg] = avg(false);
    expect(vg).toBeGreaterThan(vr * 0.95);
    expect(br).toBeGreaterThan(bg * 1.2);
  });
  it("blades: height <= plant height, none below the ground", () => {
    const b = bbox(make("high").foliage.pos);
    expect(b.max.y).toBeLessThanOrEqual(spec.height + 0.01); // the keel lifts the centre line a hair above the edges
    expect(b.max.y).toBeGreaterThan(spec.height * 0.9);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-9);
  });
});

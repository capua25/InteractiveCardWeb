import { describe, expect, it } from "vitest";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT as L } from "../../layout";
import { treeCrowns } from "../vegetation";
import { backdropTrees, crownRadius, parkTrees, PLAN, poplarFootprint, variantsOf, type Planted } from "./plan";

const TIERS: QualityTier[] = ["high", "medium", "low"];
const v = L.vegetation;
const at = (list: Planted[], p: { x: number; z: number }) => list.filter((t) => t.x === p.x && t.z === p.z);

describe("parkTrees: where each species goes (positions come from the layout)", () => {
  it.each(TIERS)("%s: a tree of the right species stands on every layout position, none anywhere else", (tier) => {
    const trees = parkTrees(L, tier);
    const expected = [
      ...v.saplings.map((p) => [p, "broadleaf"] as const),
      ...v.tallSaplings.map((p) => [p, "broadleaf"] as const),
      ...v.wallRow.map((p) => [p, "poplar"] as const),
      ...v.willows.map((p) => [p, "willow"] as const),
      [v.photinia, "broadleaf"] as const,
      ...(tier === "low" ? v.poplars.filter((_, i) => i % PLAN.poplar.lowEvery === 0) : v.poplars).map((p) => [p, "poplar"] as const),
    ];
    expect(trees).toHaveLength(expected.length);
    for (const [p, species] of expected) {
      const here = at(trees, p);
      expect(here, `${p.x},${p.z}`).toHaveLength(1);
      expect(here[0].species).toBe(species);
    }
  });
  it("poplars: 22 on the left wall on high and medium, every other one on low (they stand 1.2 m apart)", () => {
    const n = (t: QualityTier) => parkTrees(L, t).filter((p) => p.species === "poplar" && p.x === v.poplars[0].x).length;
    expect(n("high")).toBe(22);
    expect(n("medium")).toBe(22);
    expect(n("low")).toBe(11);
  });
  it.each(TIERS)("%s: heights are the young trees of the photos: poplars 4 to 5.1 m, lawn trees 4 to 4.7 m, willows and wall row as the layout says", (tier) => {
    const trees = parkTrees(L, tier);
    for (const p of v.poplars) for (const t of at(trees, p)) {
      expect(t.height).toBeGreaterThanOrEqual(4);
      expect(t.height).toBeLessThanOrEqual(5.1);
    }
    for (const p of v.tallSaplings) for (const t of at(trees, p)) {
      expect(t.height).toBeGreaterThanOrEqual(4);
      expect(t.height).toBeLessThanOrEqual(4.7);
    }
    for (const p of v.willows) expect(at(trees, p)[0].height).toBe(p.height);
    for (const p of v.wallRow) expect(at(trees, p)[0].height).toBe(p.height);
    for (const p of v.saplings) expect(at(trees, p)[0].height).toBe(p.height);
  });
  it("quality tier picks the variant tier: high full, medium light, low lite (the files of that tier exist)", () => {
    for (const [tier, variantTier] of [["high", "full"], ["medium", "light"], ["low", "lite"]] as const) {
      for (const t of parkTrees(L, tier)) {
        expect(t.variant, `${tier} ${t.species}`).toMatch(new RegExp(`^${t.species}-${variantTier}-\\d$`));
        expect(variantsOf(t.species, variantTier)).toContain(t.variant);
      }
    }
  });
  it("repeated variants rotate and trees get their own yaw, so a row of poplars does not look copied", () => {
    const poplars = parkTrees(L, "high").filter((t) => t.species === "poplar");
    expect(new Set(poplars.map((t) => t.variant)).size).toBe(3);
    expect(new Set(poplars.map((t) => t.yaw.toFixed(3))).size).toBeGreaterThan(poplars.length - 3);
  });
  it("is deterministic", () => {
    expect(parkTrees(L, "high")).toEqual(parkTrees(L, "high"));
  });
  it("the photinia reads red and the rest green: its leaf tint is the only one with red far above green", () => {
    for (const t of parkTrees(L, "high")) expect(t.tint.r > 1.5 * t.tint.g, `${t.species} ${t.x},${t.z}`).toBe(t.x === v.photinia.x && t.z === v.photinia.z);
  });
});

describe("crowns fit the footprint the layout reserves (measured crown radius of the generated variants)", () => {
  it.each(TIERS)("%s: every real crown is inside its declared footprint (treeCrowns), so the layout clearance tests hold for the real geometry", (tier) => {
    const crowns = treeCrowns(L);
    for (const t of parkTrees(L, tier)) {
      const c = crowns.find((k) => k.x === t.x && k.z === t.z)!;
      expect(c, `${t.species} ${t.x},${t.z}`).toBeDefined();
      const r = crownRadius(t);
      // poplars: the ellipse is rx across the lot and rz along the wall; the circle of the crown must fit the narrower
      expect(r, `${t.species} ${t.x},${t.z}`).toBeLessThanOrEqual(Math.min(c.rx, c.rz) + 1e-9);
    }
  });
  it("the last poplar, next to the back wall, has a shorter footprint along the wall and its crown still fits", () => {
    const last = v.poplars[v.poplars.length - 1];
    const { rz } = poplarFootprint(L, last.z);
    expect(rz).toBeLessThan(1.3);
    for (const tier of ["high", "medium"] as const) expect(crownRadius(at(parkTrees(L, tier), last)[0])).toBeLessThanOrEqual(Math.min(PLAN.poplar.footprint, rz) + 1e-9);
  });
});

describe("backdropTrees: the neighbours' trees right behind the perimeter wall", () => {
  const { halfWidth, zBack, wallThickness } = L.lot;
  // distance from the trunk to the wall's outer face (to its corner when the tree stands past the end of a wall)
  const outerFace = (t: Planted) => Math.hypot(Math.max(0, Math.abs(t.x) - halfWidth - wallThickness / 2), Math.max(0, zBack - wallThickness / 2 - t.z));
  it.each(TIERS)("%s: every trunk stands within 9 m of the wall's outer face (they floated 20 to 30 m back before) and every crown clears the wall", (tier) => {
    const trees = backdropTrees(L, tier);
    expect(trees.length).toBeGreaterThan(15);
    for (const t of trees) {
      const gap = outerFace(t);
      expect(gap, `${t.x},${t.z}`).toBeLessThanOrEqual(9);
      expect(gap - crownRadius(t), `${t.x},${t.z}`).toBeGreaterThan(0.3);
    }
  });
  it("surrounds the lot: back and both sides, with no gap along the back wider than the crowns", () => {
    const trees = backdropTrees(L, "high");
    expect(trees.some((t) => t.x < -halfWidth)).toBe(true);
    expect(trees.some((t) => t.x > halfWidth)).toBe(true);
    const back = trees.filter((t) => t.z < zBack).map((t) => t.x).sort((a, b) => a - b);
    expect(back[0]).toBeLessThan(-halfWidth);
    expect(back[back.length - 1]).toBeGreaterThan(halfWidth);
    for (let i = 1; i < back.length; i++) expect(back[i] - back[i - 1]).toBeLessThanOrEqual(8);
  });
  it("is tall (7.5 to 14 m) and irregular", () => {
    const heights = backdropTrees(L, "high").map((t) => t.height);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(7.5);
    expect(Math.max(...heights)).toBeLessThanOrEqual(14);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(2.5);
  });
  it("uses the light variants on high and the lite ones on medium and low, and low plants fewer", () => {
    expect(backdropTrees(L, "high").every((t) => /^neighbour-light-\d$/.test(t.variant))).toBe(true);
    expect(backdropTrees(L, "medium").every((t) => /^neighbour-lite-\d$/.test(t.variant))).toBe(true);
    expect(backdropTrees(L, "low").every((t) => /^neighbour-lite-\d$/.test(t.variant))).toBe(true);
    expect(backdropTrees(L, "low").length).toBeLessThan(backdropTrees(L, "high").length);
  });
  it("their leaves are darker than the park's (mature, in the shade of the wall)", () => {
    const lum = (t: Planted) => t.tint.r + t.tint.g + t.tint.b;
    const mean = (list: Planted[]) => list.reduce((s, t) => s + lum(t), 0) / list.length;
    expect(mean(backdropTrees(L, "high"))).toBeLessThan(0.85 * mean(parkTrees(L, "high").filter((t) => t.species === "poplar")));
  });
});

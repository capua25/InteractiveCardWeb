import { describe, expect, it } from "vitest";
import { LAVENDER_TRIANGLES, TIER_BUDGETS, VEGETATION_TRIANGLES } from "./budgets";
import { TIERS } from "./quality";

describe("TIER_BUDGETS", () => {
  it("cada nivel tiene presupuesto y ninguno es más grande que el anterior en nada", () => {
    expect(Object.keys(TIER_BUDGETS).sort()).toEqual([...TIERS].sort());
    for (let i = 1; i < TIERS.length; i++) {
      const a = TIER_BUDGETS[TIERS[i - 1]], b = TIER_BUDGETS[TIERS[i]];
      expect(b.drawCalls).toBeLessThanOrEqual(a.drawCalls);
      expect(b.triangles).toBeLessThan(a.triangles);
      expect(b.textureMB).toBeLessThanOrEqual(a.textureMB);
    }
  });

  it("low es liviano de verdad para un teléfono: pocos draw calls, pocos triángulos, pocas texturas", () => {
    expect(TIER_BUDGETS.low.drawCalls).toBeLessThanOrEqual(90);
    expect(TIER_BUDGETS.low.triangles).toBeLessThanOrEqual(100_000); // era 40 000 antes de los árboles ez-tree (ver budgets.ts)
    expect(TIER_BUDGETS.low.textureMB).toBeLessThanOrEqual(5);
  });

  it("medium queda entre los dos: menos de dos tercios de los triángulos de high y más del doble que low", () => {
    expect(TIER_BUDGETS.medium.triangles).toBeLessThan(TIER_BUDGETS.high.triangles * (2 / 3));
    expect(TIER_BUDGETS.medium.triangles).toBeGreaterThan(TIER_BUDGETS.low.triangles * 2);
  });

  it("la vegetación y las lavandas caben dentro del presupuesto de triángulos de su nivel (el frame las cuenta dos veces con sombras)", () => {
    for (const t of TIERS) {
      expect(VEGETATION_TRIANGLES[t] + LAVENDER_TRIANGLES[t], t).toBeLessThan(TIER_BUDGETS[t].triangles);
    }
  });
});

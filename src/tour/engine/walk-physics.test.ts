import { describe, expect, it } from "vitest";
import type { Collider2D } from "../types";
import { isFree, resolve, stepWalk, type WalkWorld } from "./walk-physics";

const world = (colliders: Collider2D[] = [], walkable = { x0: -50, z0: -50, x1: 50, z1: 50 }): WalkWorld => ({
  colliders,
  walkable,
  radius: 0.25,
});

describe("walk-physics", () => {
  it("avanza lo pedido sin colliders", () => {
    const p = stepWalk({ x: 0, z: 0 }, { x: 0, z: -0.07 }, world());
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.z).toBeCloseTo(-0.07, 9);
  });

  it("desliza contra una pared en diagonal", () => {
    const w = world([{ kind: "box", x0: -5, x1: 5, z0: -1.2, z1: -1 }]);
    let p = { x: 0, z: -0.7 };
    for (let i = 0; i < 20; i++) p = stepWalk(p, { x: 0.05, z: -0.05 }, w);
    expect(p.z).toBeCloseTo(-0.75, 6);
    expect(p.x).toBeCloseTo(1.0, 6);
  });

  it("un delta enorme no atraviesa una pared de 0.2", () => {
    const w = world([{ kind: "box", x0: -5, x1: 5, z0: -1.2, z1: -1 }]);
    const p = stepWalk({ x: 0, z: 0 }, { x: 0, z: -10 }, w);
    expect(p.z).toBeGreaterThan(-1);
  });

  it("desde adentro de una caja sale por la cara más cercana", () => {
    const w = world([{ kind: "box", x0: -1, z0: -1, x1: 1, z1: 1 }]);
    const p = resolve({ x: 0.9, z: 0 }, w);
    expect(p.x).toBeCloseTo(1.25, 6);
    expect(p.z).toBeCloseTo(0, 6);
    expect(isFree(p, w)).toBe(true);
  });

  it("desde adentro de un círculo sale radialmente", () => {
    const w = world([{ kind: "circle", x: 0, z: 0, r: 1 }]);
    expect(resolve({ x: 0.5, z: 0 }, w).x).toBeCloseTo(1.25, 6);
  });

  it("walkable recorta la posición final", () => {
    const w = world([], { x0: -1, z0: -1, x1: 1, z1: 1 });
    expect(stepWalk({ x: 0, z: 0 }, { x: 5, z: 0 }, w).x).toBe(1);
  });

  it("isFree es falso tocando un collider", () => {
    const w = world([{ kind: "circle", x: 0, z: 0, r: 1 }]);
    expect(isFree({ x: 1.2, z: 0 }, w)).toBe(false);
    expect(isFree({ x: 1.26, z: 0 }, w)).toBe(true);
  });
});

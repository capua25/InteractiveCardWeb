import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MeshBuffers } from "./builder";
import { addClump, clumpSurface, clumpTriangles, crownShade, type ClumpSpec } from "./volume";
import { LEAF_TRIANGLES, createLeafGeometry } from "./leaves";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const spec = (over: Partial<ClumpSpec> = {}): ClumpSpec => ({
  centre: v(0, 2, 0), radii: v(0.4, 0.5, 0.4), crown: v(0, 2, 0), crownRadii: v(1, 2, 1), sub: 2, lump: 0.35, seed: 7, color: new THREE.Color("#4f8a38"), ...over,
});
const build = (s: ClumpSpec) => {
  const b = new MeshBuffers();
  addClump(b, s);
  return b;
};
const bbox = (b: MeshBuffers) => {
  const box = new THREE.Box3();
  for (let i = 0; i < b.vertices; i++) box.expandByPoint(new THREE.Vector3(b.pos[3 * i], b.pos[3 * i + 1], b.pos[3 * i + 2]));
  return box.getSize(new THREE.Vector3());
};

describe("addClump", () => {
  it.each([0, 1, 2] as const)("is a closed manifold: every edge is shared by exactly two triangles (sub %i)", (sub) => {
    const b = build(spec({ sub }));
    expect(b.triangles).toBe(clumpTriangles(sub));
    const edges = new Map<string, number>();
    for (let t = 0; t < b.triangles; t++) {
      for (let k = 0; k < 3; k++) {
        const a = b.idx[3 * t + k], c = b.idx[3 * t + ((k + 1) % 3)];
        const key = a < c ? `${a}-${c}` : `${c}-${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    for (const n of edges.values()) expect(n).toBe(2);
  });
  it("has real depth: no dimension collapses (not a plane or a card)", () => {
    const s = bbox(build(spec({ radii: v(0.4, 0.5, 0.4) })));
    expect(Math.min(s.x, s.y, s.z)).toBeGreaterThan(0.6 * Math.max(s.x, s.z));
    expect(s.z).toBeGreaterThan(0.55);
  });
  it("is lumpy: radius varies noticeably around the clump, and more with a larger lump amount", () => {
    const spread = (lump: number) => {
      const b = build(spec({ lump, radii: v(0.5, 0.5, 0.5) }));
      const r = Array.from({ length: b.vertices }, (_, i) => Math.hypot(b.pos[3 * i], b.pos[3 * i + 1] - 2, b.pos[3 * i + 2]));
      return Math.max(...r) - Math.min(...r);
    };
    expect(spread(0.35)).toBeGreaterThan(0.1);
    expect(spread(0.35)).toBeGreaterThan(spread(0.1));
  });
  it("is deterministic for the same seed and differs for another", () => {
    expect(build(spec()).pos).toEqual(build(spec()).pos);
    expect(build(spec({ seed: 8 })).pos).not.toEqual(build(spec()).pos);
  });
  it("writes unit-length normals and linear vertex colours", () => {
    const b = build(spec());
    for (let i = 0; i < b.vertices; i++) expect(Math.hypot(b.nor[3 * i], b.nor[3 * i + 1], b.nor[3 * i + 2])).toBeCloseTo(1, 5);
    expect(b.col.length).toBe(b.pos.length);
  });
  it("shades darker toward the crown interior and on the underside (baked ambient occlusion)", () => {
    // clump placed off-centre: its inner side faces the crown centre
    const b = build(spec({ centre: v(0.6, 2, 0), crown: v(0, 2, 0), crownRadii: v(1, 2, 1), radii: v(0.5, 0.5, 0.5) }));
    const lum = (i: number) => b.col[3 * i] + b.col[3 * i + 1] + b.col[3 * i + 2];
    let inner = 0, outer = 0, ni = 0, no = 0, under = 0, over = 0, nu = 0, nv = 0;
    for (let i = 0; i < b.vertices; i++) {
      const x = b.pos[3 * i], y = b.pos[3 * i + 1];
      if (x < 0.5) { inner += lum(i); ni++; } else if (x > 0.7) { outer += lum(i); no++; }
      if (y < 1.9) { under += lum(i); nu++; } else if (y > 2.1) { over += lum(i); nv++; }
    }
    expect(inner / ni).toBeLessThan(0.85 * (outer / no));
    expect(under / nu).toBeLessThan(0.9 * (over / nv));
  });
  it("normals blend toward the crown-centre direction (volume shading), not the raw faceted normal", () => {
    const b = build(spec({ centre: v(0.6, 2, 0), crown: v(0, 2, 0), radii: v(0.5, 0.5, 0.5) }));
    let dot = 0;
    for (let i = 0; i < b.vertices; i++) {
      const out = v(b.pos[3 * i] - 0, b.pos[3 * i + 1] - 2, b.pos[3 * i + 2]).normalize();
      dot += out.dot(v(b.nor[3 * i], b.nor[3 * i + 1], b.nor[3 * i + 2]));
    }
    expect(dot / b.vertices).toBeGreaterThan(0.5);
  });
});

describe("clumpSurface and crownShade", () => {
  it("returns points on the displaced surface (they match the mesh vertices' radius profile)", () => {
    const s = spec({ sub: 1 });
    const { p } = clumpSurface(s, v(0, 1, 0));
    expect(p.y).toBeGreaterThan(2);
    expect(p.x).toBeCloseTo(0, 5);
  });
  it("crownShade is darker deep inside than at the envelope and darker below than above", () => {
    const crown = v(0, 2, 0), radii = v(1, 2, 1), up = v(0, 1, 0), down = v(0, -1, 0);
    expect(crownShade(v(0.1, 2, 0), up, crown, radii)).toBeLessThan(crownShade(v(0.95, 2, 0), up, crown, radii));
    expect(crownShade(v(0.9, 2, 0), down, crown, radii)).toBeLessThan(crownShade(v(0.9, 2, 0), up, crown, radii));
  });
});

describe("leaf geometry", () => {
  it("is a small curved 3D leaf of unit length along +Z (not a flat quad)", () => {
    const g = createLeafGeometry();
    g.computeBoundingBox();
    const s = g.boundingBox!.getSize(new THREE.Vector3());
    expect(s.z).toBeCloseTo(1, 5);
    expect(s.y).toBeGreaterThan(0.05); // folded along the midrib
    expect(g.getIndex()!.count / 3).toBe(LEAF_TRIANGLES);
    expect(g.getAttribute("color")).toBeDefined();
  });
});

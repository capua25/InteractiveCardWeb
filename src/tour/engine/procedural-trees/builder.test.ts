import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { addBlade, addLeaf, addTube, ellipseClamp, MeshBuffers, TreeKit } from "./builder";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const col = new THREE.Color("#446644");

describe("addTube", () => {
  const path = [V(0, 0, 0), V(0, 1, 0), V(0.1, 2, 0), V(0.1, 3, 0)];
  it("builds a tapered tube: sides × (points − 1) × 2 triangles, ring radius follows the radii", () => {
    const b = new MeshBuffers();
    addTube(b, path, [0.2, 0.15, 0.1, 0.02], 6, col);
    expect(b.triangles).toBe(6 * 3 * 2);
    expect(b.vertices).toBe(6 * 4);
    const ringRadius = (ring: number) => {
      const c = path[ring];
      return Math.hypot(b.pos[3 * (ring * 6)] - c.x, b.pos[3 * (ring * 6) + 1] - c.y, b.pos[3 * (ring * 6) + 2] - c.z);
    };
    expect(ringRadius(0)).toBeCloseTo(0.2, 6);
    expect(ringRadius(3)).toBeCloseTo(0.02, 6);
  });
  it("has outward unit normals and counter-clockwise (outward) winding", () => {
    const b = new MeshBuffers();
    addTube(b, [V(0, 0, 0), V(0, 1, 0)], [0.1, 0.1], 5, col);
    for (let i = 0; i < b.vertices; i++) expect(Math.hypot(b.nor[3 * i], b.nor[3 * i + 1], b.nor[3 * i + 2])).toBeCloseTo(1, 6);
    for (let t = 0; t < b.triangles; t++) {
      const [a, c, d] = [b.idx[3 * t], b.idx[3 * t + 1], b.idx[3 * t + 2]].map((i) => V(b.pos[3 * i], b.pos[3 * i + 1], b.pos[3 * i + 2]));
      const face = new THREE.Vector3().crossVectors(c.clone().sub(a), d.clone().sub(a));
      const outward = V((a.x + c.x + d.x) / 3, 0, (a.z + c.z + d.z) / 3);
      expect(face.dot(outward)).toBeGreaterThan(0);
    }
  });
});

describe("addLeaf", () => {
  const spec = { base: V(0, 0, 0), dir: V(0, 0, 1), up: V(0, 1, 0), length: 0.2, width: 0.1, fold: 0.5, color: col, crown: V(0, -1, 0), bend: 0.5 };
  it("is a folded (non-planar) 4-vertex, 2-triangle leaf of the requested size", () => {
    const b = new MeshBuffers();
    addLeaf(b, spec);
    expect(b.vertices).toBe(4);
    expect(b.triangles).toBe(2);
    const g = b.geometry();
    const s = g.boundingBox!.getSize(new THREE.Vector3());
    expect(s.z).toBeCloseTo(0.2, 1);
    // the side vertices are lifted off the midrib plane: the leaf has depth
    expect(Math.min(s.x, s.y)).toBeGreaterThan(0.02);
  });
  it("is darker at the base than at the tip", () => {
    const b = new MeshBuffers();
    addLeaf(b, spec);
    expect(b.col[0]).toBeLessThan(b.col[3 * 2]);
  });
});

describe("addBlade", () => {
  it("is a keeled ribbon: 3 vertices per row and 4 triangles per segment, with a raised centre", () => {
    const b = new MeshBuffers();
    const path = [V(0, 0, 0), V(0, 0.5, 0.05), V(0, 1, 0.15), V(0, 1.4, 0.35)];
    addBlade(b, path, [0.1, 0.1, 0.08, 0.01], V(1, 0, 0), 0.7, col, col);
    expect(b.vertices).toBe(12);
    expect(b.triangles).toBe(3 * 4);
    // the keel vertex is off the plane of the two edges (cross-section is a V)
    expect(Math.abs(b.pos[3 * 1 + 2] - b.pos[3 * 0 + 2])).toBeGreaterThan(0.01);
  });
});

describe("TreeKit", () => {
  it("counts the triangles of both buffers and confines new vertices to an ellipse, lifted above the grass", () => {
    const k = new TreeKit();
    const m = k.mark();
    addTube(k.bark, [V(0, -0.5, 0), V(3, 1, 0)], [0.1, 0.05], 4, col);
    k.confine(m, ellipseClamp(0, 0, 1, 2));
    for (let i = 0; i < k.bark.vertices; i++) {
      expect((k.bark.pos[3 * i] / 1) ** 2 + (k.bark.pos[3 * i + 2] / 2) ** 2).toBeLessThanOrEqual(1);
      expect(k.bark.pos[3 * i + 1]).toBeGreaterThanOrEqual(0);
    }
    expect(k.triangles).toBe(k.bark.triangles + k.foliage.triangles);
  });
});

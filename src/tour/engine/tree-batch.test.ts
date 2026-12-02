import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { mergeTreeInstances, type TreeInstance } from "./tree-batch";

const unit = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const inst = (o: Partial<TreeInstance> = {}): TreeInstance => ({ geometry: unit(), x: 0, z: 0, height: 1, squeeze: 1, yaw: 0, tint: new THREE.Color(1, 1, 1), ...o });
const at = (g: THREE.BufferGeometry, i: number) => new THREE.Vector3().fromBufferAttribute(g.getAttribute("position"), i);

describe("mergeTreeInstances", () => {
  it("is one geometry with the triangles of every instance, and null with none", () => {
    const g = mergeTreeInstances([inst(), inst({ x: 5 }), inst({ z: 5 })])!;
    expect(g.getIndex()!.count / 3).toBe(6);
    expect(g.getAttribute("position").count).toBe(12);
    expect(mergeTreeInstances([])).toBeNull();
  });
  it("puts each instance at its x, z, scales it to its height and leaves the source geometry untouched", () => {
    const source = unit();
    const g = mergeTreeInstances([inst({ geometry: source, x: 3, z: -2, height: 4 })])!;
    expect(at(g, 0).toArray()).toEqual([3, 0, -2]);
    expect(at(g, 2).y).toBeCloseTo(4, 6); // the vertex at y = 1
    expect(at(source, 2).toArray()).toEqual([0, 1, 0]);
  });
  it("squeeze scales only the horizontal axes; yaw turns the tree around its trunk", () => {
    const g = mergeTreeInstances([inst({ height: 2, squeeze: 0.5, yaw: Math.PI / 2 })])!;
    // vertex (1, 0, 0): horizontal scale 2 * 0.5 = 1, then a quarter turn: x -> -z
    const p = at(g, 1);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(-1, 6);
    expect(at(g, 2).y).toBeCloseTo(2, 6);
  });
  it("never leaves a vertex below the grass: what dips under y = 0 is laid on it", () => {
    const low = unit();
    low.setAttribute("position", new THREE.Float32BufferAttribute([0, -0.4, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
    const g = mergeTreeInstances([inst({ geometry: low, height: 2 })])!;
    expect(at(g, 0).y).toBe(0);
    expect(at(g, 2).y).toBeCloseTo(2, 6);
  });
  it("tints every vertex of an instance with its own colour", () => {
    const g = mergeTreeInstances([inst({ tint: new THREE.Color(0.5, 1, 2) }), inst({ tint: new THREE.Color(1, 1, 1) })])!;
    const c = g.getAttribute("color");
    expect([c.getX(0), c.getY(0), c.getZ(0)]).toEqual([expect.closeTo(0.5, 5), 1, 2]);
    expect(c.getX(4)).toBe(1);
  });
});

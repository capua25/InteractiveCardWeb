import path from "node:path";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyCrownNormals, createNetworkTreeSource, parseTreeGlb, treeGeometryFrom, treeSource, useTreeSource } from "./tree-assets";
import { createDiskTreeSource, readArrayBuffer } from "./test-tree-source";

const GLB = path.resolve(__dirname, "../../../public/venues/barbatos/trees/poplar-light-1.glb");
const bytes = () => readArrayBuffer(GLB);

describe("parseTreeGlb: a generated variant", () => {
  it("gives a branches mesh (position, normal, uv) and a leaves mesh with crown normals computed at load", async () => {
    const { branches, leaves } = await parseTreeGlb(bytes());
    for (const name of ["position", "normal", "uv"]) expect(branches.getAttribute(name), `branches ${name}`).toBeDefined();
    for (const name of ["position", "normal", "uv"]) expect(leaves.getAttribute(name), `leaves ${name}`).toBeDefined();
    const n = leaves.getAttribute("normal");
    for (let i = 0; i < n.count; i += 97) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
  });
  it("is 1 m high with the trunk on the origin and fewer than 65 535 vertices per part", async () => {
    const { branches, leaves } = await parseTreeGlb(bytes());
    const box = new THREE.Box3();
    for (const g of [branches, leaves]) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      expect(g.getAttribute("position").count).toBeLessThan(65535);
    }
    expect(box.max.y).toBeCloseTo(1, 2);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.05);
    expect(Math.abs(box.min.x + box.max.x)).toBeLessThan(0.3);
  });
  it("rejects a scene without the expected meshes", () => {
    expect(() => treeGeometryFrom(new THREE.Group())).toThrow(/mesh/);
  });
});

describe("applyCrownNormals", () => {
  it("points away from the crown centre and leans up: the top of a crown faces the sky, the underside is not black", () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([2, 0, 0, -2, 0, 0, 0, 2, 0, 1, -2, 0], 3));
    applyCrownNormals(g);
    const n = g.getAttribute("normal");
    expect(n.getX(0)).toBeGreaterThan(0.5);
    expect(n.getX(1)).toBeLessThan(-0.5);
    expect(n.getY(2)).toBeGreaterThan(0.9);
    expect(n.getY(3)).toBeGreaterThan(-0.6); // biased up: the pure radial direction would be -0.89
  });
});

describe("network source", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("fetches a variant once for the page's lifetime and forgets a failed fetch so the next build retries", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValue({ ok: true, arrayBuffer: async () => bytes() });
    vi.stubGlobal("fetch", fetchMock);
    const source = createNetworkTreeSource("/trees");
    await expect(source.geometry("x")).rejects.toThrow(/404/);
    const a = source.geometry("x");
    expect(source.geometry("x")).toBe(a);
    await a;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith("/trees/x.glb");
  });
});

describe("tree source holder", () => {
  it("serves the injected source and restores the previous one", () => {
    const mine = createDiskTreeSource();
    const restore = useTreeSource(mine);
    expect(treeSource()).toBe(mine);
    restore();
    expect(treeSource()).not.toBe(mine);
  });
});

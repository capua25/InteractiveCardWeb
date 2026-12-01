import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { BARBATOS_LAYOUT } from "../layout";
import { mannequin } from "./mannequin";

const ctx = { ...createTestEngineContext(), layout: BARBATOS_LAYOUT };
const { x, z, height, radius } = BARBATOS_LAYOUT.mannequin;

function meshes(obj: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

function boxOf(mesh: THREE.Mesh): THREE.Box3 {
  mesh.updateWorldMatrix(true, false);
  return new THREE.Box3().setFromObject(mesh);
}

function triangles(mesh: THREE.Mesh): number {
  const g = mesh.geometry;
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}

describe("human scale mannequin", () => {
  const obj = mannequin.build(ctx);
  const all = meshes(obj);
  obj.updateMatrixWorld(true);

  it("is 1.75 m tall, standing on the floor", () => {
    const box = new THREE.Box3().setFromObject(obj);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(height, 6);
  });

  it("stays within the footprint (2·radius) centered on layout.mannequin", () => {
    const box = new THREE.Box3().setFromObject(obj);
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(2 * radius);
    expect(box.max.z - box.min.z).toBeLessThanOrEqual(2 * radius);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(x, 1);
    expect((box.min.z + box.max.z) / 2).toBeCloseTo(z, 1);
  });

  it("has head, neck, torso, two arms with hands and two legs with feet as distinct parts", () => {
    const names = all.map((m) => m.name);
    for (const part of ["head", "neck", "chest", "hips"]) expect(names).toContain(part);
    for (const side of ["l", "r"]) {
      for (const part of ["upper-arm", "forearm", "hand", "thigh", "shin", "foot"]) {
        expect(names).toContain(`${part}-${side}`);
      }
    }
  });

  it("head on top, hands at mid height, feet on the floor", () => {
    const by = (n: string) => all.find((m) => m.name === n)!;
    expect(boxOf(by("head")).max.y).toBeCloseTo(height, 6);
    expect(boxOf(by("head")).min.y).toBeGreaterThan(1.45);
    for (const side of ["l", "r"]) {
      const hand = boxOf(by(`hand-${side}`));
      expect(hand.max.y).toBeLessThan(1.0);
      expect(hand.min.y).toBeGreaterThan(0.6);
      expect(boxOf(by(`foot-${side}`)).min.y).toBeCloseTo(0, 6);
    }
  });

  it("arms hang clear of the torso and feet point toward +z", () => {
    const by = (n: string) => all.find((m) => m.name === n)!;
    const waist = boxOf(by("waist"));
    for (const side of ["l", "r"]) {
      const forearm = boxOf(by(`forearm-${side}`));
      const outward = side === "r" ? forearm.min.x - waist.max.x : waist.min.x - forearm.max.x;
      expect(outward).toBeGreaterThan(0);
    }
    const foot = boxOf(by("foot-l"));
    expect(foot.max.z - z).toBeGreaterThan(z - foot.min.z);
  });

  it("uses at least 4 flat untextured materials and stays mergeable", () => {
    const mats = new Set(all.map((m) => m.material as THREE.MeshStandardMaterial));
    expect(mats.size).toBeGreaterThanOrEqual(4);
    for (const m of mats) {
      expect(m.map).toBeNull();
      expect(m.transparent).toBe(false);
    }
    obj.traverse((o) => expect(o.userData.noMerge).toBeFalsy());
  });

  it("keeps a modest triangle budget (< 3000)", () => {
    const total = all.reduce((n, m) => n + triangles(m), 0);
    expect(total).toBeGreaterThan(300);
    expect(total).toBeLessThan(3000);
  });
});

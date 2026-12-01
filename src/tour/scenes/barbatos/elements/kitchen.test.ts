import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestEngineContext } from "@/tour/engine/test-context";
import type { MaterialKey } from "@/tour/engine/materials";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";

const ctx = { ...createTestEngineContext(), layout: BARBATOS_LAYOUT };
const L = BARBATOS_LAYOUT;
const K = L.kitchen;
const a = L.annex;
const S = L.south;

const build = (id: string) => {
  const el = ELEMENTS.find((e) => e.id === id);
  if (!el) throw new Error(`missing element ${id}`);
  const obj = el.build(ctx);
  obj.updateMatrixWorld(true);
  return obj;
};
const meshes = (obj: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};
const withKey = (obj: THREE.Object3D, key: MaterialKey) => meshes(obj).filter((m) => m.material === ctx.materials(key));
const SEE_THROUGH = [ctx.materials("glass"), ctx.materials("frostedGlass")];

/** First opaque thing hit by a horizontal ray travelling toward -x through the gable, annex and kitchen elements. */
function firstHitWest(y: number, z: number) {
  const objs = ["gables", "south-wall", "annex", "kitchen"].map(build);
  const ray = new THREE.Raycaster(new THREE.Vector3(-8.6, y, z), new THREE.Vector3(-1, 0, 0), 0, 12);
  const hit = ray
    .intersectObjects(objs, true)
    .find((h) => !SEE_THROUGH.includes((h.object as THREE.Mesh).material as THREE.MeshStandardMaterial));
  return hit ? { x: hit.point.x, material: (hit.object as THREE.Mesh).material } : null;
}

describe("S3: kitchen layout fits the annex shell", () => {
  it("kitchen, corridor and vestibule are inside the annex footprint, ceiling below the roof slab", () => {
    const x0 = a.x - a.width / 2, x1 = a.x + a.width / 2;
    for (const r of [K.room, K.corridor, K.vestibule]) {
      expect(r.x0).toBeGreaterThanOrEqual(x0);
      expect(r.x1).toBeLessThanOrEqual(x1);
      expect(r.z0).toBeGreaterThanOrEqual(a.zBack);
      expect(r.z1).toBeLessThanOrEqual(a.zFront);
    }
    expect(K.ceilingY).toBeGreaterThan(2.5);
    expect(K.ceilingY).toBeLessThan(a.height);
  });

  it("the corridor continues the opening cut in the gable; the kitchen sits behind the bar side", () => {
    expect(K.corridor.z0).toBeCloseTo(S.corridor.z0, 6);
    expect(K.corridor.z1).toBeCloseTo(S.corridor.z1, 6);
    expect(K.room.z1).toBeGreaterThanOrEqual(S.kitchenDoor.z1);
    expect(K.room.z1).toBeLessThan(S.corridor.z0);
    expect(K.room.z0).toBeLessThan(S.passWindows[0].z0);
  });

  it("fixtures exist, stay inside the room and below the ceiling", () => {
    const names = ["fridgeCounter", "alcove", "grillCart", "table", "passCounter", "shelving", "bin"] as const;
    for (const n of names) {
      const f = K.fixtures[n];
      expect(f, n).toBeDefined();
      expect(f.x0).toBeGreaterThanOrEqual(K.room.x0 - 1e-9);
      expect(f.x1).toBeLessThanOrEqual(K.room.x1 + 1e-9);
      expect(f.z0).toBeGreaterThanOrEqual(K.room.z0 - 1e-9);
      expect(f.z1).toBeLessThanOrEqual(K.room.z1 + 1e-9);
      expect(f.y1).toBeLessThan(K.ceilingY);
    }
  });

  it("kitchen element stays inside the annex bounds", () => {
    const b = new THREE.Box3().setFromObject(build("kitchen"));
    expect(b.min.x).toBeGreaterThanOrEqual(a.x - a.width / 2 - 1e-6);
    expect(b.max.x).toBeLessThanOrEqual(a.x + a.width / 2 + 1e-6);
    expect(b.min.z).toBeGreaterThanOrEqual(a.zBack - 1e-6);
    expect(b.max.z).toBeLessThanOrEqual(a.zFront + 1e-6);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(b.max.y).toBeLessThanOrEqual(K.ceilingY + 1e-6);
  });

  it("is modelled from the photos: marble walls, stainless steel, grey-green corridor, wooden table, hood lintel", () => {
    const k = build("kitchen");
    for (const key of ["marble", "steel", "greenWall", "wood", "cement", "metal"] as const) {
      expect(withKey(k, key).length, key).toBeGreaterThan(0);
    }
    // marble lines the long wall (x = room.x0) of the kitchen
    const marble = new THREE.Box3();
    for (const m of withKey(k, "marble")) marble.expandByObject(m);
    expect(marble.min.x).toBeCloseTo(K.room.x0 - 0.03, 6);
    expect(marble.max.z - marble.min.z).toBeGreaterThan(8);
    // the long table is in the middle of the room
    const t = K.fixtures.table;
    expect((t.z1 - t.z0)).toBeGreaterThan(3);
    expect((t.x0 + t.x1) / 2).toBeGreaterThan(K.room.x0 + 1.5);
    expect((t.x0 + t.x1) / 2).toBeLessThan(K.room.x1 - 1.5);
  });

  it("white panel ceiling with rectangular LED panels, hidden together with the roof (Sin techo)", () => {
    const el = ELEMENTS.find((e) => e.id === "kitchen-ceiling");
    expect(el?.group).toBe("roof");
    const c = build("kitchen-ceiling");
    expect(withKey(c, "panelWhite").length).toBeGreaterThan(0);
    const leds = withKey(c, "led");
    expect(leds.length).toBeGreaterThanOrEqual(4);
    for (const l of leds) {
      const b = new THREE.Box3().setFromObject(l);
      expect(b.max.y).toBeLessThanOrEqual(K.ceilingY + 1e-6);
      expect(b.min.y).toBeGreaterThan(K.ceilingY - 0.15);
      expect(b.max.x - b.min.x).toBeGreaterThan(0.2);
      expect(b.max.z - b.min.z).toBeGreaterThan(0.2);
    }
    expect(new THREE.Box3().setFromObject(withKey(c, "panelWhite")[0]).min.y).toBeCloseTo(K.ceilingY, 6);
  });

  it("round extractor fan and a small window on the marble wall", () => {
    expect(withKey(build("kitchen"), "metal").some((m) => (m.geometry as THREE.BufferGeometry).type === "CylinderGeometry")).toBe(true);
    const win = a.x - a.width / 2;
    const frames = withKey(build("annex"), "metal").filter((m) => Math.abs(m.position.x - (win + 0.1)) < 0.2);
    expect(frames.length).toBeGreaterThan(0);
  });
});

describe("S3: the openings of the gable now lead somewhere", () => {
  it("the kitchen door is open: a ray through it reaches the marble wall, not a door slab or a dark backing", () => {
    const z = (S.kitchenDoor.z0 + S.kitchenDoor.z1) / 2;
    const hit = firstHitWest(1.0, z)!;
    expect(hit).not.toBeNull();
    expect(hit.x).toBeCloseTo(K.room.x0, 3);
    expect(hit.material).toBe(ctx.materials("marble"));
  });

  it("the corridor runs to a closed white door at its end", () => {
    const hit = firstHitWest(1.0, (S.corridor.z0 + S.corridor.z1) / 2)!;
    expect(hit.x).toBeCloseTo(K.corridor.doorX, 3);
    expect(hit.material).toBe(ctx.materials("acWhite"));
    expect(K.corridor.x1 - K.corridor.doorX).toBeGreaterThan(3);
  });

  it("the 6-pane window looks into a small room, not a dark plane against the gable", () => {
    const hit = firstHitWest(1.75, (S.paneWindow.z0 + S.paneWindow.z1) / 2)!;
    expect(hit.x).toBeCloseTo(K.vestibule.x0, 3);
    expect(hit.material).toBe(ctx.materials("greenWall"));
    expect(withKey(build("south-wall"), "woodDark")).toHaveLength(0);
    expect(withKey(build("south-wall"), "hearth")).toHaveLength(0);
  });

  it("the extractor fan sits right above the sliding window (photos 09-10)", () => {
    expect(K.fan.z).toBeCloseTo((K.window.z0 + K.window.z1) / 2, 2);
    expect(K.fan.y).toBeGreaterThan(K.window.y1);
  });

  it("the corridor sconces and the electrical board are on the -z wall (photo 03: right-hand wall walking in)", () => {
    const c = K.corridor;
    const inCorridor = (m: THREE.Mesh) => m.position.x > c.x0 && m.position.x < c.x1 && m.position.y > 1.2 && m.position.z > c.z0 && m.position.z < c.z1;
    const emitters = withKey(build("kitchen"), "sconce").filter(inCorridor);
    expect(emitters).toHaveLength(2);
    for (const m of emitters) expect(m.position.z).toBeLessThan((c.z0 + c.z1) / 2);
    const board = withKey(build("kitchen"), "acWhite").filter((m) => inCorridor(m) && Math.abs(m.position.y - 1.5) < 0.01);
    expect(board).toHaveLength(1);
    expect(board[0].position.z).toBeLessThan((c.z0 + c.z1) / 2);
  });

  it("the pass-through windows see the kitchen: a stainless counter sits right under them", () => {
    const c = K.fixtures.passCounter;
    for (const w of S.passWindows) {
      expect(c.z0).toBeLessThan(w.z0);
      expect(c.z1).toBeGreaterThan(w.z1);
    }
    expect(c.y1).toBeLessThan(S.passWindows[0].sill);
  });
});

describe("S3: annex exterior from the photos", () => {
  it("chimney with a metal cap above the annex roof, hidden with the roof", () => {
    const el = ELEMENTS.find((e) => e.id === "annex-chimney");
    expect(el?.group).toBe("roof");
    const g = build("annex-chimney");
    const stack = withKey(g, "annexStucco");
    expect(stack.length).toBeGreaterThan(0);
    expect(new THREE.Box3().setFromObject(stack[0]).min.y).toBeGreaterThanOrEqual(a.height - 1e-6);
    const cap = withKey(g, "metal");
    expect(cap.length).toBeGreaterThan(0);
    const sb = new THREE.Box3().setFromObject(stack[0]);
    const cb = new THREE.Box3().setFromObject(cap[0]);
    expect(cb.min.y).toBeGreaterThanOrEqual(sb.max.y - 0.1);
    expect(cb.max.x - cb.min.x).toBeGreaterThan(sb.max.x - sb.min.x); // the cap overhangs
  });

  it("the long west wall is painted stucco on a stone plinth, not full stone (photos 01-02)", () => {
    const walls = meshes(build("annex")).filter((m) => {
      const b = new THREE.Box3().setFromObject(m);
      return Math.abs(b.min.x - (a.x - a.width / 2)) < 0.02 && b.max.z - b.min.z > 10 && b.max.y - b.min.y >= a.height - 0.01;
    });
    expect(walls).toHaveLength(1);
    expect(walls[0].material).toBe(ctx.materials("annexStucco"));
    const plinth = withKey(build("annex"), "stone").filter((m) => {
      const b = new THREE.Box3().setFromObject(m);
      return b.min.x < a.x - a.width / 2 + 0.01 && b.max.z - b.min.z > 10 && b.max.y < a.height / 2;
    });
    expect(plinth.length).toBeGreaterThan(0);
  });

  it("the chimney stack is about 1.5 m wide and 1.3 m tall (photo 01: ~45% of the wall height wide)", () => {
    const sb = new THREE.Box3().setFromObject(withKey(build("annex-chimney"), "annexStucco")[0]);
    expect(sb.max.z - sb.min.z).toBeGreaterThan(1.0);
    expect(Math.max(sb.max.x - sb.min.x, sb.max.z - sb.min.z)).toBeGreaterThanOrEqual(1.4);
    expect(sb.max.y - sb.min.y).toBeGreaterThanOrEqual(1.25);
  });

  it("two louvres on the outside walls", () => {
    const groups: THREE.Object3D[] = [];
    build("annex").traverse((o) => {
      if (o.name === "louvre") groups.push(o);
    });
    expect(groups).toHaveLength(2);
  });

  it("the long horizontal rear window is glazed (the kitchen sees out)", () => {
    expect(withKey(build("annex"), "glass").length).toBeGreaterThan(0);
  });
});

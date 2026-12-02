import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";

const ctx = { ...createTestEngineContext(), layout: BARBATOS_LAYOUT };
const L = BARBATOS_LAYOUT;
const { hx, hz, wallThickness: T, wallHeight: WH } = L.hall;
const S = L.south;

const build = (id: string) => {
  const el = ELEMENTS.find((e) => e.id === id);
  if (!el) throw new Error(`falta el elemento ${id}`);
  const obj = el.build(ctx);
  obj.updateMatrixWorld(true);
  return obj;
};
const meshesWith = (obj: THREE.Object3D, key: Parameters<typeof ctx.materials>[0]) => {
  const out: THREE.Mesh[] = [];
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === ctx.materials(key)) out.push(o as THREE.Mesh);
  });
  return out;
};
const boxOf = (meshes: THREE.Object3D[]) => {
  const b = new THREE.Box3();
  for (const m of meshes) b.expandByObject(m);
  return b;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

describe("S1: bloque gris en las caras interiores del salón", () => {
  // Caras interiores: frente z = hz − T (hacia +z), fondo z = −hz + T, hastiales x = ±(hx − T).
  const cases: { id: string; axis: "x" | "z"; inner: number; outer: number; sign: 1 | -1 }[] = [
    { id: "front-wall", axis: "z", inner: hz - T, outer: hz, sign: 1 },
    { id: "back-wall", axis: "z", inner: -hz + T, outer: -hz, sign: -1 },
  ];
  it.each(cases)("$id: el bloque queda del lado interior y el exterior sigue siendo revoque", ({ id, axis, inner, outer, sign }) => {
    const obj = build(id);
    const block = meshesWith(obj, "block");
    const plaster = meshesWith(obj, "plaster");
    expect(block.length).toBeGreaterThan(0);
    expect(plaster.length).toBeGreaterThan(0);
    const bb = boxOf(block);
    const pb = boxOf(plaster);
    // el bloque toca la cara interior y no pasa de ~15 cm de espesor
    expect(near(sign > 0 ? bb.min[axis] : bb.max[axis], inner)).toBe(true);
    expect(Math.abs(bb.max[axis] - bb.min[axis])).toBeLessThanOrEqual(0.15);
    // el revoque conserva la cara exterior y no asoma a la interior
    expect(near(sign > 0 ? pb.max[axis] : pb.min[axis], outer)).toBe(true);
    expect(sign > 0 ? pb.min[axis] >= inner + 0.05 : pb.max[axis] <= inner - 0.05).toBe(true);
  });

  it("gables: el hastial −x lleva bloque hacia adentro (x = −hx + T) y el +x hacia su cara interior (x = hx − T)", () => {
    const obj = build("gables");
    const block = meshesWith(obj, "block");
    const plaster = meshesWith(obj, "plaster");
    const west = boxOf(block.filter((m) => new THREE.Box3().setFromObject(m).max.x < 0));
    const east = boxOf(block.filter((m) => new THREE.Box3().setFromObject(m).min.x > 0));
    expect(near(west.max.x, -hx + T)).toBe(true);
    expect(west.max.x - west.min.x).toBeLessThan(T); // el hastial sur casi entero es bloque (jambas de las aberturas)
    expect(near(east.min.x, hx - T)).toBe(true);
    expect(east.max.x - east.min.x).toBeLessThanOrEqual(0.15);
    const pw = boxOf(plaster.filter((m) => new THREE.Box3().setFromObject(m).max.x < 0));
    const pe = boxOf(plaster.filter((m) => new THREE.Box3().setFromObject(m).min.x > 0));
    expect(near(pw.min.x, -hx)).toBe(true);
    expect(near(pe.max.x, hx)).toBe(true);
  });
});

// Rayo +x a (y, z): ¿atraviesa el hastial −x (solo cuenta lo que queda en x < 0)?
function blockedWest(obj: THREE.Object3D, y: number, z: number) {
  const ray = new THREE.Raycaster(new THREE.Vector3(-hx - 2, y, z), new THREE.Vector3(1, 0, 0));
  return ray.intersectObject(obj, true).some((h) => h.point.x < 0);
}

describe("S2: hastial sur (−x) con aberturas reales", () => {
  it("posiciones documentadas de las aberturas (contrato para la cocina)", () => {
    expect(S.corridor).toMatchObject({ z0: 0.5, z1: 1.6, height: 2.2 });
    expect(S.kitchenDoor).toMatchObject({ z0: -0.8, z1: 0.15, height: 2.05 });
    // photos 06-08 show ONE frosted pass-through window behind the bar (the second one was an invention)
    expect(S.passWindows).toHaveLength(1);
    expect(S.passWindows[0]).toMatchObject({ z0: -2.15, z1: -1.2, sill: 1.05, height: 1.35 });
    expect(S.paneWindow).toMatchObject({ z0: 2, z1: 3.3, sill: 1.0, height: 1.5 });
  });

  it("las aberturas están dentro del hastial y no se pisan", () => {
    const spans = [S.corridor, S.kitchenDoor, ...S.passWindows, S.paneWindow].map((o) => [o.z0, o.z1]).sort((a, b) => a[0] - b[0]);
    for (const [z0, z1] of spans) {
      expect(z1).toBeGreaterThan(z0);
      expect(z0).toBeGreaterThanOrEqual(-(hz - T));
      expect(z1).toBeLessThanOrEqual(hz - T);
    }
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThan(spans[i - 1][1]);
  });

  it("el hastial −x está cortado en esos huecos y macizo alrededor", () => {
    const g = build("gables");
    const holes = [
      { name: "pasillo", z: (S.corridor.z0 + S.corridor.z1) / 2, y: S.corridor.height / 2 },
      { name: "puerta cocina", z: (S.kitchenDoor.z0 + S.kitchenDoor.z1) / 2, y: S.kitchenDoor.height / 2 },
      { name: "ventana 1", z: (S.passWindows[0].z0 + S.passWindows[0].z1) / 2, y: S.passWindows[0].sill + S.passWindows[0].height / 2 },
      { name: "ventana 6 paños", z: (S.paneWindow.z0 + S.paneWindow.z1) / 2, y: S.paneWindow.sill + S.paneWindow.height / 2 },
    ];
    for (const h of holes) expect(blockedWest(g, h.y, h.z), h.name).toBe(false);
    // macizo: sobre el dintel del pasillo, junto a la ventana (sin segunda ventana) y bajo el alféizar
    expect(blockedWest(g, 3.0, 0)).toBe(true);
    expect(blockedWest(g, 1.7, S.passWindows[0].z0 - 0.05)).toBe(true);
    expect(blockedWest(g, 0.4, (S.passWindows[0].z0 + S.passWindows[0].z1) / 2)).toBe(true);
  });
});

describe("S2: elementos del hastial sur", () => {
  const inside = (b: THREE.Box3) => {
    expect(b.min.x).toBeGreaterThanOrEqual(-hx + T - 0.05);
    expect(b.max.x).toBeLessThanOrEqual(hx - T);
    expect(b.min.z).toBeGreaterThanOrEqual(-(hz - T) - 0.05);
    expect(b.max.z).toBeLessThanOrEqual(hz - T + 0.05);
    expect(b.min.y).toBeGreaterThanOrEqual(0);
  };

  it("aire acondicionado alto sobre el hastial, dentro del salón", () => {
    const obj = build("south-wall");
    const ac = meshesWith(obj, "acWhite");
    expect(ac).toHaveLength(1);
    const b = boxOf(ac);
    inside(b);
    expect(b.min.y).toBeGreaterThan(3.8);
    expect(b.max.y).toBeLessThan(5);
    expect(b.max.x - b.min.x).toBeLessThan(0.4);
    expect(b.max.z - b.min.z).toBeGreaterThan(0.8);
    expect(near(b.min.x, -hx + T)).toBe(true);
  });

  it("la puerta de la cocina es de madera y las ventanas pasaplatos llevan vidrio esmerilado", () => {
    const obj = build("south-wall");
    expect(meshesWith(obj, "wood").length).toBeGreaterThan(0);
    expect(meshesWith(obj, "frostedGlass").length).toBeGreaterThanOrEqual(2);
    expect(meshesWith(obj, "fluted").length).toBeGreaterThan(0);
  });

  it("entrepiso: marco negro a ~2.7 m con baranda, cielorraso de madera y hasta la barra en x, del muro −z al frente de la columna", () => {
    const obj = build("entrepiso");
    const e = S.entrepiso;
    expect(e.x1 - e.x0).toBeCloseTo(S.bar.x1 - S.innerX, 1); // sale del hastial hasta la barra (≈ 1,65 m)
    expect(near(e.x0, -hx + T)).toBe(true);
    expect(near(e.z0, -(hz - T))).toBe(true);
    const wood = boxOf(meshesWith(obj, "wood"));
    expect(wood.max.y).toBeGreaterThan(2.5);
    expect(wood.max.y).toBeLessThan(2.75);
    const metal = boxOf(meshesWith(obj, "metal"));
    inside(metal);
    expect(metal.max.y).toBeGreaterThan(3.5); // baranda
    expect(metal.max.y).toBeLessThan(3.9);
    expect(near(metal.min.z, e.z0, 0.06)).toBe(true);
    // la columna acanalada es su propio elemento (column.ts)
    expect(meshesWith(obj, "fluted")).toHaveLength(0);
    const fl = boxOf(meshesWith(build("column"), "fluted"));
    expect(fl.max.y).toBeLessThanOrEqual(2.75);
    expect(fl.max.y).toBeGreaterThan(2.3);
  });

  it("barra: frente acanalado negro, tapa a ~1.1 m, 5 péndulos cónicos negros con foco emisivo", () => {
    const obj = build("bar");
    const front = boxOf(meshesWith(obj, "fluted"));
    inside(front);
    expect(front.max.y).toBeGreaterThan(0.9);
    expect(front.max.y).toBeLessThan(1.2);
    const top = boxOf(meshesWith(obj, "metal").filter((m) => new THREE.Box3().setFromObject(m).max.y < 1.3));
    expect(top.max.y).toBeCloseTo(1.1, 1);
    const bulbs = meshesWith(obj, "bulb");
    expect(bulbs).toHaveLength(5);
    for (const b of bulbs) {
      const bb = new THREE.Box3().setFromObject(b);
      expect(bb.min.y).toBeGreaterThan(1.8); // pasa por encima de la cabeza de quien camina (1.65)
      expect(bb.max.y).toBeLessThan(2.6); // cuelga bajo el cielorraso del entrepiso
      expect(bb.min.x).toBeGreaterThan(S.bar.x0);
      expect(bb.max.x).toBeLessThan(S.bar.x1);
    }
    expect(S.pendants.zs).toHaveLength(5);
  });

  it("nada de esto es mobiliario (Vaciar no lo esconde) ni está fuera del salón", () => {
    for (const id of ["south-wall", "entrepiso", "bar"]) {
      const obj = build(id);
      obj.traverse((o) => expect(o.userData.furniture, `${id}`).toBeFalsy());
      const b = boxOf([obj]);
      // los marcos de las aberturas atraviesan el hastial: solo se exige que no asomen al lado +x ni salgan en z/y
      expect(b.max.x).toBeLessThanOrEqual(hx - T);
      expect(b.min.y).toBeGreaterThanOrEqual(-1e-6);
      expect(b.max.z).toBeLessThanOrEqual(hz - T + 0.05);
      expect(b.min.z).toBeGreaterThanOrEqual(-(hz - T) - 0.05);
      if (id !== "south-wall") inside(b);
    }
  });

  it("presupuesto: los tres elementos suman pocos triángulos", () => {
    let tris = 0;
    for (const id of ["south-wall", "entrepiso", "bar"]) {
      build(id).traverse((o) => {
        const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        if (g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      });
    }
    expect(tris).toBeLessThan(5000);
  });

  it("registro: los elementos nuevos están en ELEMENTS y no son del techo", () => {
    for (const id of ["south-wall", "entrepiso", "bar"]) {
      const el = ELEMENTS.find((e) => e.id === id);
      expect(el, id).toBeDefined();
      expect(el!.group).toBeUndefined();
    }
  });
});

describe("S3 (south doors): the gable has exactly 2 doors, 1 pass window and the 3x3 window", () => {
  // Free spans (rays that cross the gable) along z at height y, from the gables element alone.
  const freeSpans = (y: number) => {
    const g = build("gables");
    const spans: [number, number][] = [];
    let open: number | null = null;
    const zMax = hz - T;
    for (let z = -zMax + 0.01; z <= zMax - 0.01; z += 0.02) {
      const free = !blockedWest(g, y, z);
      if (free && open === null) open = z;
      if (!free && open !== null) {
        spans.push([open, z]);
        open = null;
      }
    }
    if (open !== null) spans.push([open, zMax]);
    return spans;
  };
  const overlaps = (a: { z0: number; z1: number }, b: { z0: number; z1: number }) => a.z0 < b.z1 && b.z0 < a.z1;

  it("the glazed door is gone: no layout entry, and the gable is solid where it was", () => {
    expect("glazedDoor" in S).toBe(false);
    for (const z of [4.4, 4.7, 5.0]) expect(blockedWest(build("gables"), 1.0, z), `z ${z}`).toBe(true);
    // nothing of the old door frame is left in the south-wall element beyond the fluted section
    const sw = build("south-wall");
    const zMaxOfFrames = Math.max(...meshesWith(sw, "metal").map((m) => new THREE.Box3().setFromObject(m).max.z));
    expect(zMaxOfFrames).toBeLessThan(S.flutedWall.z1 + 0.5);
  });

  it("exactly 2 floor-level openings (the doors) and, at head height, 4 openings (2 doors + pass window + 3x3 window)", () => {
    expect(freeSpans(0.5)).toHaveLength(2);
    expect(freeSpans(1.7)).toHaveLength(4);
    expect(S.passWindows).toHaveLength(1);
    expect(S.paneWindow.sill).toBeGreaterThan(0.5);
  });

  it("the restroom corridor opening is directly behind the black fluted column", () => {
    const c = S.corridor;
    const col = S.column;
    expect(col.x0).toBeGreaterThan(S.innerX); // the column stands in the hall, the opening is in the gable
    expect(overlaps(c, col)).toBe(true);
    const mid = (c.z0 + c.z1) / 2;
    expect(mid).toBeGreaterThan(col.z0);
    expect(mid).toBeLessThan(col.z1);
    // looking straight at the opening from the open hall, the first thing hit is the column
    const obj = build("column");
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1.2, mid), new THREE.Vector3(-1, 0, 0));
    const hit = ray.intersectObject(obj, true).find((h) => meshesWithMaterial(h.object, "fluted"));
    expect(hit).toBeDefined();
    expect(hit!.point.x).toBeCloseTo(col.x1, 3);
    // the entrepiso front stays aligned with the column front
    expect(S.entrepiso.z1).toBeCloseTo(col.z1, 6);
  });

  it("the kitchen door opens onto the open hall: the bar ends on its -z side and never overlaps it", () => {
    const k = S.kitchenDoor;
    expect(overlaps(k, S.bar)).toBe(false);
    expect(S.bar.z1).toBeLessThanOrEqual(k.z0 + 1e-6);
    expect(S.bar.z1).toBeGreaterThan(k.z0 - 0.2); // flush with the door jamb, not floating far from it
    expect(near(S.bar.z0, S.entrepiso.z0)).toBe(true); // the bar still starts at the -z wall
    // the pass-through window and the pendants stay over the bar
    for (const w of S.passWindows) {
      expect(w.z0).toBeGreaterThanOrEqual(S.bar.z0);
      expect(w.z1).toBeLessThanOrEqual(S.bar.z1);
    }
    expect(S.pendants.zs).toHaveLength(5);
    for (const z of S.pendants.zs) {
      expect(z - S.pendants.shadeRadius).toBeGreaterThanOrEqual(S.bar.z0);
      expect(z + S.pendants.shadeRadius).toBeLessThanOrEqual(S.bar.z1);
    }
    // the door has no post of the entrepiso in its way: the nearest one is on the bar side
    for (const p of S.entrepiso.posts) expect(overlaps({ z0: p.z - 0.3, z1: p.z + 0.3 }, k) && p.z > k.z0).toBe(false);
  });
});

function meshesWithMaterial(o: THREE.Object3D, key: Parameters<typeof ctx.materials>[0]) {
  return (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === ctx.materials(key);
}

describe("S4: el zócalo de piedra no asoma por las caras interiores", () => {
  const ov = BARBATOS_LAYOUT.plinth.front[BARBATOS_LAYOUT.plinth.front.length - 1].x1 - hx;
  const EPS = 1e-6;
  it("frente, fondo y hastial +x: nada del zócalo queda del lado interior, y conserva el vuelo exterior", () => {
    const stone = meshesWith(build("plinth"), "stone");
    expect(stone.length).toBeGreaterThan(0);
    expect(ov).toBeGreaterThan(0);
    let frontOuter = -Infinity, backOuter = Infinity, eastOuter = -Infinity;
    for (const m of stone) {
      const b = new THREE.Box3().setFromObject(m);
      const front = b.min.z > 0 && b.max.z > hz - 1; // tramos del frente
      const back = b.max.z < 0 && b.min.z < -hz + 1;
      const east = b.min.x > hx - 1 && b.max.z - b.min.z > 2 * hz; // hastial +x
      if (front) { expect(b.min.z).toBeGreaterThanOrEqual(hz - T - EPS); frontOuter = Math.max(frontOuter, b.max.z); }
      if (back) { expect(b.max.z).toBeLessThanOrEqual(-hz + T + EPS); backOuter = Math.min(backOuter, b.min.z); }
      if (east) { expect(b.min.x).toBeGreaterThanOrEqual(hx - T - EPS); eastOuter = Math.max(eastOuter, b.max.x); }
    }
    expect(frontOuter).toBeCloseTo(hz + ov, 6);
    expect(backOuter).toBeCloseTo(-hz - ov, 6);
    expect(eastOuter).toBeCloseTo(hx + ov, 6);
  });
});

void WH;

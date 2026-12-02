import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BUMP_SCALE, createMaterials, type MaterialKey } from "@/tour/engine/materials";
import { mergeByMaterial } from "@/tour/engine/merge";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { TEXTURE_KEYS, type Textures } from "@/tour/engine/textures";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { CORRUGATION } from "./roof-sheet";
import { ELEMENTS } from "./index";

const L = BARBATOS_LAYOUT;
const TIERS: QualityTier[] = ["low", "medium", "high"];
const ctxs = new Map<QualityTier, ReturnType<typeof makeCtx>>();
const makeCtx = (tier: QualityTier) => ({ ...createTestEngineContext(tier), layout: L });
// un contexto por nivel: los materiales se comparan por identidad
const ctxFor = (tier: QualityTier) => {
  if (!ctxs.has(tier)) ctxs.set(tier, makeCtx(tier));
  return ctxs.get(tier)!;
};

const build = (id: string, tier: QualityTier) => {
  const obj = ELEMENTS.find((e) => e.id === id)!.build(ctxFor(tier));
  obj.updateMatrixWorld(true);
  return obj;
};
const meshes = (obj: THREE.Object3D, key: MaterialKey, tier: QualityTier) => {
  const out: THREE.Mesh[] = [];
  const mat = ctxFor(tier).materials(key);
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === mat) out.push(o as THREE.Mesh);
  });
  return out;
};
const triangles = (obj: THREE.Object3D) => {
  let t = 0;
  obj.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!(m as unknown as THREE.Mesh).isMesh) return;
    const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    t += n * (m.isInstancedMesh ? m.count : 1);
  });
  return t;
};
const size = (m: THREE.Object3D) => new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());

// Triángulos de la escena sin vegetación (la geometría de los árboles es de otra tarea) en low, antes del detalle: 18 215
// y, con la columna corrida 1,5 m (entrepiso y barra más largos: 3 correas, postes de baranda), 18 263, y 18 275 con el 4.º panel LED de la cocina más larga. El nivel bajo no
// puede pesar más que eso.
const LOW_TRIANGLES_BEFORE = 18_275;
// Las lavandas del frente son vegetación 3D procedural (T4): se cuentan aparte (elements.test.ts), no en el edificio.
const withoutLavender = (obj: THREE.Object3D) => {
  const out = obj.clone();
  out.getObjectByName("lavender")?.removeFromParent();
  return out;
};
const sceneTriangles = (tier: QualityTier) =>
  ELEMENTS.filter((e) => e.id !== "vegetation").reduce((sum, e) => sum + triangles(withoutLavender(build(e.id, tier))), 0);

describe("S2: la columna acanalada queda cerca de la ventana de 3 × 3 (fotos 06 y 07)", () => {
  const S = L.south;
  it("entre la columna y la ventana hay entre 0,3 y 0,65 m", () => {
    const gap = S.paneWindow.z0 - S.column.z1;
    expect(gap).toBeGreaterThanOrEqual(0.3);
    expect(gap).toBeLessThanOrEqual(0.65);
  });

  it("el hueco del pasillo sigue detrás de la columna (ella lo tapa de frente) y ningún elemento pisa la puerta de la cocina", () => {
    expect(S.column.z0).toBeGreaterThanOrEqual(S.corridor.z0);
    expect(S.column.z1).toBeLessThanOrEqual(S.corridor.z1);
    const midZ = (S.corridor.z0 + S.corridor.z1) / 2;
    expect((S.column.z0 + S.column.z1) / 2).toBeCloseTo(midZ, 6);
    // rayo desde el salón hacia −x a la altura de los ojos: pega primero en la columna
    const column = build("column", "low");
    const gables = build("gables", "low");
    const ray = new THREE.Raycaster(new THREE.Vector3(-3, 1.2, midZ), new THREE.Vector3(-1, 0, 0));
    const hit = ray.intersectObjects([column, gables], true)[0];
    expect(hit.object.parent === column || column.getObjectById(hit.object.id) !== undefined).toBe(true);
    expect(hit.point.x).toBeGreaterThan(S.column.x0 - 1e-6);
    // la puerta de la cocina queda al lado del pasillo (0,35 m de muro) y la barra arranca en su jamba −z
    expect(S.corridor.z0 - S.kitchenDoor.z1).toBeCloseTo(0.35, 6);
    expect(S.bar.z1).toBeCloseTo(S.kitchenDoor.z0, 6);
    expect(S.bar.z0).toBeCloseTo(S.entrepiso.z0, 6);
    // la columna es exenta: el entrepiso termina en la barra y no llega hasta ella
    expect(S.entrepiso.z1).toBeCloseTo(S.bar.z1, 6);
    expect(S.column.z0).toBeGreaterThan(S.entrepiso.z1);
  });
});

describe("S2: la escena de low no pesa más que antes y medium/high suman detalle", () => {
  it("low <= los triángulos de antes; medium > low; high > medium", () => {
    const [low, medium, high] = TIERS.map(sceneTriangles);
    expect(low).toBeLessThanOrEqual(LOW_TRIANGLES_BEFORE);
    expect(medium).toBeGreaterThan(low + 2_000);
    expect(high).toBeGreaterThan(medium + 2_000);
  });

  it("el merge por material sigue juntando: el nivel high no multiplica los draw calls", () => {
    const calls = (tier: QualityTier) => {
      const root = new THREE.Group();
      for (const e of ELEMENTS) if (e.id !== "vegetation") root.add(e.build(ctxFor(tier)));
      mergeByMaterial(root);
      let n = 0;
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) n++;
      });
      return n;
    };
    const low = calls("low");
    expect(calls("medium")).toBeLessThanOrEqual(low + 12);
    expect(calls("high")).toBeLessThanOrEqual(low + 14);
  });
});

describe("S2: marcos de ventanas y puertas (primitives.frame)", () => {
  const frame = (tier: QualityTier, opts: Parameters<ReturnType<typeof ctxFor>["primitives"]["frame"]>[7] = {}) =>
    ctxFor(tier).primitives.frame("z", 0, 0, 1, 1.6, 1.6, 0.3, { tier, ...opts });
  it("low conserva el marco liso: mismo grosor que el muro más 6 cm", () => {
    expect(frame("low").children).toHaveLength(9);
    expect(size(frame("low")).z).toBeCloseTo(0.36, 6);
  });
  it("medium y high suman guarnición que sobresale de ambas caras del muro", () => {
    for (const tier of ["medium", "high"] as const) {
      const f = frame(tier);
      expect(f.children.length).toBeGreaterThan(9 + 7);
      expect(size(f).z).toBeGreaterThan(0.36 + 0.02);
      expect(size(f).x).toBeGreaterThan(1.6 + 0.09); // la guarnición sale del hueco
    }
    expect(frame("high").children.length).toBeGreaterThan(frame("medium").children.length);
  });
  it("el alféizar saliente cuelga de la cara exterior y solo en el lado pedido", () => {
    const out = new THREE.Box3().setFromObject(frame("medium", { sill: { side: 1 } }));
    const back = new THREE.Box3().setFromObject(frame("medium", { sill: { side: -1 } }));
    expect(out.max.z).toBeGreaterThan(0.15 + 0.08);
    expect(back.min.z).toBeLessThan(-0.15 - 0.08);
    expect(out.min.z).toBeGreaterThan(-0.2);
    expect(size(frame("low", { sill: { side: 1 } })).z).toBeCloseTo(0.36, 6); // low ignora el alféizar
  });
  it("los travesaños de medium y high son más hondos que los de low", () => {
    const depthOfMullions = (tier: QualityTier) => {
      const f = ctxFor(tier).primitives.frame("z", 0, 0, 1, 1.6, 1.6, 0.3, { tier, cols: 3, rows: 1 });
      const m = f.children.filter((c) => {
        const s = size(c);
        return Math.abs(s.y - 1.6) < 1e-6 && s.x < 0.06 && s.x > 0.03;
      });
      return { n: m.length, depth: Math.max(...m.map((c) => size(c).z)) };
    };
    expect(depthOfMullions("low").depth).toBeCloseTo(0.06, 6);
    expect(depthOfMullions("medium").depth).toBeCloseTo(0.09, 6);
  });
  it("la puerta suma manijas (medium y high) y zócalo (high)", () => {
    const door = (tier: QualityTier, handles: boolean) => frame(tier, { door: true, rows: 4, handles });
    const base = door("low", true).children.length;
    expect(base).toBe(8); // sin cambios en low (parante, 3 travesaños, jambas, dintel y vidrio)
    expect(door("medium", true).children.length).toBeGreaterThan(door("medium", false).children.length + 3);
    expect(door("high", true).children.length).toBeGreaterThan(door("medium", true).children.length);
  });
  it("los marcos de la escena reciben el nivel: el frente en high tiene más piezas que en low", () => {
    const count = (tier: QualityTier) => {
      let n = 0;
      build("front-wall", tier).traverse(() => n++);
      return n;
    };
    expect(count("high")).toBeGreaterThan(count("medium"));
    expect(count("medium")).toBeGreaterThan(count("low") + 40);
  });
});

describe("S2: techo", () => {
  it("low: chapa lisa (una caja por faldón); medium y high: chapa acanalada con ondas de 25 cm", () => {
    expect(triangles(build("roof", "low"))).toBe(48);
    const sheets = (tier: QualityTier) => meshes(build("roof", tier), "roof", tier).filter((m) => m.geometry.type === "BufferGeometry" || m.geometry.type === "PlaneGeometry");
    expect(sheets("low")).toHaveLength(0);
    const med = sheets("medium");
    const high = sheets("high");
    expect(med).toHaveLength(2);
    expect(high).toHaveLength(2);
    const width = 2 * L.hall.hx + 2 * L.roof.gableOverhang;
    expect(triangles(med[0])).toBe(2 * Math.round((width / CORRUGATION.pitch) * CORRUGATION.segmentsPerPitch.medium));
    expect(triangles(high[0])).toBe(2 * Math.round((width / CORRUGATION.pitch) * CORRUGATION.segmentsPerPitch.high));
    // la onda es real: las normales no son todas iguales y las alturas oscilan ±amplitud
    const pos = high[0].geometry.attributes.position;
    const ys = Array.from({ length: pos.count }, (_, i) => pos.getY(i));
    expect(Math.max(...ys)).toBeCloseTo(CORRUGATION.amplitude, 3);
    expect(Math.min(...ys)).toBeCloseTo(-CORRUGATION.amplitude, 3);
    const nrm = high[0].geometry.attributes.normal;
    const nx = Array.from({ length: nrm.count }, (_, i) => nrm.getX(i));
    expect(Math.max(...nx) - Math.min(...nx)).toBeGreaterThan(0.2);
  });
  it("medium y high suman tabica de alero, cumbrera y rastreles claros en los hastiales; low no", () => {
    expect(meshes(build("roof", "low"), "trim", "low")).toHaveLength(0);
    for (const tier of ["medium", "high"] as const) {
      const o = build("roof", tier);
      expect(meshes(o, "trim", tier)).toHaveLength(4); // 2 faldones × 2 hastiales
      const fascia = meshes(o, "metal", tier).filter((m) => Math.abs(size(m).x - (2 * L.hall.hx + 2 * L.roof.gableOverhang)) < 0.05 && Math.abs(size(m).y - 0.14) < 0.03);
      expect(fascia).toHaveLength(2); // tabica de cada alero, ahora de 4 cm de espesor
      const ridge = meshes(o, "roof", tier).filter((m) => m.geometry.type === "BoxGeometry" && Math.abs(size(m).x - (2 * L.hall.hx + 2 * L.roof.gableOverhang)) < 0.05 && size(m).z < 0.5);
      expect(ridge.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("el techo de la galería también es acanalado en medium y high", () => {
    expect(triangles(build("gallery-roof", "low"))).toBe(12);
    expect(triangles(build("gallery-roof", "medium"))).toBeGreaterThan(300);
    expect(triangles(build("gallery-roof", "high"))).toBeGreaterThan(triangles(build("gallery-roof", "medium")));
  });
});

describe("S2: cerchas, zócalo, apliques, barra y pendants", () => {
  it("las cerchas suman cartelas y placas de apoyo en medium y high, con bulones desde medium (cuatro por cartela en high)", () => {
    const parts = (tier: QualityTier) => meshes(build("trusses", tier), "metal", tier);
    const bolts = (tier: QualityTier) => parts(tier).filter((m) => m.name === "truss-bolt").length;
    const trusses = L.trussesX.length;
    expect(bolts("low")).toBe(0);
    expect(bolts("medium")).toBe(trusses * (4 * 2 * 2 + 2 * 2)); // 2 bulones por cartela (4 cartelas × 2 lados) + 2 por placa de apoyo (2 muros)
    expect(bolts("high")).toBe(trusses * (4 * 2 * 4 + 2 * 2));
    const plates = (tier: QualityTier) => parts(tier).filter((m) => m.name !== "truss-bolt").length;
    expect(plates("medium")).toBe(plates("low") + trusses * (4 * 2 + 2)); // 8 cartelas + 2 placas de apoyo por cercha
    expect(plates("high")).toBe(plates("medium"));
  });
  it("el zócalo de piedra suma una hilada de coronamiento que vuela 2 cm (medium y high)", () => {
    const low = meshes(build("plinth", "low"), "stone", "low");
    const med = meshes(build("plinth", "medium"), "stone", "medium").filter((m) => !m.name); // sin las hiladas y chaflanes de geometría
    expect(med.length).toBe(2 * low.length);
    const top = (arr: THREE.Mesh[]) => Math.max(...arr.map((m) => new THREE.Box3().setFromObject(m).max.y));
    expect(top(med)).toBeCloseTo(top(low) + 0.04, 6);
  });
  it("los apliques de medium y high llevan placa de montaje y un segundo emisor arriba", () => {
    const e = (tier: QualityTier) => meshes(build("front-wall", tier), "sconce", tier).length;
    expect(e("medium")).toBe(2 * e("low"));
    expect(e("high")).toBe(2 * e("low"));
  });
  it("high pone los listones de la barra como geometría; medium y low solo textura", () => {
    const strips = (tier: QualityTier) =>
      meshes(build("bar", tier), "metal", tier).filter((m) => {
        const s = size(m);
        return Math.abs(s.z - 0.05) < 1e-6 && Math.abs(s.x - 0.015) < 1e-6;
      });
    expect(strips("low")).toHaveLength(0);
    expect(strips("medium")).toHaveLength(0);
    const length = L.south.bar.z1 - L.south.bar.z0;
    expect(strips("high").length).toBeGreaterThanOrEqual(Math.floor(length / 0.07) - 2);
  });
  it("los listones de la columna y del paño acanalado también son geometría en high", () => {
    const flutes = (id: string, tier: QualityTier) => meshes(build(id, tier), "metal", tier).filter((m) => Math.abs(size(m).x - 0.05) < 1e-6 || Math.abs(size(m).z - 0.05) < 1e-6).length;
    expect(flutes("column", "high")).toBeGreaterThan(flutes("column", "medium") + 16);
    expect(flutes("south-wall", "high")).toBeGreaterThan(flutes("south-wall", "medium") + 8);
  });
  it("los péndulos de medium y high llevan casquillo dorado y roseta; high, pantalla más redonda", () => {
    const n = L.south.pendants.zs.length;
    expect(meshes(build("bar", "low"), "brass", "low")).toHaveLength(0);
    expect(meshes(build("bar", "medium"), "brass", "medium")).toHaveLength(2 * n); // casquillo y tuerca
    // la pantalla de medium y high es de revolución con espesor; la de low sigue siendo un cono
    const shadeSegments = (tier: QualityTier) => {
      let segs = 0;
      build("bar", tier).traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if ((o as THREE.Mesh).isMesh && g.type === "LatheGeometry") segs = (g as THREE.LatheGeometry).parameters.segments;
      });
      return segs;
    };
    expect(shadeSegments("low")).toBe(0);
    expect(shadeSegments("high")).toBeGreaterThan(shadeSegments("medium"));
  });
  it("el hastial sur suma rejilla del split, conducto y cajas de paso (medium y high); low no", () => {
    const m = (tier: QualityTier) => meshes(build("south-wall", tier), "metal", tier).length;
    expect(m("medium")).toBeGreaterThanOrEqual(m("low") + 5);
  });
  it("los postes de la galería y del entrepiso llevan placas de apoyo en medium y high", () => {
    const plates = (id: string, tier: QualityTier) => meshes(build(id, tier), "metal", tier).filter((m) => {
      const s = size(m);
      return Math.abs(s.x - 0.2) < 1e-6 && Math.abs(s.y - 0.012) < 1e-6 && s.z <= 0.2 + 1e-6 && s.z >= 0.1 - 1e-6; // el poste de la cabecera del entrepiso queda al ras: su placa es más corta en z
    }).length;
    expect(plates("gallery", "low")).toBe(0);
    expect(plates("gallery", "medium")).toBe(2 * L.gallery.postsX.length); // apoyo y remate de cada poste
    expect(plates("entrepiso", "low")).toBe(0);
    expect(plates("entrepiso", "medium")).toBe(L.south.entrepiso.posts.length);
  });
});

describe("S2: materiales y texturas por nivel", () => {
  const textures = Object.fromEntries(TEXTURE_KEYS.map((k) => [k, new THREE.Texture()])) as Textures;
  it("low no lleva relieve; medium, piedra y bloque; high suma zócalo de bloque y listones", () => {
    const M = (tier: QualityTier) => createMaterials(textures, null, { roof: "#3b4f66" }, tier);
    expect(Object.keys(BUMP_SCALE.low)).toHaveLength(0);
    expect(M("low")("stone").bumpMap).toBeNull();
    expect(M("medium")("stone").bumpMap).toBe(textures.stone);
    expect(M("medium")("block").bumpMap).toBe(textures.block);
    expect(M("medium")("fluted").bumpMap).toBeNull();
    expect(M("high")("fluted").bumpMap).toBe(textures.fluted);
    expect(M("high")("wallLow").bumpMap).toBe(textures.wallLow);
    expect(M("high")("stone").bumpScale).toBeGreaterThan(M("medium")("stone").bumpScale);
    // el relieve nunca se usa en materiales sin mapa
    for (const tier of TIERS) for (const k of Object.keys(BUMP_SCALE[tier]) as MaterialKey[]) expect(M(tier)(k).map).not.toBeNull();
  });
});

describe("S2 (follow-up): el pasaplatos junto a la puerta de la cocina (foto 07)", () => {
  const S = L.south;
  const K = L.kitchen;
  const w = S.passWindows[0];
  it("hay una sola ventana y su jamba +z queda a 0,3–0,5 m de la jamba −z de la puerta, del lado de la barra", () => {
    expect(S.passWindows).toHaveLength(1);
    const gap = S.kitchenDoor.z0 - w.z1;
    expect(gap).toBeGreaterThanOrEqual(0.3);
    expect(gap).toBeLessThanOrEqual(0.5);
    expect(w.z0).toBeGreaterThanOrEqual(S.bar.z0);
    expect(w.z1).toBeLessThanOrEqual(S.bar.z1);
  });
  it("los péndulos siguen sobre la barra", () => {
    expect(S.pendants.zs).toHaveLength(5);
    for (const z of S.pendants.zs) expect(z > S.bar.z0 && z < S.bar.z1).toBe(true);
  });
  it("la mesada pasaplatos queda bajo la ventana, sin tapar la puerta, y una pileta está bajo ella", () => {
    const c = K.fixtures.passCounter;
    expect(c.z0).toBeLessThan(w.z0);
    expect(c.z1).toBeGreaterThanOrEqual(w.z1);
    expect(c.z1).toBeLessThanOrEqual(S.kitchenDoor.z0 - 0.3); // deja pasar a quien entra por la puerta
    const sinks = meshes(build("kitchen", "low"), "hearth", "low").filter((m) => Math.abs(size(m).x - 0.45) < 1e-6 && Math.abs(size(m).z - 0.55) < 1e-6);
    expect(sinks).toHaveLength(2);
    expect(sinks.some((m) => m.position.z > w.z0 && m.position.z < w.z1)).toBe(true);
    for (const m of sinks) expect(m.position.z).toBeGreaterThan(c.z0 + 0.3);
  });
});

describe("S2 (follow-up): la cocina más larga tiene 4 paneles LED repartidos y luz en todo el largo", () => {
  const K = L.kitchen;
  it("4 paneles LED con paso parejo dentro del cuarto", () => {
    expect(K.leds).toHaveLength(4);
    const zs = K.leds.map((l) => l.z);
    const steps = zs.slice(1).map((z, i) => z - zs[i]);
    for (const s of steps) expect(s).toBeCloseTo(steps[0], 6);
    for (const l of K.leds) {
      expect(l.z - l.d / 2).toBeGreaterThan(K.room.z0);
      expect(l.z + l.d / 2).toBeLessThan(K.room.z1);
    }
    expect(meshes(build("kitchen-ceiling", "low"), "led", "low")).toHaveLength(5); // 4 de la cocina + el del pasillo
  });
  it("ninguna zona de la cocina queda a más de 3,5 m (en z) de una luz de la cocina, sin sumar luces puntuales", () => {
    const own = K.lights.filter((p) => p.x < K.room.x1 && p.z < K.room.z1);
    expect(own).toHaveLength(2);
    for (let z = K.room.z0; z <= K.room.z1; z += 0.25) expect(Math.min(...own.map((p) => Math.abs(p.z - z)))).toBeLessThanOrEqual(3.5);
  });
});

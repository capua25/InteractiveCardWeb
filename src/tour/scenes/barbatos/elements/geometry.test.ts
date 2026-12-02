import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { MaterialKey } from "@/tour/engine/materials";
import { createTestEngineContext } from "@/tour/engine/test-context";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";

// T1 de odd/tasks/tour-model-geometry-and-volumetric-trees.md (S1: el detalle tiene que ser modelo, no textura; S3: el
// entrepiso llega solo hasta el final de la barra). Cada prueba mira la geometría, no el conteo de piezas de un archivo.

const L = BARBATOS_LAYOUT;
const S = L.south;
const RICH: QualityTier[] = ["medium", "high"];
const ctxs = new Map<QualityTier, ReturnType<typeof makeCtx>>();
const makeCtx = (tier: QualityTier) => ({ ...createTestEngineContext(tier), layout: L });
const ctxFor = (tier: QualityTier) => {
  if (!ctxs.has(tier)) ctxs.set(tier, makeCtx(tier));
  return ctxs.get(tier)!;
};
const build = (id: string, tier: QualityTier) => {
  const obj = ELEMENTS.find((e) => e.id === id)!.build(ctxFor(tier));
  obj.updateMatrixWorld(true);
  return obj;
};
const named = (obj: THREE.Object3D, name: string) => {
  const out: THREE.Object3D[] = [];
  obj.traverse((o) => {
    if (o.name === name) out.push(o);
  });
  return out;
};
const withMaterial = (obj: THREE.Object3D, key: MaterialKey, tier: QualityTier) => {
  const out: THREE.Mesh[] = [];
  const mat = ctxFor(tier).materials(key);
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === mat) out.push(o as THREE.Mesh);
  });
  return out;
};
const bbox = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
const triangles = (obj: THREE.Object3D) => {
  let t = 0;
  obj.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!(m as unknown as THREE.Mesh).isMesh) return;
    t += ((m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1);
  });
  return t;
};
const instanced = (tier: QualityTier, name: string) => {
  const found = named(build("tables", tier), name)[0] as THREE.InstancedMesh | undefined;
  if (!found) throw new Error(`falta la pieza instanciada "${name}" en ${tier}`);
  return found;
};
// golpes de un rayo contra la geometría de UNA instancia (marco local: origen en el piso)
const hits = (geo: THREE.BufferGeometry, origin: [number, number, number], dir: [number, number, number]) => {
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize()).intersectObject(mesh).length;
};

describe("S1: sillas y mesas con patas, respaldo, tapa fina y travesaños (fotos 03 y 04)", () => {
  it.each(RICH)("%s: la silla tiene cuatro patas separadas, asiento levantado, vacío bajo el asiento y respaldo alto", (tier) => {
    const geo = instanced(tier, "chairs").geometry;
    geo.computeBoundingBox();
    expect(geo.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-6); // apoya en el piso
    expect(geo.boundingBox!.max.y).toBeGreaterThanOrEqual(0.82); // respaldo
    // a 20 cm del piso las patas de adelante (z ≈ +0,2) y las de atrás (z ≈ −0,2) cruzan el rayo: dos patas cada una
    expect(hits(geo, [-1, 0.2, 0.199], [1, 0, 0])).toBeGreaterThanOrEqual(4);
    expect(hits(geo, [-1, 0.2, -0.204], [1, 0, 0])).toBeGreaterThanOrEqual(4);
    // entre las patas, a ras del piso, no hay nada (no es un cubo)
    expect(hits(geo, [-1, 0.1, 0], [1, 0, 0])).toBe(0);
    expect(hits(geo, [0, 0.1, -1], [0, 0, 1])).toBe(0);
    // el respaldo cierra el eje z por detrás a la altura de la espalda
    expect(hits(geo, [0, 0.75, -1], [0, 0, 1])).toBeGreaterThan(0);
  });
  it("low sigue siendo un asiento y un respaldo cúbicos (dos cajas por silla)", () => {
    expect(triangles(instanced("low", "chairs")) / instanced("low", "chairs").count).toBe(12);
    expect(triangles(instanced("low", "chair-backs")) / instanced("low", "chair-backs").count).toBe(12);
  });
  it("high suma aro de refuerzo y reborde del asiento a la silla de medium", () => {
    const tri = (tier: QualityTier) => instanced(tier, "chairs").geometry.attributes.position.count / 3;
    expect(tri("high")).toBeGreaterThan(tri("medium") + 40);
    expect(tri("medium")).toBeLessThanOrEqual(130); // la silla es modesta: 48 de ellas por escena
  });
  it.each(RICH)("%s: mesa redonda de tapa fina con cuatro patas y cruz bajo la tapa", (tier) => {
    const top = instanced(tier, "round-tops").geometry;
    top.computeBoundingBox();
    expect(top.boundingBox!.max.y).toBeCloseTo(0.75, 3);
    expect(top.boundingBox!.max.y - top.boundingBox!.min.y).toBeLessThanOrEqual(0.04); // canto de tapa real, no un bloque
    const base = instanced(tier, "round-bases").geometry;
    expect(hits(base, [-1, 0.4, 0.4], [1, 0, 0])).toBeGreaterThanOrEqual(4); // patas en (±0,4; ±0,4)
    expect(hits(base, [-1, 0.4, 0], [1, 0, 0])).toBe(0); // y el centro está libre
    expect(hits(base, [-1, 0.675, 0], [1, 0, 0])).toBeGreaterThan(0); // pero la cruz bajo la tapa cruza
  });
  it.each(RICH)("%s: mesa rectangular con tapa fina, cuatro patas y faldones", (tier) => {
    const top = instanced(tier, "rect-tops").geometry;
    top.computeBoundingBox();
    expect(top.boundingBox!.max.y).toBeCloseTo(0.75, 3);
    expect(top.boundingBox!.max.y - top.boundingBox!.min.y).toBeLessThanOrEqual(0.05);
    const base = instanced(tier, "rect-bases").geometry;
    expect(hits(base, [-2, 0.4, 0.35], [1, 0, 0])).toBeGreaterThanOrEqual(4); // dos patas del lado +z
    expect(hits(base, [-2, 0.4, 0], [1, 0, 0])).toBe(0); // entre los dos lados no hay nada a media altura
    expect(hits(base, [-2, 0.67, 0], [1, 0, 0])).toBeGreaterThan(0); // los faldones de las cabeceras bajo la tapa
  });
  it("low conserva el pedestal y las patas macizas de antes", () => {
    expect(instanced("low", "round-bases").count).toBe(L.tables.filter((t) => t.kind === "round").length);
    expect(instanced("low", "rect-bases").count).toBe(4 * L.tables.filter((t) => t.kind === "rect").length);
  });
  it("las piezas siguen instanciadas: los draw calls de las mesas no suben", () => {
    for (const tier of RICH) {
      let meshes = 0;
      build("tables", tier).traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes++;
      });
      expect(meshes).toBeLessThanOrEqual(5);
    }
  });
});

describe("S1: puertas con bastidor, paneles, bisagras y manijas", () => {
  it.each(RICH)("%s: la puerta del frente tiene guarnición, largueros, travesaños, zócalo macizo, 6 bisagras y manijas", (tier) => {
    const door = named(build("front-wall", tier), "door-frame")[0];
    expect(door).toBeDefined();
    const count = (n: string) => named(door, n).length;
    expect(count("stile")).toBeGreaterThanOrEqual(2);
    expect(count("rail")).toBeGreaterThanOrEqual(1);
    expect(count("panel")).toBeGreaterThanOrEqual(1);
    expect(count("hinge")).toBeGreaterThanOrEqual(6);
    expect(count("handle")).toBeGreaterThanOrEqual(4); // una barra por hoja y por cara
    expect(count("handle-post")).toBeGreaterThanOrEqual(8);
    expect(count("threshold")).toBe(1);
    const size = bbox(door).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(L.frontDoor.width + 0.09); // guarnición alrededor del hueco
  });
  it("low: la puerta del frente no suma bastidor ni herrajes", () => {
    const door = named(build("front-wall", "low"), "door-frame")[0];
    for (const n of ["stile", "rail", "panel", "hinge", "handle", "threshold"]) expect(named(door, n)).toHaveLength(0);
  });
  it.each(RICH)("%s: las ventanas tienen hoja con perfil escalonado y manija de cierre", (tier) => {
    const front = build("front-wall", tier);
    const windows = L.frontWindows.length;
    expect(named(front, "sash")).toHaveLength(4 * windows);
    expect(named(front, "window-handle").length).toBeGreaterThanOrEqual(windows);
    expect(named(front, "mullion").length).toBeGreaterThanOrEqual(2 * windows);
    expect(named(build("front-wall", "low"), "sash")).toHaveLength(0);
  });
  it.each(RICH)("%s: la puerta de la cocina tiene bastidor de madera, ventanita enmarcada, manija de palanca y bisagras", (tier) => {
    const wall = build("south-wall", tier);
    expect(named(wall, "leaf-stile")).toHaveLength(2);
    expect(named(wall, "leaf-rail").length).toBeGreaterThanOrEqual(3);
    expect(named(wall, "leaf-window-frame")).toHaveLength(4);
    expect(named(wall, "door-handle")).toHaveLength(4); // roseta y palanca de cada cara
    expect(named(wall, "door-hinge")).toHaveLength(3);
    // el bastidor no sale del volumen que walk.ts le reserva a la hoja abierta (0,78 × 0,1)
    const leaf = new THREE.Box3();
    for (const n of ["leaf-field", "leaf-stile", "leaf-rail", "door-handle"]) for (const o of named(wall, n)) leaf.expandByObject(o);
    expect(leaf.max.z - leaf.min.z).toBeLessThanOrEqual(0.1);
  });
  it.each(RICH)("%s: la puerta del fondo del pasillo tiene guarnición, cuatro paneles, picaporte y bisagras", (tier) => {
    const k = build("kitchen", tier);
    expect(named(k, "door-casing")).toHaveLength(3);
    expect(named(k, "door-panel")).toHaveLength(4);
    expect(named(k, "door-handle")).toHaveLength(2);
    expect(named(k, "door-hinge")).toHaveLength(3);
  });
  it("low: las puertas de la cocina y del pasillo siguen lisas", () => {
    for (const [id, n] of [["south-wall", "leaf-stile"], ["kitchen", "door-panel"], ["kitchen", "door-hinge"]] as const) expect(named(build(id, "low"), n)).toHaveLength(0);
  });
});

describe("S3: el entrepiso sobresale del hastial solo hasta la barra (ancho = profundidad en x), y su largo en z no cambia", () => {
  // Correcto: "el balcón ese que hay adentro del salón llega hasta la barra nomás de ancho" = cuánto sale hacia el salón (x),
  // no cuánto mide a lo largo del hastial (z, que sigue yendo del muro −z al frente de la columna acanalada).
  it("en el layout: del muro −z al frente de la columna; el frente (x) a ≤ 0,1 m de la cara de la barra que mira al salón", () => {
    expect(S.entrepiso.z0).toBeCloseTo(-(L.hall.hz - L.hall.wallThickness), 6);
    expect(S.entrepiso.z1).toBeCloseTo(S.column.z1, 6);
    expect(S.entrepiso.z1 - S.entrepiso.z0).toBeCloseTo(6.65, 6);
    expect(Math.abs(S.entrepiso.x1 - S.bar.x1)).toBeLessThanOrEqual(0.1);
    expect(S.entrepiso.x1 - S.entrepiso.x0).toBeLessThan(2); // ya no se mete 3 m en el salón
    expect(S.entrepiso.x0).toBeCloseTo(S.innerX, 6);
    expect(S.entrepiso.x1).toBeGreaterThan(S.bar.x0); // sigue cubriendo la barra (los péndulos cuelgan de su cielorraso)
  });
  it.each(["low", "medium", "high"] as const)("%s: toda la geometría del entrepiso cae entre el muro −z y el frente de la columna en z, y no pasa de su frente en x", (tier) => {
    const b = bbox(build("entrepiso", tier));
    expect(b.min.z).toBeGreaterThanOrEqual(S.entrepiso.z0 - 1e-6);
    expect(b.max.z).toBeLessThanOrEqual(S.entrepiso.z1 + 1e-6);
    expect(b.min.z).toBeCloseTo(S.entrepiso.z0, 2);
    expect(b.max.z).toBeCloseTo(S.entrepiso.z1, 2);
    expect(b.min.x).toBeGreaterThanOrEqual(S.innerX - 1e-6);
    expect(b.max.x).toBeLessThanOrEqual(S.entrepiso.x1 + 0.05 + 1e-6); // las alas de la viga frontal salen 4 cm
    expect(b.max.x).toBeLessThanOrEqual(S.bar.x1 + 0.15);
    const wood = new THREE.Box3();
    for (const m of withMaterial(build("entrepiso", tier), "wood", tier)) wood.expandByObject(m);
    expect(wood.max.z).toBeCloseTo(S.entrepiso.z1, 6); // cielorraso
    expect(wood.max.x).toBeCloseTo(S.entrepiso.x1, 6);
    for (const p of S.entrepiso.posts) expect(p.x).toBeCloseTo(S.entrepiso.x1 - 0.05, 6); // los postes siguen el frente
  });
  it("la columna acanalada vuelve a sostener el frente del entrepiso: su cara del salón y su frente (z) coinciden con los de él, y sigue tapando el pasillo", () => {
    const col = bbox(build("column", "low"));
    expect(col.max.x).toBeCloseTo(S.entrepiso.x1, 6);
    expect(col.max.z).toBeCloseTo(S.entrepiso.z1, 6);
    expect(col.min.z).toBeCloseTo(S.column.z0, 6);
    expect((S.column.z0 + S.column.z1) / 2).toBeCloseTo((S.corridor.z0 + S.corridor.z1) / 2, 6);
    expect(S.column.x0).toBeGreaterThan(S.innerX); // se para en el salón, delante del hueco
  });
});

describe("S1: el resto del modelo (techo, cerchas, pérgola, lámparas, muros, edificio, barra y equipos)", () => {
  it.each(RICH)("%s: la cumbrera lleva un caballete redondo", (tier) => {
    expect(named(build("roof", tier), "ridge-roll")).toHaveLength(1);
  });
  it.each(RICH)("%s: cada cercha lleva bulones en las cartelas y placas de apoyo con bulones sobre los muros", (tier) => {
    expect(named(build("trusses", tier), "truss-bolt").length).toBeGreaterThanOrEqual(L.trussesX.length * 20);
  });
  it.each(RICH)("%s: la pérgola tiene vigas en I, placas de base y chapas con bulones en cada encuentro viga-columna", (tier) => {
    const p = build("pergola", tier);
    expect(named(p, "pergola-beam")).toHaveLength(2);
    expect(named(p, "pergola-joint")).toHaveLength(2 * L.pergola.columnsX.length);
    expect(named(p, "pergola-bolt").length).toBeGreaterThanOrEqual(4 * L.pergola.columnsX.length);
    expect(named(build("pergola", "low"), "pergola-beam")).toHaveLength(0);
  });
  it.each(RICH)("%s: los péndulos llevan portalámparas, tuerca y roseta; los apliques, marcos de chapa y prensacable", (tier) => {
    expect(named(build("bar", tier), "pendant-socket")).toHaveLength(S.pendants.zs.length);
    expect(named(build("front-wall", tier), "sconce-bezel").length).toBeGreaterThanOrEqual(2 * L.frontSconces.length);
    expect(named(build("front-wall", "low"), "sconce-bezel")).toHaveLength(0);
  });
  it.each(RICH)("%s: la guirnalda cuelga cada bombita de su portalámparas", (tier) => {
    const g = build("garland", tier);
    const bulbs = named(g, "bulbs")[0] as THREE.InstancedMesh;
    const sockets = named(g, "bulb-sockets")[0] as THREE.InstancedMesh;
    expect(sockets.count).toBe(bulbs.count);
    expect(named(build("garland", "low"), "bulb-sockets")).toHaveLength(0);
  });
  it.each(RICH)("%s: el muro perimetral tiene albardilla y pilastras de esquina, y los pilares de la entrada, zapata y remate", (tier) => {
    const park = build("park", tier);
    expect(named(park, "wall-coping").length).toBeGreaterThanOrEqual(2 + L.lot.frontSegments.length + 1);
    expect(named(park, "wall-pier")).toHaveLength(4);
    expect(named(park, "pillar-foot")).toHaveLength(2);
    expect(named(park, "pillar-roof")).toHaveLength(2);
    expect(named(build("park", "low"), "wall-coping")).toHaveLength(0);
  });
  it("el zócalo: medium con hiladas en relieve, high con piedras sueltas de geometría, low liso", () => {
    expect(named(build("plinth", "low"), "plinth-stone")).toHaveLength(0);
    expect(named(build("plinth", "low"), "plinth-course")).toHaveLength(0);
    expect(named(build("plinth", "medium"), "plinth-stone")).toHaveLength(0);
    expect(named(build("plinth", "medium"), "plinth-course").length).toBeGreaterThanOrEqual(9);
    const stones = named(build("plinth", "high"), "plinth-stone");
    expect(stones.length).toBeGreaterThanOrEqual(300);
    expect(named(build("plinth", "high"), "plinth-course")).toHaveLength(0);
    for (const tier of RICH) expect(named(build("plinth", tier), "plinth-chamfer").length).toBeGreaterThanOrEqual(3);
  });
  it.each(RICH)("%s: las cuatro esquinas del salón llevan guardacanto redondeado", (tier) => {
    expect(named(build("corners", tier), "corner-bead")).toHaveLength(4);
    expect(named(build("corners", "low"), "corner-bead")).toHaveLength(0);
  });
  it.each(RICH)("%s: barra con zócalo hundido y canto biselado; equipos de aire con parrilla de ventilador", (tier) => {
    const bar = build("bar", tier);
    expect(named(bar, "bar-toe")).toHaveLength(1);
    expect(named(bar, "bar-bevel")).toHaveLength(1);
    expect(named(build("ac-units", tier), "ac-grille")).toHaveLength(L.acUnits.units.length);
    expect(named(build("ac-units", "low"), "ac-grille")).toHaveLength(0);
  });
  it.each(RICH)("%s: la cocina suma manijas, perillas, ruedas y juntas de puertas en los muebles de acero", (tier) => {
    const k = build("kitchen", tier);
    expect(named(k, "fixture-handle").length).toBeGreaterThanOrEqual(8);
    expect(named(k, "fixture-knob")).toHaveLength(4);
    expect(named(k, "caster")).toHaveLength(4);
    expect(named(build("kitchen", "low"), "fixture-handle")).toHaveLength(3); // solo las tres manijas de la heladera de siempre
    expect(named(build("kitchen", "low"), "fixture-knob")).toHaveLength(0);
    expect(named(build("kitchen", "low"), "caster")).toHaveLength(0);
  });
});

describe("S1: low no engorda", () => {
  it("los triángulos de low de la escena sin vegetación no superan los de antes (18 275); el entrepiso más corto los baja", () => {
    const total = ELEMENTS.filter((e) => e.id !== "vegetation").reduce((sum, e) => {
      const obj = build(e.id, "low");
      obj.getObjectByName("lavender")?.removeFromParent();
      return sum + triangles(obj);
    }, 0);
    expect(total).toBeLessThanOrEqual(18_275);
    expect(total).toBeGreaterThan(17_500);
  });
});

describe("fix: la capa de bloque de los muros largos no llega al plano exterior de los hastiales", () => {
  const { hx, wallThickness: T } = L.hall;
  it.each(["front-wall", "back-wall"])("%s: el bloque termina en las caras interiores de los hastiales (|x| <= hx − T), no en el plano exterior", (id) => {
    const b = new THREE.Box3();
    for (const m of withMaterial(build(id, "low"), "block", "low")) b.expandByObject(m);
    expect(b.isEmpty()).toBe(false);
    expect(b.max.x).toBeLessThanOrEqual(hx - T + 1e-6);
    expect(b.min.x).toBeGreaterThanOrEqual(-(hx - T) - 1e-6);
  });
  it.each(["front-wall", "back-wall"])("%s: el revoque sigue hasta la esquina (|x| = hx) y conserva la cara interior de bloque completa entre hastiales", (id) => {
    const plaster = new THREE.Box3();
    for (const m of withMaterial(build(id, "low"), "plaster", "low")) plaster.expandByObject(m);
    expect(plaster.max.x).toBeCloseTo(hx, 6);
    expect(plaster.min.x).toBeCloseTo(-hx, 6);
    const block = new THREE.Box3();
    for (const m of withMaterial(build(id, "low"), "block", "low")) block.expandByObject(m);
    expect(block.max.x).toBeCloseTo(hx - T, 6);
    expect(block.min.x).toBeCloseTo(-(hx - T), 6);
  });
});

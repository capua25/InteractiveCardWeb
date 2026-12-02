import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { isFree, type WalkWorld } from "@/tour/engine/walk-physics";
import { BARBATOS_DIMENSIONS as D } from "./dimensions";
import { ELEMENTS } from "./elements";
import { BARBATOS_LAYOUT as L, computeLayout } from "./layout";
import { computeWalk } from "./walk";

const ctx = { ...createTestEngineContext(), layout: L };
const boxOf = (id: string) => new THREE.Box3().setFromObject(ELEMENTS.find((e) => e.id === id)!.build(ctx));
const { hx, hz, wallThickness: T } = L.hall;

describe("S1: el salón mide 11 m de ancho (z)", () => {
  it("la medida base y la layout derivada", () => {
    expect(D.hall.width).toBe(11);
    expect(D.hall.length).toBe(18);
    expect(hz).toBe(5.5);
    expect(hx).toBe(9);
  });

  it("los muros, el piso, el techo y el zócalo siguen el ancho", () => {
    const floor = boxOf("floor");
    expect(floor.max.z - floor.min.z).toBeCloseTo(11 - 2 * T, 6);
    const back = boxOf("back-wall");
    expect(back.min.z).toBeCloseTo(-hz, 6);
    const front = boxOf("front-wall");
    expect(front.max.z).toBeGreaterThanOrEqual(hz - 1e-6);
    const roof = boxOf("roof");
    expect(roof.max.z - roof.min.z).toBeGreaterThan(11 + 2 * D.roof.eaveOverhang - 0.2);
    const plinth = boxOf("plinth");
    expect(plinth.max.z).toBeCloseTo(hz + D.plinth.overhang, 6);
    expect(plinth.min.z).toBeCloseTo(-hz - D.plinth.overhang, 6);
    const trusses = boxOf("trusses");
    expect(trusses.max.z).toBeLessThanOrEqual(hz - T + 1e-6);
    expect(trusses.max.z).toBeGreaterThan(hz - 1);
  });

  it("la galería, el anexo y el lote siguen anclados a los muros del salón", () => {
    expect(L.gallery.zInner).toBeCloseTo(-hz, 6);
    expect(L.annex.zFront).toBeCloseTo(hz + D.plinth.overhang, 6);
    expect(L.annex.zBack).toBeCloseTo(-hz - D.gallery.depth - D.gallery.roofOverhang, 6);
    expect(L.lot.zFront - hz).toBeCloseTo(12.65, 6); // la entrada sigue a la misma distancia del frente
    expect(L.forecourt.outline.some((p) => Math.abs(p.z - (hz + D.forecourt.depth)) < 0.5)).toBe(true); // pedregullo sin recortar
  });

  it("lo medido desde el muro del fondo se queda con él; lo del frente, con el frente", () => {
    const S = L.south;
    expect(S.entrepiso.z0).toBeCloseTo(-(hz - T), 6);
    expect(S.bar.z0).toBeCloseTo(S.entrepiso.z0, 6); // la barra arranca en el muro del fondo
    expect(S.entrepiso.posts[1].z - S.entrepiso.z0).toBeCloseTo(0.1, 6);
    // la puerta de la cocina, el pasillo y la columna se corrieron 1,5 m hacia el frente (fotos 06/07: la columna queda
    // a ~0,5 m de la ventana de 3 × 3); la barra y el entrepiso se alargaron con ellos y siguen arrancando en el fondo
    expect(S.kitchenDoor.z1 - S.entrepiso.z0).toBeCloseTo(5.35, 6);
    expect(S.bar.z1).toBeCloseTo(S.kitchenDoor.z0, 6); // la barra empieza en la jamba −z de la puerta
    expect(hz - T - S.paneWindow.z1).toBeCloseTo(1.9, 6); // misma distancia al muro +z que antes (1,9 m)
    expect(S.paneWindow.z0 - S.column.z1).toBeCloseTo(0.55, 6);
    expect(S.entrepiso.z1 - S.entrepiso.z0).toBeCloseTo(S.bar.z1 - S.bar.z0, 6); // el entrepiso mide lo que la barra (4,4 m), ya no llega a la columna
    expect(S.entrepiso.z1).toBeCloseTo(S.kitchenDoor.z0, 6);
  });

  it("la cocina sigue pegada al fondo y se alargó 1,5 m con el pasillo", () => {
    const K = L.kitchen;
    expect(K.room.z1 - K.room.z0).toBeCloseTo(10.92, 4);
    expect(K.room.z0).toBeCloseTo(L.annex.zBack + D.kitchen.wall + D.kitchen.liner, 6);
    expect(K.corridor.z0).toBe(L.south.corridor.z0);
  });

  it("nada del sitio invade la huella del salón", () => {
    const hall = { x0: -hx - 0.3, x1: hx + 0.3, z0: -hz - 0.3, z1: hz + 0.3 };
    const inHall = (x: number, z: number, r = 0) => x > hall.x0 - r && x < hall.x1 + r && z > hall.z0 - r && z < hall.z1 + r;
    const v = L.vegetation;
    for (const t of [...v.poplars, ...v.phormiums, ...v.willows, ...v.saplings, ...v.wallRow, ...v.tallSaplings, v.photinia]) expect(inHall(t.x, t.z, 0.5), `${t.x},${t.z}`).toBe(false);
    for (const p of L.park.garland.poles) expect(inHall(p.x, p.z, 0.5)).toBe(false);
    for (const p of L.forecourt.outline) expect(p.z).toBeGreaterThanOrEqual(hz - 1e-9);
    for (const s of L.forecourt.border) expect(inHall(s.x, s.z, s.size / 2)).toBe(false);
    expect(L.lot.zBack).toBeLessThan(L.gallery.zRoofOuter);
    expect(L.lot.zFront).toBeGreaterThan(L.pergola.z + 2);
    expect(L.pergola.z).toBeGreaterThan(hz);
    expect(computeLayout(D).hall.hz).toBe(hz);
  });
});

describe("S1: caminata con el salón de 11 m", () => {
  const W = computeWalk(L);
  const world: WalkWorld = { colliders: [...W.colliders, ...W.furnitureColliders], walkable: W.walkable, radius: W.radius };
  it("el spawn está libre, dentro del salón y a 0,6 m del frente", () => {
    expect(isFree({ x: W.spawn.x, z: W.spawn.z }, world)).toBe(true);
    expect(W.spawn.z).toBeCloseTo(hz - T - 0.6, 6);
  });
  it("la puerta de la cocina y el pasillo siguen abiertos; el sanitario del frente no", () => {
    const mid = (a: number, b: number) => (a + b) / 2;
    expect(isFree({ x: -9.6, z: mid(L.south.kitchenDoor.z0, L.south.kitchenDoor.z1) }, world)).toBe(true);
    expect(isFree({ x: -9.6, z: mid(L.south.corridor.z0, L.south.corridor.z1) }, world)).toBe(true);
    expect(isFree({ x: -13, z: 4.5 }, world)).toBe(false);
  });
});

describe("S2: el frente del anexo tiene dos ventanas", () => {
  const a = L.annex;
  it("dos ventanas esmeriladas, iguales a la de antes, parejas sobre la cara", () => {
    expect(a.frontWindows).toHaveLength(2);
    for (const w of a.frontWindows) {
      expect(w.width).toBe(0.7);
      expect(w.height).toBe(1.5);
      expect(w.sill).toBe(D.frontWindows.sill);
    }
    const [w0, w1] = a.frontWindows;
    expect(w1.x).toBeGreaterThan(w0.x);
    // márgenes parejos a los costados y misma separación a los lados de cada ventana respecto de su tercio
    const west = a.x - a.width / 2, east = a.x + a.width / 2;
    expect(w0.x - west).toBeGreaterThan(1);
    expect(east - w1.x).toBeGreaterThan(1);
  });
  it("cada ventana da a un ambiente (sanitario o vestíbulo), no a un tabique", () => {
    const K = L.kitchen;
    const rooms = [
      { x0: a.x - a.width / 2 + D.kitchen.wall, x1: K.vestibule.x0 - D.kitchen.wall }, // sanitario del frente
      { x0: K.vestibule.x0, x1: K.vestibule.x1 }, // vestíbulo
    ];
    for (const w of a.frontWindows) {
      const x0 = w.x - w.width / 2, x1 = w.x + w.width / 2;
      expect(rooms.some((r) => x0 >= r.x0 && x1 <= r.x1), `ventana en x = ${w.x}`).toBe(true);
    }
  });
  it("el frente de piedra y la malla llevan las dos ventanas", () => {
    const g = ELEMENTS.find((e) => e.id === "annex")!.build(ctx);
    let frosted = 0;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material === ctx.materials("frostedGlass") && Math.abs(m.position.z - (a.zFront - 0.1)) < 0.2) frosted++;
    });
    expect(frosted).toBe(2);
  });
});

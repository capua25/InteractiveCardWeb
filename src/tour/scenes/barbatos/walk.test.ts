import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { isFree, stepWalk, type P2, type WalkWorld } from "@/tour/engine/walk-physics";
import type { Collider2D } from "@/tour/types";
import { BARBATOS_DIMENSIONS as D } from "./dimensions";
import { tables } from "./elements/tables";
import { BARBATOS_LAYOUT as L, computeLayout } from "./layout";
import { computeWalk } from "./walk";

const W = computeWalk(L);
// Salón amoblado (el estado por defecto): los colliders de las mesas se suman a los fijos.
const world: WalkWorld = { colliders: [...W.colliders, ...W.furnitureColliders], walkable: W.walkable, radius: W.radius };
const emptyHall: WalkWorld = { colliders: W.colliders, walkable: W.walkable, radius: W.radius };
const free = (x: number, z: number, w: WalkWorld = world) => isFree({ x, z }, w);
const { hx, hz, wallThickness: T } = L.hall;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const { zBack, zFront, halfWidth, wallThickness: t } = L.lot;

/**
 * BFS sobre una grilla de celdas `cell` en x ∈ [−21, 21], z ∈ [zBack − 2, zFront + 2]; una celda es transitable si su
 * centro está libre según `isFree` (sin `walkable`: se prueban los colliders solos).
 */
function reachable(w: WalkWorld, from: P2, cell = 0.15) {
  const x0 = -21, z0 = zBack - 2;
  const nx = Math.ceil(42 / cell);
  const nz = Math.ceil((zFront + 2 - z0) / cell);
  const idx = (p: P2) => {
    const i = Math.floor((p.x - x0) / cell);
    const j = Math.floor((p.z - z0) / cell);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };
  const center = (k: number): P2 => ({ x: x0 + ((k % nx) + 0.5) * cell, z: z0 + (Math.floor(k / nx) + 0.5) * cell });
  const seen = new Uint8Array(nx * nz);
  const cells: P2[] = [];
  const start = idx(from);
  if (start >= 0 && isFree(center(start), w)) {
    seen[start] = 1;
    const queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q];
      cells.push(center(k));
      const i = k % nx, j = Math.floor(k / nx);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const n = nj * nx + ni;
        if (seen[n]) continue;
        seen[n] = 1;
        if (isFree(center(n), w)) queue.push(n);
        else seen[n] = 2;
      }
    }
  }
  const reached = new Set(cells.map((c) => idx(c)));
  return { has: (p: P2) => reached.has(idx(p)), cells };
}

const fromSpawn = reachable(world, W.spawn);

describe("caminar en Barbato's", () => {
  it("el spawn está libre, adentro del salón, a 1.65, mirando a −z", () => {
    expect(W.spawn.x).toBe(-3);
    expect(W.spawn.z).toBeCloseTo(4.6, 9);
    expect(W.spawn.yaw).toBe(0);
    expect(W.eyeHeight).toBe(1.65);
    expect(W.radius).toBe(0.25);
    expect(W.speed).toBe(1.4);
    expect(isFree(W.spawn, world)).toBe(true);
    expect(Math.abs(W.spawn.z)).toBeLessThan(hz - T);
  });

  it("el maniquí deja ≥ 2·radio + 0.1 m hasta la mesa más cercana (cabe un visitante)", () => {
    const m = L.mannequin;
    const need = 2 * W.radius + 0.1;
    const tableColliders = W.furnitureColliders.filter((c) => c.kind === "box" ? c.z0 >= 0 && c.z0 < 3 && c.x0 > m.x - 3 && c.x1 < m.x + 3 : false);
    expect(tableColliders.length).toBeGreaterThan(0);
    for (const c of tableColliders) {
      if (c.kind !== "box") continue;
      const dx = Math.max(c.x0 - m.x, 0, m.x - c.x1);
      const dz = Math.max(c.z0 - m.z, 0, m.z - c.z1);
      expect(Math.hypot(dx, dz) - m.radius).toBeGreaterThanOrEqual(need);
    }
  });

  it("el hueco de la puerta es transitable y el resto del frente no", () => {
    expect(free(-3, 5)).toBe(true);
    for (const x of [-8, -5, 0, 4, 8]) expect(free(x, 5), `x = ${x}`).toBe(false);
  });

  it("los 3 ventanales son transitables y los pilares no", () => {
    expect(L.backWindows).toHaveLength(3);
    for (const w of L.backWindows) expect(free(w.x, -5), `ventanal en x = ${w.x}`).toBe(true);
    const pillars = L.backSconcesX.slice(1, -1);
    expect(pillars).toHaveLength(2);
    for (const x of pillars) expect(free(x, -5), `pilar en x = ${x}`).toBe(false);
  });

  it("el hastial −x frena en su cara interior", () => {
    let p: P2 = { x: -7, z: 2 }; // lejos de la puerta de la cocina y del pasillo, que sí se cruzan
    for (let i = 0; i < 60; i++) p = stepWalk(p, { x: -0.05, z: 0 }, world);
    expect(p.x).toBeGreaterThanOrEqual(-(hx - T) + W.radius - 1e-6);
  });

  it("no hay rendija entre los hastiales, el anexo y los muros largos", () => {
    // ninguna celda alcanzable dentro del espesor de los hastiales (todo su largo, salvo la puerta de la cocina y el hueco
    // del pasillo del hastial sur) ni de los muros largos en el último metro antes de cada esquina
    const gaps = [L.south.kitchenDoor, L.south.corridor];
    const inWalls = fromSpawn.cells.filter((c) => {
      const ax = Math.abs(c.x), az = Math.abs(c.z);
      if (c.x < 0 && gaps.some((g) => c.z > g.z0 && c.z < g.z1)) return false;
      return ax < hx && az < hz && (ax > hx - T || (az > hz - T && ax > hx - 1));
    });
    expect(inWalls).toEqual([]);
  });

  it("el anexo: la cocina y el pasillo se recorren (ver bloque de la cocina); el resto sigue cerrado", () => {
    expect(fromSpawn.has({ x: -12, z: 4 })).toBe(false);
  });

  it("el lote es cerrado, incluida la entrada", () => {
    const out = fromSpawn.cells.filter((c) => c.x > halfWidth || c.x < -halfWidth || c.z < zBack || c.z > zFront);
    expect(out).toEqual([]);
    expect(fromSpawn.has({ x: -12, z: zFront + 1 })).toBe(false);
  });

  it("se llega al fogón rodeando el salón y cruzando por los ventanales", () => {
    for (const p of [
      { x: -3, z: 6.5 }, // afuera, por la puerta
      { x: -16.5, z: -10 }, // pasillo del anexo
      { x: 0, z: -7.5 }, // galería
      { x: 0, z: -20 }, // parque
      { x: -9, z: -33 }, // junto al fogón
    ]) expect(fromSpawn.has(p), `(${p.x}, ${p.z})`).toBe(true);
  });

  it("el maniquí no corta el pasillo central", () => {
    expect(fromSpawn.has({ x: 6.5, z: 0 })).toBe(true); // frente al hogar
    expect(free(-3, 0)).toBe(true); // se pasa al lado del maniquí
  });

  it("caminando la puerta se cruza con stepWalk", () => {
    let p: P2 = { x: W.spawn.x, z: W.spawn.z };
    for (let i = 0; i < 60; i++) p = stepWalk(p, { x: 0, z: 0.05 }, world);
    expect(p.z).toBeGreaterThan(5.5);
  });

  it("al mover la puerta se mueven el hueco y el spawn", () => {
    const moved = computeWalk(computeLayout({ ...D, frontDoor: { ...D.frontDoor, fromLeft: 8 } }));
    const w2: WalkWorld = { colliders: [...moved.colliders, ...moved.furnitureColliders], walkable: moved.walkable, radius: moved.radius };
    expect(moved.spawn.x).toBe(-1);
    expect(free(-1, 5, w2)).toBe(true);
    expect(free(-3, 5, w2)).toBe(false);
  });

  it("con cortinas bajas no se sale de la galería por el costado largo", () => {
    const cz = L.gallery.curtains.z;
    const start = { x: 1.5, z: -9.5 }; // entre los postes de x = 0 y x = 3
    const down: WalkWorld = { ...world, colliders: [...W.colliders, ...W.furnitureColliders, ...W.curtainColliders] };
    expect(stepWalk(start, { x: 0, z: -2 }, down).z).toBeGreaterThan(cz);
    // sin las cortinas, el mismo paso sale de la galería: el test distingue
    expect(stepWalk(start, { x: 0, z: -2 }, world).z).toBeLessThan(cz);
  });

  it("las huellas de las mesas cubren sus instancias", () => {
    const tableColliders = W.furnitureColliders.filter((c) =>
      L.tables.some((s) =>
        c.kind === "circle"
          ? s.kind === "round" && near(c.x, s.x) && near(c.z, s.z)
          : s.kind === "rect" && near((c.x0 + c.x1) / 2, s.x) && near((c.z0 + c.z1) / 2, s.z),
      ),
    );
    expect(tableColliders).toHaveLength(L.tables.length);
    const covers = (c: Collider2D, p: P2) =>
      c.kind === "circle"
        ? Math.hypot(p.x - c.x, p.z - c.z) <= c.r + 0.01
        : p.x >= c.x0 - 0.01 && p.x <= c.x1 + 0.01 && p.z >= c.z0 - 0.01 && p.z <= c.z1 + 0.01;

    const obj = tables.build({ ...createTestEngineContext(), layout: L });
    const meshes: THREE.InstancedMesh[] = [];
    obj.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) meshes.push(o);
    });
    expect(meshes.length).toBeGreaterThan(0);
    const m = new THREE.Matrix4();
    let checked = 0;
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox!;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        for (const [x, z] of [[b.min.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.min.z], [b.max.x, b.max.z]]) {
          const v = new THREE.Vector3(x, b.min.y, z).applyMatrix4(m);
          const p = { x: v.x, z: v.z };
          expect(tableColliders.some((c) => covers(c, p)), `esquina (${p.x.toFixed(3)}, ${p.z.toFixed(3)})`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("las mesas son furnitureColliders, aparte de los fijos: sin ellas se puede cruzar el salón por donde estaban", () => {
    expect(W.furnitureColliders).toHaveLength(L.tables.length);
    const t = L.tables.find((s) => s.kind === "round")!;
    // Con el salón amoblado el centro de una mesa redonda está ocupado; vacío, libre.
    expect(free(t.x, t.z, world)).toBe(false);
    expect(free(t.x, t.z, emptyHall)).toBe(true);
    const r = L.tables.find((s) => s.kind === "rect")!;
    expect(free(r.x, r.z, world)).toBe(false);
    expect(free(r.x, r.z, emptyHall)).toBe(true);
    // Ninguna huella de mesa quedó entre los colliders fijos.
    for (const c of W.furnitureColliders) expect(W.colliders).not.toContain(c);
  });

  it("walkable es el interior del lote menos el radio", () => {
    const r = W.radius;
    expect(W.walkable.x0).toBeCloseTo(-halfWidth + t / 2 + r, 9);
    expect(W.walkable.x1).toBeCloseTo(halfWidth - t / 2 - r, 9);
    expect(W.walkable.z0).toBeCloseTo(zBack + t / 2 + r, 9);
    expect(W.walkable.z1).toBeCloseTo(zFront - t / 2 - r, 9);
  });

  it("los huecos de los colliders del fondo son exactamente los vanos dibujados", () => {
    const gaps = (layout: typeof L) => {
      const w = computeWalk(layout);
      const thin: WalkWorld = { colliders: w.colliders, walkable: w.walkable, radius: 1e-4 };
      const { hx: x, hz: z, wallThickness: t } = layout.hall;
      const out: { from: number; to: number }[] = [];
      let open: number | null = null;
      for (let px = -x; px <= x + 1e-9; px += 0.005) {
        const f = isFree({ x: px, z: -z + t / 2 }, thin);
        if (f && open === null) open = px;
        if (!f && open !== null) {
          out.push({ from: open, to: px });
          open = null;
        }
      }
      if (open !== null) out.push({ from: open, to: x });
      return out;
    };
    for (const layout of [L, computeLayout({ ...D, backWindows: { ...D.backWindows, cornerInset: 2.5 } })]) {
      const found = gaps(layout);
      expect(found).toHaveLength(3);
      layout.backWindows.forEach((w, i) => {
        expect(Math.abs(found[i].from - (w.x - w.width / 2))).toBeLessThanOrEqual(0.005 + 1e-9);
        expect(Math.abs(found[i].to - (w.x + w.width / 2))).toBeLessThanOrEqual(0.005 + 1e-9);
      });
    }
  });
});

describe("hastial sur: barra, columna y entrepiso", () => {
  const S = L.south;
  const behindBar = { x: (-hx + T + S.bar.x0) / 2, z: (S.bar.z0 + S.bar.z1) / 2 };
  const frontOfBar = { x: (S.bar.x1 + S.entrepiso.x1) / 2, z: (S.bar.z0 + S.bar.z1) / 2 };

  it("la barra, la columna acanalada y los postes del entrepiso bloquean, con y sin mobiliario", () => {
    for (const w of [world, emptyHall]) {
      expect(isFree({ x: (S.bar.x0 + S.bar.x1) / 2, z: -2.5 }, w)).toBe(false);
      expect(isFree({ x: (S.column.x0 + S.column.x1) / 2, z: (S.column.z0 + S.column.z1) / 2 }, w)).toBe(false);
      for (const p of S.entrepiso.posts) expect(isFree({ x: p.x, z: p.z }, w)).toBe(false);
    }
  });

  it("el espacio detrás de la barra (puerta de la cocina) se alcanza desde el spawn, amoblado o vacío", () => {
    expect(fromSpawn.has(behindBar)).toBe(true);
    // (amoblado, la primera fila de mesas cae delante de la barra; vacío, la zona de la barra se camina entera)
    expect(reachable(emptyHall, W.spawn).has(frontOfBar)).toBe(true);
    const kitchenDoorFront = { x: -hx + T + 0.4, z: (S.kitchenDoor.z0 + S.kitchenDoor.z1) / 2 };
    expect(isFree(kitchenDoorFront, world)).toBe(true);
    expect(fromSpawn.has(kitchenDoorFront)).toBe(true);
    expect(reachable(emptyHall, W.spawn).has(kitchenDoorFront)).toBe(true);
  });

  it("S3: entre el extremo de la barra y la columna exenta no hay postes del entrepiso y se camina, con y sin mobiliario", () => {
    expect(Math.max(...S.entrepiso.posts.map((p) => p.z))).toBeLessThanOrEqual(S.entrepiso.z1 - 0.05 + 1e-9); // ningún poste más allá del final del entrepiso
    const gapZ = (S.bar.z1 + S.column.z0) / 2;
    for (const w of [world, emptyHall]) {
      expect(isFree({ x: S.column.x1 - 0.2, z: gapZ }, w), "bajo el borde del entrepiso, entre la barra y la columna").toBe(true);
      expect(isFree({ x: S.column.x1 + 0.4, z: S.column.z0 + 0.1 }, w)).toBe(true);
    }
    expect(reachable(emptyHall, W.spawn).has({ x: S.column.x1 - 0.2, z: gapZ })).toBe(true);
  });

  it("las filas de mesas dejan un pasillo de ≥ 1.2 m hasta la huella del entrepiso y la barra", () => {
    const f = S.entrepiso;
    const gap = (c: Collider2D) => {
      if (c.kind === "circle") {
        const dx = Math.max(f.x0 - c.x, 0, c.x - f.x1);
        const dz = Math.max(f.z0 - c.z, 0, c.z - f.z1);
        return Math.hypot(dx, dz) - c.r;
      }
      const dx = Math.max(f.x0 - c.x1, 0, c.x0 - f.x1);
      const dz = Math.max(f.z0 - c1(c), 0, c.z0 - f.z1);
      return Math.hypot(dx, dz);
    };
    const c1 = (c: Collider2D) => (c.kind === "box" ? c.z1 : 0);
    expect(W.furnitureColliders.length).toBeGreaterThan(0);
    for (const c of W.furnitureColliders) expect(gap(c)).toBeGreaterThanOrEqual(1.2 - 1e-9);
  });
});

describe("hastial sur: puertas (S3 south doors)", () => {
  const S = L.south;
  const doorZ = (S.kitchenDoor.z0 + S.kitchenDoor.z1) / 2;
  const corridorZ = (S.corridor.z0 + S.corridor.z1) / 2;

  it("the kitchen door is walked straight from the open hall, outside the bar's z range, furnished or empty", () => {
    expect(S.kitchenDoor.z0).toBeGreaterThanOrEqual(S.bar.z1 - 1e-9);
    for (const w of [world, emptyHall]) {
      const r = reachable(w, W.spawn);
      for (const x of [-6.5, -7.5, -8.4]) expect(r.has({ x, z: doorZ }), `x ${x}`).toBe(true);
    }
    // straight line from the hall to the door (no bar, column or post in the way)
    let q: P2 = { x: -5.2, z: doorZ };
    for (let i = 0; i < 120; i++) q = stepWalk(q, { x: -0.05, z: 0 }, emptyHall);
    expect(q.x).toBeLessThan(-10.5);
    expect(Math.abs(q.z - doorZ)).toBeLessThan(0.25); // the open leaf nudges it a little along the jamb
  });

  it("the restroom corridor is reached by going around the column that screens it, and the column blocks the straight line", () => {
    for (const w of [world, emptyHall]) {
      const r = reachable(w, W.spawn);
      expect(r.has({ x: -7.5, z: corridorZ }), "in front of the opening").toBe(true);
      expect(r.has({ x: -9.5, z: corridorZ }), "inside the corridor").toBe(true);
    }
    // walking straight at the opening along its axis stops at the column
    let q: P2 = { x: -3, z: corridorZ };
    for (let i = 0; i < 120; i++) q = stepWalk(q, { x: -0.05, z: 0 }, emptyHall);
    expect(q.x).toBeGreaterThan(S.column.x1);
  });

  it("the entrepiso posts and the bar do not block the kitchen door line", () => {
    for (const p of S.entrepiso.posts) expect(Math.abs(p.z - doorZ)).toBeGreaterThan(W.radius + 0.05 + 0.1); // radius + half post + margin
  });
});

describe("la cocina y el pasillo del anexo (S3)", () => {
  const K = L.kitchen;
  const doorZ = (S0: typeof L.south) => (S0.kitchenDoor.z0 + S0.kitchenDoor.z1) / 2;
  const mid = (a: number, b: number) => (a + b) / 2;
  const kitchenPoints = [
    { name: "just inside the door", p: { x: -9.6, z: doorZ(L.south) } },
    { name: "aisle by the fridges", p: { x: mid(K.fixtures.fridgeCounter.x1, K.fixtures.table.x0), z: -6.3 } },
    { name: "aisle by the pass counter", p: { x: mid(K.fixtures.table.x1, K.fixtures.passCounter.x0), z: -6.3 } },
    { name: "behind the table end", p: { x: mid(K.fixtures.table.x0, K.fixtures.table.x1), z: K.fixtures.table.z0 - 0.4 } },
    { name: "near the grill alcove", p: { x: -12.0, z: K.room.z0 + 0.37 } },
    { name: "past the shelving", p: { x: -10.0, z: K.fixtures.shelving.z0 - 0.3 } },
  ];
  const corridorMid = mid(L.south.corridor.z0, L.south.corridor.z1);

  for (const [label, w, from] of [
    ["amoblado", world, W.spawn],
    ["vacío", emptyHall, W.spawn],
  ] as const) {
    it(`(${label}) se llega a la cocina desde el spawn, pasando detrás de la barra y por la puerta de madera`, () => {
      const r = reachable(w, from);
      for (const k of kitchenPoints) expect(r.has(k.p), k.name).toBe(true);
      expect(r.has({ x: -5, z: -4 })).toBe(true); // el salón sigue conectado
    });

    it(`(${label}) el pasillo de sanitarios se recorre hasta la puerta cerrada del fondo`, () => {
      const r = reachable(w, from);
      expect(r.has({ x: -9.5, z: corridorMid })).toBe(true);
      expect(r.has({ x: K.corridor.doorX + 0.6, z: corridorMid })).toBe(true);
      expect(r.has({ x: K.corridor.doorX - 0.4, z: corridorMid })).toBe(false); // la puerta cierra
    });

    it(`(${label}) los sanitarios y el vestíbulo no son transitables`, () => {
      const r = reachable(w, from);
      for (const p of [
        { x: -10.0, z: 2.6 }, // vestíbulo detrás de la ventana de 6 paños
        { x: -10.0, z: 4.2 }, // vestíbulo, ya sin puerta
        { x: -13.0, z: 2.0 },
        { x: -13.0, z: 4.0 },
        { x: K.corridor.doorX - 0.5, z: corridorMid },
      ]) expect(r.has(p), `(${p.x}, ${p.z})`).toBe(false);
    });
  }

  it("el mobiliario de la cocina bloquea: heladeras, mesa larga, parrilla, mesada pasaplatos y estantería", () => {
    const c = K.fixtures;
    for (const f of [c.fridgeCounter, c.table, c.grillCart, c.passCounter, c.shelving, c.alcove, c.bin]) {
      expect(isFree({ x: mid(f.x0, f.x1), z: mid(f.z0, f.z1) }, emptyHall)).toBe(false);
    }
  });

  it("la hoja abierta de la puerta no estrecha el paso por debajo de un visitante", () => {
    const p = { x: -9.6, z: doorZ(L.south) };
    expect(isFree(p, emptyHall)).toBe(true);
    let q: P2 = { x: -7.9, z: p.z };
    for (let i = 0; i < 80; i++) q = stepWalk(q, { x: -0.05, z: 0 }, emptyHall);
    expect(q.x).toBeLessThan(-10.5); // cruzó el hastial a pie
  });
});

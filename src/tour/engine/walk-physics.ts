import type { Bounds2D, Collider2D } from "../types";

export const MAX_SUBSTEP = 0.05;

export type P2 = { x: number; z: number };
export type WalkWorld = { colliders: readonly Collider2D[]; walkable: Bounds2D; radius: number };

const ITERATIONS = 4;
const EPS = 1e-9;

// Empuja `p` fuera de un collider; devuelve null si no hay penetración.
function push(p: P2, c: Collider2D, radius: number): P2 | null {
  if (c.kind === "circle") {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const dist = Math.hypot(dx, dz);
    const min = c.r + radius;
    if (dist >= min) return null;
    if (dist < EPS) return { x: p.x, z: p.z + min };
    const k = min / dist;
    return { x: c.x + dx * k, z: c.z + dz * k };
  }
  const nx = Math.min(Math.max(p.x, c.x0), c.x1);
  const nz = Math.min(Math.max(p.z, c.z0), c.z1);
  const dx = p.x - nx;
  const dz = p.z - nz;
  const dist = Math.hypot(dx, dz);
  if (dist >= radius) return null;
  if (dist > EPS) {
    const k = radius / dist;
    return { x: nx + dx * k, z: nz + dz * k };
  }
  // Centro dentro de la caja: salir por el eje de menor penetración.
  const outs = [
    { d: p.x - c.x0, x: c.x0 - radius, z: p.z },
    { d: c.x1 - p.x, x: c.x1 + radius, z: p.z },
    { d: p.z - c.z0, x: p.x, z: c.z0 - radius },
    { d: c.z1 - p.z, x: p.x, z: c.z1 + radius },
  ];
  let best = outs[0];
  for (const o of outs) if (o.d < best.d) best = o;
  return { x: best.x, z: best.z };
}

export function isFree(p: P2, world: WalkWorld): boolean {
  return world.colliders.every((c) => push(p, c, world.radius) === null);
}

export function resolve(p: P2, world: WalkWorld): P2 {
  let cur = { x: p.x, z: p.z };
  for (let i = 0; i < ITERATIONS; i++) {
    let moved = false;
    for (const c of world.colliders) {
      const next = push(cur, c, world.radius);
      if (next) {
        cur = next;
        moved = true;
      }
    }
    if (!moved) break;
  }
  const w = world.walkable;
  return {
    x: Math.min(Math.max(cur.x, w.x0), w.x1),
    z: Math.min(Math.max(cur.z, w.z0), w.z1),
  };
}

export function stepWalk(p: P2, delta: P2, world: WalkWorld): P2 {
  const n = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / MAX_SUBSTEP));
  const sx = delta.x / n;
  const sz = delta.z / n;
  let cur = p;
  for (let i = 0; i < n; i++) cur = resolve({ x: cur.x + sx, z: cur.z + sz }, world);
  return cur;
}

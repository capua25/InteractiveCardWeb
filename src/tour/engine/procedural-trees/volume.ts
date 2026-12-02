import * as THREE from "three";
import type { MeshBuffers } from "./builder";

// Volumetric foliage masses ("clumps"): closed, noise-displaced low-poly ellipsoids (an icosphere subdivided 0-2 times)
// that read as lumpy, cauliflower-like leafy masses. Shading is baked into the vertices: normals blended toward the
// crown-centre direction (so a crown reads as one volume instead of a pile of facets), vertex colour variation, and
// ambient occlusion that darkens the crown interior and the underside. Nothing here is random: a clump is fully
// determined by its spec (including `seed`), so a tree is deterministic as long as its caller is.

type V = THREE.Vector3;

export type ClumpSpec = {
  centre: V;
  radii: V; // ellipsoid semi-axes (m)
  crown: V; // centre of the whole crown (shading origin)
  crownRadii: V; // semi-axes of the crown envelope (interior occlusion is measured against it)
  sub: 0 | 1 | 2; // icosphere subdivisions: 20 / 80 / 320 triangles
  lump: number; // displacement amplitude as a fraction of the radius (0.35 = cauliflower)
  seed: number;
  color: THREE.Color; // linear base colour
};

export const clumpTriangles = (sub: 0 | 1 | 2): number => 20 * 4 ** sub;

// ---- noise -------------------------------------------------------------------------------------------------------

function hash(ix: number, iy: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 1274126177) ^ Math.imul(seed + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Trilinear value noise in [0, 1]. */
export function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash(ix + dx, iy + dy, iz + dz, seed);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), sx), l(c(0, 1, 0), c(1, 1, 0), sx), sy),
    l(l(c(0, 0, 1), c(1, 0, 1), sx), l(c(0, 1, 1), c(1, 1, 1), sx), sy),
    sz,
  );
}

// ---- icosphere ---------------------------------------------------------------------------------------------------

type Ico = { verts: V[]; faces: number[] };
const ICO = new Map<number, Ico>();

function icosphere(sub: number): Ico {
  const cached = ICO.get(sub);
  if (cached) return cached;
  const t = (1 + Math.sqrt(5)) / 2;
  const verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
  let faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let s = 0; s < sub; s++) {
    const mid = new Map<string, number>();
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      let i = mid.get(key);
      if (i === undefined) {
        i = verts.length;
        verts.push(verts[a].clone().add(verts[b]).normalize());
        mid.set(key, i);
      }
      return i;
    };
    const next: number[] = [];
    for (let f = 0; f < faces.length; f += 3) {
      const a = faces[f], b = faces[f + 1], c = faces[f + 2];
      const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  const ico = { verts, faces };
  ICO.set(sub, ico);
  return ico;
}

// ---- shape and shading -------------------------------------------------------------------------------------------

/** Radius multiplier of the clump surface in the unit direction `u`: two octaves of value noise around 1. */
function displacement(s: ClumpSpec, u: V): number {
  const o = s.seed * 17.31;
  const n = 0.65 * noise3(u.x * 3.2 + o, u.y * 3.2 + o * 0.7, u.z * 3.2 - o * 0.4, s.seed) + 0.35 * noise3(u.x * 6.4 - o, u.y * 6.4 + o, u.z * 6.4 + o * 0.3, s.seed + 31);
  return 1 + s.lump * (2 * n - 1) * 1.15;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Point and (ellipsoid) outward normal of the displaced clump surface in the unit direction `u`. */
export function clumpSurface(s: ClumpSpec, u: V): { p: V; n: V } {
  const d = displacement(s, u);
  const p = new THREE.Vector3(u.x * s.radii.x * d, u.y * s.radii.y * d, u.z * s.radii.z * d).add(s.centre);
  const n = new THREE.Vector3(u.x / s.radii.x, u.y / s.radii.y, u.z / s.radii.z).normalize();
  return { p, n };
}

/**
 * Baked ambient occlusion and sun-side lift at `p` (normal `n`) inside the crown envelope: dark deep inside, light at
 * the envelope; darker facing down, a little brighter facing up.
 */
export function crownShade(p: V, n: V, crown: V, crownRadii: V): number {
  const q = Math.hypot((p.x - crown.x) / crownRadii.x, (p.y - crown.y) / crownRadii.y, (p.z - crown.z) / crownRadii.z);
  const depth = 0.3 + 0.7 * smooth(0.12, 1, q);
  const under = 0.6 + 0.4 * (0.5 + 0.5 * n.y);
  return depth * under * (1 + 0.16 * Math.max(0, n.y));
}

/** Writes a closed, noise-displaced clump into `buf`. Indexed: neighbouring triangles share vertices (manifold). */
export function addClump(buf: MeshBuffers, s: ClumpSpec): void {
  const ico = icosphere(s.sub);
  const n = ico.verts.length;
  const pos = ico.verts.map((u) => {
    const d = displacement(s, u);
    return new THREE.Vector3(u.x * s.radii.x * d, u.y * s.radii.y * d, u.z * s.radii.z * d).add(s.centre);
  });
  const geo = pos.map(() => new THREE.Vector3());
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let f = 0; f < ico.faces.length; f += 3) {
    const a = ico.faces[f], b = ico.faces[f + 1], c = ico.faces[f + 2];
    e1.subVectors(pos[b], pos[a]);
    e2.subVectors(pos[c], pos[a]);
    fn.crossVectors(e1, e2);
    geo[a].add(fn);
    geo[b].add(fn);
    geo[c].add(fn);
  }
  const base = buf.vertices;
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = pos[i];
    geo[i].normalize();
    // ellipsoid normal of the crown envelope at p: columnar crowns shade as a column, not as a ball
    const toward = new THREE.Vector3((p.x - s.crown.x) / s.crownRadii.x ** 2, (p.y - s.crown.y) / s.crownRadii.y ** 2, (p.z - s.crown.z) / s.crownRadii.z ** 2).normalize();
    const nor = geo[i].multiplyScalar(0.4).addScaledVector(toward, 0.6).addScaledVector(up, 0.22).normalize();
    const mottle = 0.82 + 0.36 * noise3(p.x * 3.1, p.y * 3.1, p.z * 3.1, s.seed + 5);
    col.copy(s.color);
    // sunlit tops lean yellower, undersides and the interior bluer-darker
    col.r *= 1 + 0.1 * nor.y; col.b *= 1 - 0.12 * nor.y;
    buf.vertex(p, nor, col, mottle * crownShade(p, nor, s.crown, s.crownRadii));
  }
  for (let f = 0; f < ico.faces.length; f++) buf.idx.push(base + ico.faces[f]);
}

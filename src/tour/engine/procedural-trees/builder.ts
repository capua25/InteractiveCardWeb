import * as THREE from "three";
import { LEAF_TRIANGLES, LeafBuffer } from "./leaves";

// Procedural 3D vegetation toolkit: tapered branch tubes, folded leaf quads, and arching blade strips written straight
// into flat vertex buffers (position, normal, linear vertex colour). Two buffers per scene (bark/twigs and foliage)
// keep the whole vegetation at two draw calls. Nothing here is random: callers pass their own seeded generator.

type V = THREE.Vector3;
const UP = new THREE.Vector3(0, 1, 0);

export class MeshBuffers {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];

  get vertices(): number {
    return this.pos.length / 3;
  }

  get triangles(): number {
    return this.idx.length / 3;
  }

  vertex(p: V, n: V, c: THREE.Color, shade = 1): number {
    const i = this.vertices;
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r * shade, c.g * shade, c.b * shade);
    return i;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  /** Applies `fn` to every vertex from index `from` on (used to confine a finished tree to its footprint). */
  mapFrom(from: number, fn: (p: V) => void): void {
    const p = new THREE.Vector3();
    for (let i = from; i < this.vertices; i++) {
      p.set(this.pos[3 * i], this.pos[3 * i + 1], this.pos[3 * i + 2]);
      fn(p);
      this.pos[3 * i] = p.x;
      this.pos[3 * i + 1] = p.y;
      this.pos[3 * i + 2] = p.z;
    }
  }
}

export type Path = { points: V[]; radii: number[] };

function perpendicular(t: V): V {
  const a = Math.abs(t.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
  return new THREE.Vector3().crossVectors(t, a).normalize();
}

/** Tapered tube along `path` (one radius per point, `sides` ≥ 3 around). Normals are radial; open ends. */
export function addTube(buf: MeshBuffers, path: V[], radii: number[], sides: number, color: THREE.Color): void {
  const n = path.length;
  const base = buf.vertices;
  const tangent = new THREE.Vector3();
  let normal = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    tangent.subVectors(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]).normalize();
    if (i === 0) normal = perpendicular(tangent);
    else normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
    const binormal = new THREE.Vector3().crossVectors(tangent, normal);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      dir.copy(normal).multiplyScalar(Math.cos(a)).addScaledVector(binormal, Math.sin(a));
      buf.vertex(path[i].clone().addScaledVector(dir, radii[i]), dir, color, 0.82 + 0.18 * (i / Math.max(1, n - 1)));
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = base + i * sides + k, b = base + i * sides + ((k + 1) % sides);
      const c = a + sides, d = b + sides;
      buf.idx.push(a, b, c, b, d, c);
    }
  }
}

export type LeafSpec = {
  base: V;
  dir: V; // from the stalk toward the tip
  up: V; // roll hint (any vector not parallel to `dir`)
  length: number;
  width: number;
  fold: number; // 0 flat … 1 strongly V-folded along the midrib
  color: THREE.Color;
  crown: V; // shading centre: normals bend away from it
  bend: number; // 0 flat-face normal … 1 radial normal of the crown
};

/** Folded lanceolate leaf: 4 vertices, 2 triangles. Base darker, tip lighter. Double-sided material expected. */
export function addLeaf(buf: MeshBuffers, s: LeafSpec): void {
  const d = s.dir.clone().normalize();
  const side = new THREE.Vector3().crossVectors(d, s.up);
  if (side.lengthSq() < 1e-6) side.crossVectors(d, UP.dot(d) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP);
  side.normalize();
  const face = new THREE.Vector3().crossVectors(side, d).normalize();
  const mid = s.base.clone().addScaledVector(d, s.length * 0.42);
  const radial = mid.clone().sub(s.crown);
  if (radial.lengthSq() < 1e-8) radial.copy(face);
  radial.normalize();
  if (face.dot(radial) < 0) face.negate();
  // normals lean up a little (sky-lit crowns): the underside of a crown would otherwise go black against the ground bounce
  const n = face.clone().multiplyScalar(1 - s.bend).addScaledVector(radial, s.bend).addScaledVector(UP, 0.45).normalize();
  const lift = face.clone().multiplyScalar(s.fold * s.width * 0.5);
  const tip = s.base.clone().addScaledVector(d, s.length).addScaledVector(face, -s.length * 0.06);
  const l = mid.clone().addScaledVector(side, -s.width / 2).add(lift);
  const r = mid.clone().addScaledVector(side, s.width / 2).add(lift);
  const i0 = buf.vertex(s.base, n, s.color, 0.6);
  const i1 = buf.vertex(r, n, s.color, 0.92);
  const i2 = buf.vertex(tip, n, s.color, 1.12);
  const i3 = buf.vertex(l, n, s.color, 0.92);
  buf.idx.push(i0, i1, i2, i0, i2, i3);
}

/**
 * Arching strap blade (flax): a ribbon of `widths.length` rows along `path`, three vertices per row (edges and a
 * raised keel), so each blade has a visible V cross-section. `edge`/`centre` colour the cross-section (variegation).
 */
export function addBlade(buf: MeshBuffers, path: V[], widths: number[], side: V, keel: number, edge: THREE.Color, centre: THREE.Color): void {
  const n = path.length;
  const base = buf.vertices;
  const t = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    t.subVectors(path[Math.min(i + 1, n - 1)], path[Math.max(i - 1, 0)]).normalize();
    const nb = new THREE.Vector3().crossVectors(side, t).normalize();
    const shade = 0.7 + 0.4 * (i / Math.max(1, n - 1));
    const half = widths[i] / 2;
    const lift = nb.clone().multiplyScalar(half * keel);
    buf.vertex(path[i].clone().addScaledVector(side, -half), nb.clone().addScaledVector(side, -keel).normalize(), edge, shade);
    buf.vertex(path[i].clone().add(lift), nb, centre, shade);
    buf.vertex(path[i].clone().addScaledVector(side, half), nb.clone().addScaledVector(side, keel).normalize(), edge, shade);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 3, b = a + 3;
    buf.idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
  }
}

/** Everything one species run writes: bark/twig buffer, foliage buffer, and the skeleton for tests and attachment. */
export class TreeKit {
  readonly bark = new MeshBuffers();
  readonly foliage = new MeshBuffers();
  /** Volumetric foliage masses (closed clumps, see volume.ts): species with a volumetric crown write here, not to `foliage`. */
  readonly clumps = new MeshBuffers();
  /** Small instanced leaves (see leaves.ts), drawn as one InstancedMesh. */
  readonly leaves = new LeafBuffer();
  /** Every tube skeleton (points + radii), in creation order: the first of each tree is its trunk. */
  readonly paths: Path[] = [];
  /** Origin of every leaf spray: always on (or within a leaf length of) a branch tip. */
  readonly sprays: V[] = [];

  mark(): { bark: number; foliage: number; clumps: number; leaves: number } {
    return { bark: this.bark.vertices, foliage: this.foliage.vertices, clumps: this.clumps.vertices, leaves: this.leaves.count };
  }

  /**
   * Moves every vertex written since `m` with `fn` (footprint clamp) and lifts anything below the grass back to it.
   * Leaf instances move with `leafFn` (default `fn`): a leaf extends a few cm past its base, so callers that must
   * keep leaf tips inside a footprint pass a clamp inset by that much.
   */
  confine(m: { bark: number; foliage: number; clumps: number; leaves: number }, fn: (p: V) => void, leafFn: (p: V) => void = fn): void {
    this.bark.mapFrom(m.bark, (p) => { fn(p); p.y = Math.max(p.y, 0); });
    this.foliage.mapFrom(m.foliage, (p) => { fn(p); p.y = Math.max(p.y, 0.02); });
    this.clumps.mapFrom(m.clumps, (p) => { fn(p); p.y = Math.max(p.y, 0.02); });
    this.leaves.mapFrom(m.leaves, (p) => { leafFn(p); p.y = Math.max(p.y, 0.15); }); // a leaf hangs up to 12 cm below its base
  }

  tube(points: V[], radii: number[], sides: number, color: THREE.Color): void {
    this.paths.push({ points, radii });
    addTube(this.bark, points, radii, sides, color);
  }

  get triangles(): number {
    return this.bark.triangles + this.foliage.triangles + this.clumps.triangles + this.leaves.count * LEAF_TRIANGLES;
  }
}

/** Clamp to an elliptical footprint (semi-axes `rx` along x, `rz` along z) centred on (cx, cz). */
export function ellipseClamp(cx: number, cz: number, rx: number, rz: number): (p: V) => void {
  const margin = 0.995;
  return (p) => {
    const k = ((p.x - cx) / rx) ** 2 + ((p.z - cz) / rz) ** 2;
    if (k > margin * margin) {
      const s = margin / Math.sqrt(k);
      p.x = cx + (p.x - cx) * s;
      p.z = cz + (p.z - cz) * s;
    }
  };
}

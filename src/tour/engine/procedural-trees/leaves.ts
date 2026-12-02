import * as THREE from "three";

// Small real-size leaves (5-12 cm) drawn as one InstancedMesh: a tiny bent two-triangle leaf of unit length along +Z
// (width 1 along X, face normal +Y), scaled and oriented per instance. The kit only stores matrices and colours; the
// scene element turns them into the mesh.

type V = THREE.Vector3;

export const LEAF_TRIANGLES = 2;

/** Unit leaf: base at the origin, tip at z = 1 bent down, edges raised so it is folded along the midrib. */
export function createLeafGeometry(): THREE.BufferGeometry {
  const pos = [0, 0, 0, -0.5, 0.2, 0.4, 0.5, 0.2, 0.4, 0, -0.14, 1];
  const shade = [0.75, 1, 1, 1.15]; // base darker, tip lighter
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(shade.flatMap((s) => [s, s, s]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Instance matrices (16 floats each, column-major) and linear colours (3 floats each). */
export class LeafBuffer {
  readonly matrices: number[] = [];
  readonly colors: number[] = [];

  get count(): number {
    return this.colors.length / 3;
  }

  /** `axis`: base to tip; `face`: roll hint, the leaf face normal is made perpendicular to the axis. */
  add(at: V, axis: V, face: V, length: number, width: number, color: THREE.Color): void {
    const z = axis.clone().normalize();
    const y = face.clone().addScaledVector(z, -face.dot(z));
    if (y.lengthSq() < 1e-8) y.set(0, 1, 0).addScaledVector(z, -z.y);
    y.normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const m = new THREE.Matrix4().makeBasis(x.multiplyScalar(width), y.multiplyScalar(length), z.multiplyScalar(length)).setPosition(at);
    this.matrices.push(...m.elements);
    this.colors.push(color.r, color.g, color.b);
  }

  /** Applies `fn` to the translation of every instance from index `from` on (footprint clamp). */
  mapFrom(from: number, fn: (p: V) => void): void {
    const p = new THREE.Vector3();
    for (let i = from; i < this.count; i++) {
      p.set(this.matrices[16 * i + 12], this.matrices[16 * i + 13], this.matrices[16 * i + 14]);
      fn(p);
      this.matrices[16 * i + 12] = p.x;
      this.matrices[16 * i + 13] = p.y;
      this.matrices[16 * i + 14] = p.z;
    }
  }

  mesh(material: THREE.Material): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(createLeafGeometry(), material, this.count);
    mesh.instanceMatrix.set(this.matrices);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.colors), 3);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
}

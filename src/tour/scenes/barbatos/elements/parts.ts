import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { UNIT, type MaterialKey } from "@/tour/engine/materials";
import { scaleBoxUV } from "@/tour/engine/primitives";
import type { Vec3 } from "@/tour/types";

const Y = new THREE.Vector3(0, 1, 0);

/**
 * Pieza armada con varias cajas, cilindros y vigas inclinadas que se funden en UNA geometría (una sola malla o una
 * sola InstancedMesh): sillas, mesas y herrajes repetidos. Las coordenadas son locales a la pieza. `key` fija la unidad
 * de UV de las cajas (las claves sin textura la ignoran).
 */
export class PartSet {
  private readonly geos: THREE.BufferGeometry[] = [];
  constructor(private readonly key: MaterialKey) {}

  private push(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(matrix);
    this.geos.push(g);
    return this;
  }

  box(w: number, h: number, d: number, at: Vec3): this {
    const geo = new THREE.BoxGeometry(w, h, d);
    scaleBoxUV(geo, w, h, d, UNIT[this.key] ?? 1);
    return this.push(geo, new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]));
  }

  /** Viga de sección `w` × `d` del punto `a` al `b`. */
  beam(a: Vec3, b: Vec3, w: number, d: number): this {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = Math.max(dir.length(), 1e-6);
    const geo = new THREE.BoxGeometry(w, len, d);
    scaleBoxUV(geo, w, len, d, UNIT[this.key] ?? 1);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, dir.divideScalar(len)));
    m.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.push(geo, m);
  }

  /** Cilindro vertical de radio `r` y alto `h` centrado en `at`. */
  cyl(r: number, h: number, at: Vec3, segments = 12): this {
    const geo = new THREE.CylinderGeometry(r, r, h, segments);
    return this.push(geo, new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]));
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.geos, false);
    for (const g of this.geos) g.dispose();
    if (!merged) throw new Error("PartSet vacío");
    return merged;
  }
}

/**
 * Corre las UV de la malla `du`, `dv`. Las piezas angostas (un guardacanto de 6 cm, una laja de 20 cm) abarcan una
 * fracción diminuta de la textura: sin esto todas muestrean la misma esquina del tile.
 */
export function offsetUV(mesh: THREE.Mesh, du: number, dv: number): THREE.Mesh {
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
  return mesh;
}

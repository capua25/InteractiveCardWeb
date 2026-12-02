import * as THREE from "three";

// Geometría de follaje en tarjetas (quads con textura recortada por alphaTest). Cada tarjeta lleva las normales
// dobladas hacia afuera de un centro (la copa o la base de la mata): así la luz sombrea el conjunto como un
// volumen y no como planos sueltos.

const UP = new THREE.Vector3(0, 1, 0);

export type Card = {
  center: THREE.Vector3;
  normal: THREE.Vector3; // hacia dónde mira la tarjeta
  up: THREE.Vector3; // dirección "arriba" de la textura (se ortogonaliza contra `normal`)
  width: number;
  height: number;
  bendFrom: THREE.Vector3; // centro del volumen: las normales apuntan desde acá
  bend: number; // 0 = normal plana de la tarjeta, 1 = normal radial del volumen
  uv?: UvRect; // región de la textura (atlas); por defecto la textura entera
};

/** Región [u0, v0, u1, v1] de una textura atlas (v = 0 abajo). */
export type UvRect = readonly [number, number, number, number];
const FULL: UvRect = [0, 0, 1, 1];

const CORNERS = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]] as const;

/** Las 4 esquinas de una tarjeta (en el orden de sus uv: abajo-izq, abajo-der, arriba-der, arriba-izq) y su normal. */
export function cardCorners(c: Card): { corners: THREE.Vector3[]; normal: THREE.Vector3 } {
  const n = c.normal.clone().normalize();
  const up = c.up.clone().addScaledVector(n, -c.up.dot(n));
  if (up.lengthSq() < 1e-6) up.set(1, 0, 0).addScaledVector(n, -n.x); // tarjeta horizontal: cualquier eje sirve
  up.normalize();
  const right = new THREE.Vector3().crossVectors(up, n).normalize();
  const corners = CORNERS.map(([sx, sy]) => c.center.clone().addScaledVector(right, sx * c.width).addScaledVector(up, sy * c.height));
  return { corners, normal: n };
}

export class CardBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly idx: number[] = [];

  get cards(): number {
    return this.pos.length / 12;
  }

  add(c: Card): this {
    const { corners, normal: n } = cardCorners(c);
    const base = this.pos.length / 3;
    const radial = new THREE.Vector3();
    for (const [k, [, , u, w]] of CORNERS.entries()) {
      const v = corners[k];
      this.pos.push(v.x, v.y, v.z);
      radial.subVectors(v, c.bendFrom);
      if (radial.lengthSq() < 1e-8) radial.copy(n);
      radial.normalize().multiplyScalar(c.bend).addScaledVector(n, 1 - c.bend).normalize();
      this.nor.push(radial.x, radial.y, radial.z);
      const [u0, v0, u1, v1] = c.uv ?? FULL;
      this.uv.push(u0 + (u1 - u0) * u, v0 + (v1 - v0) * w);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Mata en estrella: `count` tarjetas verticales cruzadas, apoyadas en `base`, con normales hacia arriba y afuera. */
export function addStar(b: CardBuilder, base: THREE.Vector3, count: number, width: number, height: number, yaw: number, bend = 0.6, uv?: UvRect): void {
  const bendFrom = base.clone().add(new THREE.Vector3(0, -height * 0.4, 0));
  for (let i = 0; i < count; i++) {
    const a = yaw + (i / count) * Math.PI;
    const normal = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    b.add({ center: base.clone().add(new THREE.Vector3(0, height / 2, 0)), normal, up: UP, width, height, bendFrom, bend, uv });
  }
}

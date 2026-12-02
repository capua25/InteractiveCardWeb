import * as THREE from "three";
import type { QualityTier, Vec3 } from "../types";
import { UNIT, type MaterialFactory, type MaterialKey } from "./materials";

export function scaleBoxUV(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  unit: number,
): void {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0]) / unit, (uv.getY(k) * dims[f][1]) / unit);
    }
  }
}

export type BoxOpts = { rx?: number; ry?: number; noShadow?: boolean };

export type Primitives = {
  box(w: number, h: number, d: number, key: MaterialKey, at: Vec3, opts?: BoxOpts): THREE.Mesh;
  cyl(r: number, h: number, key: MaterialKey, at: Vec3, segments?: number): THREE.Mesh;
  // Pieza de sección rectangular `w` × `d` que va del punto `a` al punto `b` (patas abiertas, riostras, caños inclinados).
  beam(a: Vec3, b: Vec3, w: number, d: number, key: MaterialKey, opts?: Pick<BoxOpts, "noShadow">): THREE.Mesh;
  extrudeWall(shape: THREE.Shape, depth: number, key: MaterialKey): THREE.Mesh;
  rectHole(x0: number, y0: number, x1: number, y1: number): THREE.Path;
  frame(
    axis: "z" | "x",
    center: number,
    wallMid: number,
    y0: number,
    w: number,
    h: number,
    wallThickness: number,
    opts?: {
      door?: boolean;
      cols?: number;
      rows?: number;
      frameKey?: MaterialKey;
      glassKey?: MaterialKey;
      // Nivel de detalle: "low" (por omisión) = el marco liso de siempre; "medium" y "high" suman guarnición en ambas caras
      // del muro, travesaños más hondos y alféizar saliente; "high" suma contravidrios y, en las puertas, zócalo.
      tier?: QualityTier;
      // Alféizar saliente de cemento por la cara exterior: `side` = signo (sobre el eje normal al muro) de esa cara.
      sill?: { side: 1 | -1; key?: MaterialKey };
      // Manijas verticales en las dos caras de la puerta (medium y high).
      handles?: boolean;
    },
  ): THREE.Group;
};

export function createPrimitives(M: MaterialFactory): Primitives {
  const box: Primitives["box"] = (w, h, d, key, at, opts = {}) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    scaleBoxUV(geo, w, h, d, UNIT[key] ?? 1);
    const m = new THREE.Mesh(geo, M(key));
    m.position.set(at[0], at[1], at[2]);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.noShadow) m.userData.noShadow = true;
    return m;
  };

  const cyl: Primitives["cyl"] = (r, h, key, at, segments = 16) => {
    const geo = new THREE.CylinderGeometry(r, r, h, segments);
    const unit = UNIT[key];
    if (unit) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (uv.getX(i) * 2 * Math.PI * r) / unit, (uv.getY(i) * h) / unit);
      }
    }
    const m = new THREE.Mesh(geo, M(key));
    m.position.set(at[0], at[1], at[2]);
    return m;
  };

  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const beam: Primitives["beam"] = (a, b, w, d, key, opts = {}) => {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = Math.max(dir.length(), 1e-6);
    const geo = new THREE.BoxGeometry(w, len, d);
    scaleBoxUV(geo, w, len, d, UNIT[key] ?? 1);
    const m = new THREE.Mesh(geo, M(key));
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(Y_AXIS, dir.divideScalar(len));
    if (opts.noShadow) m.userData.noShadow = true;
    return m;
  };

  const extrudeWall: Primitives["extrudeWall"] = (shape, depth, key) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    const unit = UNIT[key] ?? 1;
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / unit, uv.getY(i) / unit);
    return new THREE.Mesh(g, M(key));
  };

  const rectHole: Primitives["rectHole"] = (x0, y0, x1, y1) => {
    const p = new THREE.Path();
    p.moveTo(x0, y0);
    p.lineTo(x0, y1);
    p.lineTo(x1, y1);
    p.lineTo(x1, y0);
    p.closePath();
    return p;
  };

  // Marco (atraviesa el muro, visible de ambos lados) + vidrio al medio.
  // axis 'z': pared en plano XY (frente/fondo); axis 'x': pared en plano ZY (hastial).
  const frame: Primitives["frame"] = (axis, c, wallMid, y0, w, h, wallThickness, opts = {}) => {
    const tier = opts.tier ?? "low";
    const rich = tier !== "low";
    const ft = 0.07;
    const fd = wallThickness + 0.06;
    const group = new THREE.Group();
    const frameKey = opts.frameKey ?? "metal";
    const glassKey = opts.glassKey ?? "glass";
    // `n` = posición sobre el eje normal al muro (por omisión, el centro del muro)
    const put = (a: number, y: number, sa: number, sy: number, key: MaterialKey = frameKey, depth = fd, n = wallMid, name?: string) => {
      const m = axis === "z" ? box(sa, sy, depth, key, [a, y, n]) : box(depth, sy, sa, key, [n, y, a]);
      if (name) m.name = name;
      group.add(m);
    };
    // cilindro vertical (bisagras) en la posición (a, n) del plano del muro
    const putCyl = (a: number, y: number, r: number, h: number, n: number, name: string, seg = 6) => {
      const m = cyl(r, h, "metal", axis === "z" ? [a, y, n] : [n, y, a], seg);
      m.name = name;
      group.add(m);
    };
    if (opts.door) group.name = "door-frame";
    const yc = y0 + h / 2;
    put(c - w / 2 + ft / 2, yc, ft, h); // jambas
    put(c + w / 2 - ft / 2, yc, ft, h);
    put(c, y0 + h - ft / 2, w, ft); // dintel
    if (!opts.door) put(c, y0 + ft / 2, w, ft); // alféizar
    // travesaños: en medium/high son más gruesos y hondos (se ven con relieve desde ambas caras)
    const mw = rich ? 0.05 : 0.04;
    const md = rich ? 0.09 : 0.06;
    if (opts.door) {
      put(c, yc, ft, h); // parante central (puerta doble)
      if (opts.rows && opts.rows > 1) {
        for (let k = 1; k < opts.rows; k++) put(c, y0 + (k * h) / opts.rows, w, mw, frameKey, md);
      } else {
        put(c, y0 + 1.0, w, 0.05, frameKey, 0.1); // barral
      }
    } else {
      const cols = opts.cols || 3;
      const rows = opts.rows || 3; // cuadrícula
      for (let k = 1; k < cols; k++) put(c - w / 2 + (k * w) / cols, yc, mw, h, frameKey, md, wallMid, "mullion");
      for (let k = 1; k < rows; k++) put(c, y0 + (k * h) / rows, w, mw, frameKey, md, wallMid, "mullion");
    }
    put(c, yc, w - 2 * ft, h - (opts.door ? ft : 2 * ft), glassKey, 0.02);
    if (!rich) return group;

    // guarnición: cuatro tablas de 5 cm alrededor del hueco, 4,5 cm más afuera que cada cara del muro
    const cw = 0.05;
    const cp = 0.045;
    const top = y0 + h;
    for (const side of [-1, 1]) {
      const n = wallMid + side * (wallThickness / 2 + cp / 2);
      const ch = h + cw + (opts.door ? 0 : cw);
      const cy = opts.door ? y0 + ch / 2 : y0 - cw + ch / 2;
      put(c - w / 2 - cw / 2, cy, cw, ch, frameKey, cp, n);
      put(c + w / 2 + cw / 2, cy, cw, ch, frameKey, cp, n);
      put(c, top + cw / 2, w + 2 * cw, cw, frameKey, cp, n);
      if (!opts.door) put(c, y0 - cw / 2, w + 2 * cw, cw, frameKey, cp, n);
    }
    // alféizar saliente por fuera (solo ventanas)
    if (opts.sill && !opts.door) {
      const proj = 0.1;
      const n = wallMid + opts.sill.side * (wallThickness / 2 + proj / 2 - 0.01);
      put(c, y0 - cw - 0.02, w + 2 * cw + 0.1, 0.04, opts.sill.key ?? "cement", proj + 0.01, n);
    }
    // manijas verticales (puertas): barra con dos soportes que la separan de la hoja
    if (opts.door && opts.handles) {
      for (const side of [-1, 1]) {
        const n = wallMid + side * (wallThickness / 2 + 0.06);
        const nPost = wallMid + side * (wallThickness / 2 + 0.03);
        for (const dx of [-1, 1]) {
          put(c + dx * 0.09, y0 + 1.0, 0.03, 0.5, "metal", 0.03, n, "handle");
          for (const dy of [-0.2, 0.2]) put(c + dx * 0.09, y0 + 1.0 + dy, 0.02, 0.02, "metal", 0.06, nPost, "handle-post");
        }
      }
    }
    if (opts.door) {
      // hojas: largueros exteriores, travesaño alto, zócalo macizo (el panel de abajo) y un montante de vidrio por hoja
      const sw = 0.05;
      const inner = w - 2 * ft;
      for (const sx of [-1, 1]) {
        put(c + sx * (w / 2 - ft - sw / 2), yc - ft / 2, sw, h - ft, frameKey, 0.07, wallMid, "stile");
        put(c + sx * (w / 4), yc, 0.03, h - ft, frameKey, 0.05, wallMid, "muntin");
      }
      put(c, y0 + h - ft - 0.03, inner, 0.06, frameKey, 0.07, wallMid, "rail");
      put(c, y0 + 0.2, inner, 0.4, frameKey, 0.06, wallMid, "panel");
      // umbral de chapa que cruza el hueco
      put(c, y0 + 0.01, w, 0.02, frameKey, wallThickness + 0.1, wallMid, "threshold");
      // 3 bisagras por hoja, vistas de ambos lados
      for (const sx of [-1, 1]) {
        for (const hy of [0.3, h / 2, h - 0.35]) {
          for (const side of [-1, 1]) putCyl(c + sx * (w / 2 - ft + 0.005), y0 + hy, 0.014, 0.11, wallMid + side * 0.04, "hinge", tier === "high" ? 8 : 6);
        }
      }
    } else {
      // ventana: hoja con perfil escalonado (el marco fijo queda más hondo que la hoja) y manija de cierre del lado interior
      const sw = 0.035;
      const sd = 0.06;
      put(c - w / 2 + ft + sw / 2, yc, sw, h - 2 * ft, frameKey, sd, wallMid, "sash");
      put(c + w / 2 - ft - sw / 2, yc, sw, h - 2 * ft, frameKey, sd, wallMid, "sash");
      put(c, y0 + h - ft - sw / 2, w - 2 * ft - 2 * sw, sw, frameKey, sd, wallMid, "sash");
      put(c, y0 + ft + sw / 2, w - 2 * ft - 2 * sw, sw, frameKey, sd, wallMid, "sash");
      const faces = opts.sill ? [-opts.sill.side] : [-1, 1]; // la manija va del lado de adentro
      for (const side of faces) {
        const nBase = wallMid + side * (sd / 2 + 0.004);
        const nLever = wallMid + side * (sd / 2 + 0.014);
        const hx = c + w / 2 - ft - sw / 2;
        put(hx, yc, 0.03, 0.09, "metal", 0.008, nBase, "window-handle");
        put(hx, yc - 0.03, 0.012, 0.07, "metal", 0.014, nLever, "window-handle");
      }
    }
    if (tier === "high") {
      // contravidrios: marco fino pegado al vidrio, en ambas caras, y zócalo de chapa en las puertas
      const bw = 0.025;
      const gw = w - 2 * ft;
      const gh = h - (opts.door ? ft : 2 * ft);
      const gy = yc;
      for (const side of [-1, 1]) {
        const n = wallMid + side * 0.03;
        put(c - gw / 2 + bw / 2, gy, bw, gh, frameKey, 0.04, n);
        put(c + gw / 2 - bw / 2, gy, bw, gh, frameKey, 0.04, n);
        put(c, gy + gh / 2 - bw / 2, gw, bw, frameKey, 0.04, n);
        if (!opts.door) put(c, gy - gh / 2 + bw / 2, gw, bw, frameKey, 0.04, n);
        if (opts.door) put(c, y0 + 0.15, gw, 0.3, frameKey, 0.03, wallMid + side * 0.045);
      }
    }
    return group;
  };

  return { box, cyl, beam, extrudeWall, rectHole, frame };
}

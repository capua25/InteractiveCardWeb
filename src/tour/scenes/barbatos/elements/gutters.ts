import * as THREE from "three";
import type { Primitives } from "@/tour/engine/primitives";
import type { QualityTier, Vec3 } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { slopePlanes } from "./slopes";

const GUTTER_R = 0.055;
const PIPE_R = 0.035;

// Canaleta semicircular de pared fina (perfil en U abierto hacia arriba) a lo largo de x, con tapas en los extremos.
function troughGeometry(length: number, tier: QualityTier): THREE.BufferGeometry {
  const n = tier === "high" ? 12 : 8;
  const t = 0.004;
  const shape = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    const x = GUTTER_R * Math.cos(a), y = GUTTER_R * Math.sin(a);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const a = Math.PI + (i / n) * Math.PI;
    shape.lineTo((GUTTER_R - t) * Math.cos(a), (GUTTER_R - t) * Math.sin(a));
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2); // la extrusión corre a lo largo de x
  return geo;
}

// Cilindro de `r` entre dos puntos cualesquiera (caños inclinados).
function pipeBetween(P: Primitives, a: Vec3, b: Vec3, r: number, name: string, seg = 8): THREE.Mesh {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const m = P.cyl(r, len, "metal", [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], seg);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len));
  m.name = name;
  return m;
}

/**
 * Bajada pluvial: boca bajo la canaleta, codo a 45° hacia el muro, caño vertical con abrazaderas y codo de pie que saca
 * el agua hacia afuera. `from` = centro de la canaleta sobre la boca, `wallZ` = z del eje del caño pegado al muro.
 */
function downpipe(P: Primitives, from: Vec3, wallZ: number, footY: number, tier: QualityTier): THREE.Group {
  const g = new THREE.Group();
  g.name = "downpipe-run";
  const [x, y, z] = from;
  const seg = tier === "high" ? 10 : 8;
  const outlet = y - GUTTER_R;
  const drop = 0.12;
  const run = Math.max(z - wallZ, 0.05);
  g.add(pipeBetween(P, [x, outlet, z], [x, outlet - drop, z], PIPE_R, "downpipe", seg)); // boca
  g.add(pipeBetween(P, [x, outlet - drop, z], [x, outlet - drop - run, wallZ], PIPE_R, "elbow-diagonal", seg)); // tramo a 45°
  const top = outlet - drop - run;
  g.add(pipeBetween(P, [x, top, wallZ], [x, footY + 0.14, wallZ], PIPE_R, "downpipe", seg));
  g.add(pipeBetween(P, [x, footY + 0.14, wallZ], [x, footY, wallZ + 0.12], PIPE_R, "elbow-diagonal", seg)); // codo de pie
  // collarines en los codos y abrazaderas con ménsula cada ~1,2 m
  for (const cy of [outlet - drop, top, footY + 0.14]) {
    const c = P.cyl(PIPE_R + 0.008, 0.03, "metal", [x, cy, cy === outlet - drop ? z : wallZ], seg);
    c.name = "elbow";
    g.add(c);
  }
  for (let cy = footY + 0.14 + 1.0; cy < top - 0.3; cy += 1.2) {
    const clamp = P.cyl(PIPE_R + 0.006, 0.025, "metal", [x, cy, wallZ], seg);
    clamp.name = "clamp";
    g.add(clamp, P.box(0.03, 0.02, 0.03, "metal", [x, cy, wallZ - PIPE_R - 0.0075], { noShadow: true }));
  }
  return g;
}

/**
 * Canaleta del alero del frente, con ménsulas (zunchos) cada ~1 m y las bajadas de los dos extremos. Va colgada de la
 * tabica del faldón +z y vive en el grupo del techo (no se ve con "Sin techo").
 */
export function eaveGutters(P: Primitives, materials: (k: "metal") => THREE.Material, l: BarbatosLayout, tier: QualityTier): THREE.Group {
  const { hx, hz, slopeLen } = l.hall;
  const { gableOverhang, eaveOverhang } = l.roof;
  const width = 2 * hx + 2 * gableOverhang;
  const length = slopeLen + 2 * eaveOverhang;
  const front = slopePlanes(l.hall)[0];
  const theta = front.rx;
  const slopeDir = new THREE.Vector3(0, -Math.sin(theta), Math.cos(theta));
  // borde del alero (arista inferior exterior de la chapa) y punto de la tabica desde donde cuelga la canaleta
  const slopeOrigin = front.center.clone().addScaledVector(front.normal, 0.12).add(new THREE.Vector3(0, 0, 0.12));
  const edge = slopeOrigin.clone().addScaledVector(slopeDir, length / 2);
  const hang = edge.clone().addScaledVector(front.normal, -0.1);
  const gz = hang.z + GUTTER_R + 0.02;
  const gy = hang.y;

  const g = new THREE.Group();
  g.name = "gutters";
  const trough = new THREE.Mesh(troughGeometry(width, tier), materials("metal"));
  trough.position.set(0, gy, gz);
  trough.name = "gutter";
  g.add(trough);
  // zunchos: dos tiras que abrazan la canaleta por delante y por abajo y se clavan en la tabica
  const hangers = Math.max(2, Math.round(width / (tier === "high" ? 0.9 : 1.2)));
  for (let i = 0; i <= hangers; i++) {
    const x = -width / 2 + 0.2 + ((width - 0.4) * i) / hangers;
    const fascia: Vec3 = [x, gy + 0.03, hang.z - 0.01];
    const under: Vec3 = [x, gy - GUTTER_R - 0.004, gz + 0.02];
    const rim: Vec3 = [x, gy + 0.01, gz + GUTTER_R + 0.004];
    for (const [a, b] of [[fascia, under], [under, rim]] as const) {
      const h = P.beam(a, b, 0.025, 0.005, "metal", { noShadow: true });
      h.name = "gutter-hanger";
      g.add(h);
    }
  }
  const wallZ = hz + 0.06;
  for (const sx of [-1, 1]) g.add(downpipe(P, [sx * (hx - 0.18), gy, gz], wallZ, 0.8, tier));
  return g;
}

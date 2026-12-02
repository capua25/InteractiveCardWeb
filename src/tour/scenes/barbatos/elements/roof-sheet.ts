import * as THREE from "three";
import type { MaterialFactory } from "@/tour/engine/materials";
import { UNIT } from "@/tour/engine/materials";
import type { Primitives } from "@/tour/engine/primitives";
import type { QualityTier } from "@/tour/types";

// Chapa acanalada (fotos 01 y 05): onda senoidal cada 25 cm, que es el período de las rayas de la textura `roof`
// (8 por tile de 2 m), con las crestas alineadas con las partes claras.
export const CORRUGATION = { pitch: 0.25, amplitude: 0.022, segmentsPerPitch: { high: 8, medium: 4 } } as const;

/** Plano de `width` (x) × `length` (z) con la onda en y; normales suaves y UV en metros / UNIT.roof. */
export function corrugatedGeometry(width: number, length: number, segmentsPerPitch: number): THREE.BufferGeometry {
  const { pitch, amplitude } = CORRUGATION;
  const nx = Math.max(1, Math.round((width / pitch) * segmentsPerPitch));
  const geo = new THREE.PlaneGeometry(width, length, nx, 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + width / 2;
    pos.setY(i, amplitude * Math.sin((2 * Math.PI * u) / pitch));
    uv.setXY(i, u / UNIT.roof!, (pos.getZ(i) + length / 2) / UNIT.roof!);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Chapa de techo centrada en el origen (cara superior en y ≈ +0.03). "low" = la losa lisa de siempre (una caja);
 * medium y high = losa fina con la chapa acanalada encima (4 u 8 tramos por onda).
 */
export function roofSheet(P: Primitives, materials: MaterialFactory, tier: QualityTier, width: number, length: number, lowThickness = 0.1): THREE.Object3D {
  if (tier === "low") return P.box(width, lowThickness, length, "roof", [0, 0, 0]);
  const g = new THREE.Group();
  g.add(P.box(width, 0.04, length, "roof", [0, -0.03, 0]));
  const sheet = new THREE.Mesh(corrugatedGeometry(width, length, CORRUGATION.segmentsPerPitch[tier]), materials("roof"));
  sheet.position.y = 0.01;
  g.add(sheet);
  return g;
}

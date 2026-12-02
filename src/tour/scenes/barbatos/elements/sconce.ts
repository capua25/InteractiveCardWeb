import * as THREE from "three";
import type { Primitives } from "@/tour/engine/primitives";
import type { QualityTier, Vec3 } from "@/tour/types";

const FACING: Record<"+z" | "-z" | "+x" | "-x", [number, number]> = {
  "+z": [0, 1],
  "-z": [0, -1],
  "+x": [1, 0],
  "-x": [-1, 0],
};

// Aplique cubo: cuerpo negro de 0.1 pegado a la pared (`at` = punto de la pared a la altura del cuerpo)
// y emisor fino debajo que mira hacia `facing` (en medium y high, también placa de montaje y emisor arriba).
export function sconce(P: Primitives, at: Vec3, facing: "+z" | "-z" | "+x" | "-x", tier: QualityTier = "low"): THREE.Group {
  const [dx, dz] = FACING[facing];
  const g = new THREE.Group();
  const off = 0.05;
  const cx = at[0] + dx * off;
  const cz = at[2] + dz * off;
  g.add(P.box(0.1, 0.1, 0.1, "metal", [cx, at[1], cz]));
  g.add(P.box(0.08, 0.02, 0.08, "sconce", [cx, at[1] - 0.06, cz], { noShadow: true }));
  if (tier !== "low") {
    // placa de montaje contra el muro y emisor superior: los apliques de las fotos 01 y 05 tiran luz hacia arriba y abajo
    g.add(P.box(dx ? 0.012 : 0.14, 0.14, dz ? 0.012 : 0.14, "metal", [at[0] + dx * 0.006, at[1], at[2] + dz * 0.006]));
    g.add(P.box(0.08, 0.02, 0.08, "sconce", [cx, at[1] + 0.06, cz], { noShadow: true }));
  }
  return g;
}

import * as THREE from "three";
import type { MaterialKey } from "@/tour/engine/materials";
import type { Primitives } from "@/tour/engine/primitives";

export type PanelHole = { u0: number; u1: number; y0: number; y1: number };

/**
 * Muro (o revestimiento) plano con huecos rectangulares: una extrusión de `thickness`.
 * axis "z": ocupa z ∈ [at, at + thickness], `span` = [x0, x1], huecos en (x, y).
 * axis "x": ocupa x ∈ [at, at + thickness], `span` = [z0, z1], huecos en (z, y).
 */
export function wallPanel(
  P: Primitives,
  key: MaterialKey,
  axis: "x" | "z",
  at: number,
  thickness: number,
  span: [number, number],
  height: number,
  holes: PanelHole[] = [],
): THREE.Mesh {
  // en el eje x el molde se gira π/2 en y, y su x local es −z del mundo (igual que gables.ts)
  const u = (a: number, b: number): [number, number] => (axis === "z" ? [a, b] : [-b, -a]);
  const shape = new THREE.Shape();
  const [s0, s1] = u(span[0], span[1]);
  shape.moveTo(s0, 0);
  shape.lineTo(s1, 0);
  shape.lineTo(s1, height);
  shape.lineTo(s0, height);
  shape.closePath();
  for (const h of holes) {
    const [h0, h1] = u(h.u0, h.u1);
    shape.holes.push(P.rectHole(h0, h.y0, h1, h.y1));
  }
  const mesh = P.extrudeWall(shape, thickness, key);
  if (axis === "z") mesh.position.z = at;
  else {
    mesh.rotation.y = Math.PI / 2;
    mesh.position.x = at;
  }
  return mesh;
}

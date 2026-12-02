import * as THREE from "three";
import type { Primitives } from "@/tour/engine/primitives";

// Espesor de la capa de bloque gris de la cara interior de los muros del salón (el resto, hasta la cara exterior, es
// revoque). Una sola extrusión no puede llevar dos acabados en sus dos caras, así que cada muro son dos extrusiones.
export const BLOCK_DEPTH = 0.12;

/**
 * Muro de espesor `thickness` con `shape`: revoque del lado exterior y bloque gris del lado interior. Extruye en +z
 * local desde 0; `blockDepth` es el espesor del bloque; `innerAt` dice en qué extremo queda la cara interior ("start" = z local 0, "end" = z local `thickness`).
 * `innerShape` = contorno de la capa de bloque si no es el mismo (los muros largos la cortan en las caras interiores de
 * los hastiales: si llegara hasta el plano exterior de un hastial, su canto de bloque quedaría coplanar con el revoque de él).
 */
export function linedWall(P: Primitives, shape: THREE.Shape, thickness: number, innerAt: "start" | "end", blockDepth = BLOCK_DEPTH, innerShape: THREE.Shape = shape): THREE.Group {
  const g = new THREE.Group();
  const outer = P.extrudeWall(shape, thickness - blockDepth, "plaster");
  const inner = P.extrudeWall(innerShape, blockDepth, "block");
  if (innerAt === "start") outer.position.z = blockDepth;
  else inner.position.z = thickness - blockDepth;
  g.add(outer, inner);
  return g;
}

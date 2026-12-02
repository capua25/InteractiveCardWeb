import * as THREE from "three";
import type { Primitives } from "@/tour/engine/primitives";

export const FLUTE = { pitch: 0.07, width: 0.05, depth: 0.015 } as const;

/**
 * Listones negros en relieve sobre una cara plana (nivel high: los listones son geometría y no solo textura).
 * `axis` "x": la cara mira a ±x y los listones se reparten en z ∈ [a0, a1]; "z": la cara mira a ±z y se reparten en x.
 * `at` = coordenada de la cara sobre su eje normal; `dir` = hacia dónde sale el relieve (+1 / −1).
 */
export function flutedStrips(P: Primitives, axis: "x" | "z", at: number, dir: 1 | -1, a0: number, a1: number, y0: number, y1: number): THREE.Group {
  const g = new THREE.Group();
  const n = Math.max(1, Math.floor((a1 - a0) / FLUTE.pitch));
  const start = a0 + (a1 - a0 - n * FLUTE.pitch) / 2 + FLUTE.pitch / 2;
  for (let i = 0; i < n; i++) {
    const a = start + i * FLUTE.pitch;
    const nrm = at + (dir * FLUTE.depth) / 2;
    g.add(
      axis === "x"
        ? P.box(FLUTE.depth, y1 - y0, FLUTE.width, "metal", [nrm, (y0 + y1) / 2, a], { noShadow: true })
        : P.box(FLUTE.width, y1 - y0, FLUTE.depth, "metal", [a, (y0 + y1) / 2, nrm], { noShadow: true }),
    );
  }
  return g;
}

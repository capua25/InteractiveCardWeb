// Presupuestos por nivel de calidad: un solo lugar, solo import type (los lee también e2e/ con Playwright).
// Medidos en T4 con el modelo terminado (Chromium + SwiftShader; ver el Log de odd/tasks/tour-detail-and-3d-trees.md) en
// las tres situaciones del recorrido (Afuera, Adentro y caminando); cada tope es el máximo medido en cualquiera de ellas
// más ~15 % de holgura, así que una regresión (más draw calls, más triángulos, una textura nueva) rompe el e2e.
// `drawCalls` y `triangles` son del frame (renderer.info.render, canvas.dataset): cuentan también la pasada de sombras,
// así que en high y medium cada triángulo de un caster se mide dos veces; low no tiene sombras. `textureMB` es la
// memoria estimada de las texturas del motor (incluye mipmaps), `data-texture-mb`.
// Máximos medidos (Afuera casi siempre): high 115 calls / 186 344 tri / 4.6 MB; medium 115 / 100 188 / 3.6; low 70 / 31 911 / 3.6.
// Con los árboles jóvenes ralos y la línea de árboles de los vecinos (T2 de odd/tasks/tour-model-geometry-and-volumetric-trees.md):
// high 115 / 167 628 / 4.6; medium 115 / 105 936 / 3.6; low 70 / 34 055 / 3.6.
// Con los árboles ez-tree (GLB, T3 de ese mismo documento; medidos con ?quality= fijo, esperando a que lleguen los GLB,
// Chromium + SwiftShader, Pixel 7 y escritorio 1280x800, Afuera / Adentro / caminando): high 121 calls / 841 636 tri,
// medium 121 / 369 674, low 74 / 78 487. Las texturas de los árboles (3 webp de 512 px, ~4 MB en GPU) no entran en
// `textureMB`, que cuenta solo las del motor.
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 140, triangles: 968_000, textureMB: 5.5 },
  medium: { drawCalls: 140, triangles: 425_000, textureMB: 4.2 },
  low: { drawCalls: 86, triangles: 90_300, textureMB: 4.2 },
};

// Parte de `triangles` que puede usar la vegetación del parque: los árboles ez-tree (GLB, ver scripts/trees y
// elements/trees/plan.ts) más las hojas sueltas de los formios; la mide vegetation.test.ts sobre la geometría (una geometría,
// sin contar la pasada de sombras). Alto > medio > bajo; el resto del presupuesto es del edificio.
// Medido: alto 354 852, medio 144 116, bajo 37 576 (+ ~15 %).
export const VEGETATION_TRIANGLES: Record<QualityTier, number> = { high: 408_000, medium: 166_000, low: 43_500 };

// Lo mismo para las lavandas del frente (todas las matas instanciadas: triángulos de una mata × cantidad), lo mide elements.test.ts.
export const LAVENDER_TRIANGLES: Record<QualityTier, number> = { high: 11_000, medium: 6_000, low: 3_200 };

// Línea de árboles de los vecinos, pegada al muro perimetral por fuera (elements/backdrop.ts, ez-tree): lo mide backdrop.test.ts.
// Medido: alto 62 172, medio 29 502, bajo 19 668 (+ ~15 %).
export const BACKDROP_TRIANGLES: Record<QualityTier, number> = { high: 71_500, medium: 34_000, low: 22_700 };

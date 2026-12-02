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
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 132, triangles: 195_000, textureMB: 5.5 },
  medium: { drawCalls: 132, triangles: 122_000, textureMB: 4.2 },
  low: { drawCalls: 81, triangles: 39_500, textureMB: 4.2 },
};

// Parte de `triangles` que puede usar la vegetación procedural del parque (corteza, hojas sueltas de fotinia y formio y
// hojas instanciadas de los árboles jóvenes, ver elements/vegetation.ts): lo mide vegetation.test.ts sobre la geometría
// (una geometría, sin contar la pasada de sombras). Alto > medio > bajo; el resto del presupuesto es del edificio.
// Medido: alto 52k (corteza 21k, hojas 27k), medio 25.5k, bajo 9.7k. Árboles jóvenes ralos, como en las fotos (el
// prototipo de copas volumétricas llegaba a 157k / 72k / 16k).
export const VEGETATION_TRIANGLES: Record<QualityTier, number> = { high: 56_000, medium: 28_000, low: 10_500 };

// Lo mismo para las lavandas del frente (todas las matas instanciadas: triángulos de una mata × cantidad), lo mide elements.test.ts.
export const LAVENDER_TRIANGLES: Record<QualityTier, number> = { high: 11_000, medium: 6_000, low: 3_200 };

// Línea de árboles maduros de los vecinos, afuera del muro perimetral (elements/backdrop.ts): lo mide backdrop.test.ts.
export const BACKDROP_TRIANGLES: Record<QualityTier, number> = { high: 22_000, medium: 15_000, low: 3_500 };

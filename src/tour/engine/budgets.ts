// Presupuestos por nivel de calidad: un solo lugar, solo import type (los lee también e2e/ con Playwright).
// Medidos en T4 con el modelo terminado (Chromium + SwiftShader; ver el Log de odd/tasks/tour-detail-and-3d-trees.md) en
// las tres situaciones del recorrido (Afuera, Adentro y caminando); cada tope es el máximo medido en cualquiera de ellas
// más ~15 % de holgura, así que una regresión (más draw calls, más triángulos, una textura nueva) rompe el e2e.
// `drawCalls` y `triangles` son del frame (renderer.info.render, canvas.dataset): cuentan también la pasada de sombras,
// así que en high y medium cada triángulo de un caster se mide dos veces; low no tiene sombras. `textureMB` es la
// memoria estimada de las texturas del motor (incluye mipmaps), `data-texture-mb`.
// Máximos medidos (Afuera casi siempre): high 115 calls / 186 344 tri / 4.6 MB; medium 115 / 100 188 / 3.6; low 70 / 31 911 / 3.6.
// Con las copas volumétricas de álamos y sauces (prototipo, T2 de odd/tasks/tour-model-geometry-and-volumetric-trees.md):
// high 115 / 313 108 / 4.6; medium 115 / 163 784 / 3.6; low 68 / 36 931 / 3.6 (+2 draw calls: masas de follaje y hojas
// instanciadas; low no lleva hojas). Los triángulos suben porque las masas y la corteza proyectan sombra (se cuentan
// dos veces en high y medium) y porque las hojas de 5-12 cm son miles de instancias.
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 132, triangles: 360_000, textureMB: 5.5 },
  medium: { drawCalls: 132, triangles: 190_000, textureMB: 4.2 },
  low: { drawCalls: 81, triangles: 40_000, textureMB: 4.2 },
};

// Parte de `triangles` que puede usar la vegetación procedural del parque (corteza, hojas sueltas, masas de follaje y hojas
// instanciadas, ver elements/vegetation.ts): lo mide vegetation.test.ts sobre la geometría (una geometría, sin contar la
// pasada de sombras). Alto > medio > bajo; el resto del presupuesto es del edificio. Medido con las copas volumétricas de
// álamos y sauces (masas de follaje + hojas de 5-12 cm): alto 157k (corteza 29k, masas 53k, hojas 70k), medio 72k, bajo 15.8k
// (antes de las copas volumétricas: 58k / 24k / 11k).
export const VEGETATION_TRIANGLES: Record<QualityTier, number> = { high: 165_000, medium: 78_000, low: 17_500 };

// Lo mismo para las lavandas del frente (todas las matas instanciadas: triángulos de una mata × cantidad), lo mide elements.test.ts.
export const LAVENDER_TRIANGLES: Record<QualityTier, number> = { high: 11_000, medium: 6_000, low: 3_200 };

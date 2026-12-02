// Presupuestos por nivel de calidad: un solo lugar, solo import type (los lee también e2e/ con Playwright).
// Medidos en T4 con el modelo terminado (Chromium + SwiftShader; ver el Log de odd/tasks/tour-detail-and-3d-trees.md) en
// las tres situaciones del recorrido (Afuera, Adentro y caminando); cada tope es el máximo medido en cualquiera de ellas
// más ~15 % de holgura, así que una regresión (más draw calls, más triángulos, una textura nueva) rompe el e2e.
// `drawCalls` y `triangles` son del frame (renderer.info.render, canvas.dataset): cuentan también la pasada de sombras,
// así que en high y medium cada triángulo de un caster se mide dos veces; low no tiene sombras. `textureMB` es la
// memoria estimada de las texturas del motor (incluye mipmaps), `data-texture-mb`.
// Máximos medidos (Afuera casi siempre): high 115 calls / 186 344 tri / 4.6 MB; medium 115 / 100 188 / 3.6; low 70 / 31 911 / 3.6.
// Tras el detalle de modelo de T1 (sillas, mesas, puertas, pérgola, lámparas, muros, zócalo; ver
// odd/tasks/tour-model-geometry-and-volumetric-trees.md), sin canaletas (ninguna foto las muestra): high 118 calls / 240 496 tri;
// medium 118 / 124 196; low 70 / 32 199 (con la vegetación de antes; la de T2 la reconcilia el coordinador). Sube high y medium
// (calls 132 -> 136, triángulos 215 000 -> 277 000 y 116 000 -> 143 000); low no se toca.
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 136, triangles: 277_000, textureMB: 5.5 },
  medium: { drawCalls: 136, triangles: 143_000, textureMB: 4.2 },
  low: { drawCalls: 81, triangles: 37_000, textureMB: 4.2 },
};

// Parte de `triangles` que puede usar la vegetación procedural del parque (bark + foliage, ver elements/vegetation.ts): lo
// mide vegetation.test.ts sobre la geometría. Alto > medio > bajo; el resto del presupuesto es del edificio.
export const VEGETATION_TRIANGLES: Record<QualityTier, number> = { high: 62_000, medium: 32_000, low: 12_000 };

// Lo mismo para las lavandas del frente (todas las matas instanciadas: triángulos de una mata × cantidad), lo mide elements.test.ts.
export const LAVENDER_TRIANGLES: Record<QualityTier, number> = { high: 11_000, medium: 6_000, low: 3_200 };

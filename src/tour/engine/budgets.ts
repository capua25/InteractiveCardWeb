// Presupuestos por nivel de calidad: un solo lugar, solo import type (los lee también e2e/ con Playwright).
// Los topes están sobre lo medido hoy (ver el Log de odd/tasks/tour-detail-and-3d-trees.md) con holgura;
// T4 los ajusta cuando el modelo nuevo esté terminado.
// T2 (vegetación 3D procedural) subió los triángulos de high/medium: el frame cuenta también la pasada de sombras, así que
// cada triángulo de un caster se mide dos veces. Medido en Afuera: high ~149k (vegetación ~58k × 2 + resto ~33k), medium ~85k.
// `drawCalls` y `triangles` son del frame de la vista Afuera (renderer.info.render, canvas.dataset);
// `textureMB` es la memoria estimada de las texturas del motor (incluye mipmaps), `data-texture-mb`.
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 150, triangles: 170_000, textureMB: 24 },
  medium: { drawCalls: 150, triangles: 100_000, textureMB: 24 },
  low: { drawCalls: 130, triangles: 70_000, textureMB: 10 },
};

// Parte de `triangles` que puede usar la vegetación procedural (bark + foliage, ver elements/vegetation.ts): lo mide
// vegetation.test.ts sobre la geometría. Alto > medio > bajo; el resto del presupuesto es del edificio.
export const VEGETATION_TRIANGLES: Record<QualityTier, number> = { high: 62_000, medium: 32_000, low: 12_000 };

// Presupuestos por nivel de calidad: un solo lugar, solo import type (los lee también e2e/ con Playwright).
// Los topes están sobre lo medido hoy (ver el Log de odd/tasks/tour-detail-and-3d-trees.md) con holgura;
// T4 los ajusta cuando el modelo nuevo esté terminado.
// `drawCalls` y `triangles` son del frame de la vista Afuera (renderer.info.render, canvas.dataset);
// `textureMB` es la memoria estimada de las texturas del motor (incluye mipmaps), `data-texture-mb`.
import type { QualityTier } from "../types";

export type TierBudget = { drawCalls: number; triangles: number; textureMB: number };

export const TIER_BUDGETS: Record<QualityTier, TierBudget> = {
  high: { drawCalls: 150, triangles: 90_000, textureMB: 24 },
  medium: { drawCalls: 150, triangles: 90_000, textureMB: 24 },
  low: { drawCalls: 130, triangles: 70_000, textureMB: 10 },
};

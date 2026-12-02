import type { Quality, QualityTier } from "../types";

// Calidad del recorrido en tres niveles. Todo lo de este archivo es puro salvo `detectQualitySelection`,
// el adaptador fino que lee navigator/window/WebGL.
//
// Elección: automática por dispositivo (decideTier). Anulable con `?quality=high|medium|low` en la URL
// (sirve para probar y para e2e); con la URL fijada no actúa la red de seguridad de FPS (engine/adaptive.ts).

export const TIERS: readonly QualityTier[] = ["high", "medium", "low"];

export type TierSettings = {
  pixelRatioCap: number; // el pixel ratio real es min(dpr, tope)
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  maxAnisotropy: number; // tope; el viewer lo cruza con el de la GPU
};

// low no lleva sombras (T4, medido): la pasada de sombras duplica draw calls y triángulos del frame (low: 109 -> 70 calls,
// 52k -> 32k triángulos al apagarla) y es lo más caro que se le puede sacar a un teléfono sin tocar la geometría.
export const TIER_SETTINGS: Record<QualityTier, TierSettings> = {
  high: { pixelRatioCap: 2, shadows: true, shadowMapSize: 2048, antialias: true, maxAnisotropy: 4 },
  medium: { pixelRatioCap: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, maxAnisotropy: 4 },
  low: { pixelRatioCap: 1, shadows: false, shadowMapSize: 512, antialias: false, maxAnisotropy: 2 },
};

export function qualityForTier(tier: QualityTier, dpr: number): Quality {
  const s = TIER_SETTINGS[tier];
  return {
    tier,
    pixelRatio: Math.min(dpr, s.pixelRatioCap),
    shadows: s.shadows,
    shadowMapSize: s.shadowMapSize,
    antialias: s.antialias,
    maxAnisotropy: s.maxAnisotropy,
  };
}

/** El nivel siguiente hacia abajo con el mismo dpr efectivo (el tope baja, nunca sube), o null si ya es el último. */
export function stepDownQuality(q: Quality): Quality | null {
  const next = TIERS[TIERS.indexOf(q.tier) + 1];
  if (!next) return null;
  // pixelRatio = min(dpr, tope alto); min(pixelRatio, tope bajo) = min(dpr, tope bajo) porque tope bajo <= tope alto.
  return qualityForTier(next, q.pixelRatio);
}

export type GpuKind = "software" | "discrete" | "integrated" | "mobile" | "apple-gpu" | "unknown";

/** Clasifica el string de WEBGL_debug_renderer_info (UNMASKED_RENDERER_WEBGL). */
export function classifyRenderer(renderer: string | null): GpuKind {
  if (!renderer) return "unknown";
  const r = renderer.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|basic render|software|\bwarp\b|mesa offscreen/.test(r)) return "software";
  if (/adreno|mali|powervr|videocore|tegra|immortalis|xclipse/.test(r)) return "mobile";
  if (/\bapple m\d|nvidia|geforce|quadro|\brtx\b|\bgtx\b|radeon (rx|pro|r[579]|\d{4})|\barc a\d/.test(r)) return "discrete";
  // Safari enmascara todo como "Apple GPU": no distingue iPhone de Mac, lo resuelve decideTier con el puntero.
  if (/^apple gpu$/.test(r.trim())) return "apple-gpu";
  if (/intel|uhd|iris|hd graphics|radeon|vega|amd/.test(r)) return "integrated";
  return "unknown";
}

export type DeviceSignals = {
  coarsePointer: boolean;
  width: number; // ancho del viewport en px
  dpr: number;
  cores: number | null; // navigator.hardwareConcurrency
  memoryGB: number | null; // navigator.deviceMemory (solo Chromium; tope 8)
  renderer: string | null; // WEBGL_debug_renderer_info
};

const MOBILE_WIDTH = 768;

/**
 * Nivel inicial según el dispositivo (tabla de reglas, en orden):
 *  1. GPU por software (SwiftShader, llvmpipe, Basic Render) -> low.
 *  2. Tope por equipo: teléfono (puntero grueso o < 768 px), GPU integrada o móvil -> medium;
 *     GPU discreta o desconocida en escritorio -> high.
 *  3. 2 núcleos o menos, o 2 GB o menos -> low.
 *  4. Tope medium con 4 núcleos o menos -> low.
 *  5. Tope high sin poder confirmar la GPU (renderer desconocido) y CPU/RAM modestas
 *     (4 núcleos o menos, o 4 GB o menos) -> medium.
 * Las APIs que faltan (null) no penalizan: solo ayudan a decidir si están.
 */
export function decideTier(s: DeviceSignals): QualityTier {
  const gpu = classifyRenderer(s.renderer);
  if (gpu === "software") return "low";
  const phone = s.coarsePointer || s.width < MOBILE_WIDTH;
  const capped = phone || gpu === "integrated" || gpu === "mobile" || (gpu === "apple-gpu" && phone);
  let tier: QualityTier = capped ? "medium" : "high";
  if ((s.cores !== null && s.cores <= 2) || (s.memoryGB !== null && s.memoryGB <= 2)) return "low";
  if (tier === "medium" && s.cores !== null && s.cores <= 4) return "low";
  if (tier === "high" && gpu === "unknown" && ((s.cores !== null && s.cores <= 4) || (s.memoryGB !== null && s.memoryGB <= 4))) tier = "medium";
  return tier;
}

/** `?quality=high|medium|low` (sin distinguir mayúsculas) -> el nivel, o null si falta o no es válido. */
export function parseQualityParam(search: string): QualityTier | null {
  const value = new URLSearchParams(search).get("quality")?.toLowerCase();
  return TIERS.find((t) => t === value) ?? null;
}

function readRenderer(): string | null {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null;
    // Liberar el contexto de prueba: los navegadores limitan cuántos hay vivos.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return renderer;
  } catch {
    return null;
  }
}

export type QualitySelection = { quality: Quality; pinned: boolean };

/** Adaptador: lee la URL, el puntero, el viewport, navigator y WebGL. `pinned` = fijado por `?quality=`. */
export function detectQualitySelection(): QualitySelection {
  const dpr = window.devicePixelRatio || 1;
  const forced = parseQualityParam(window.location.search);
  if (forced) return { quality: qualityForTier(forced, dpr), pinned: true };
  const nav = navigator as Navigator & { deviceMemory?: number };
  const tier = decideTier({
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
    width: window.innerWidth,
    dpr,
    cores: nav.hardwareConcurrency || null,
    memoryGB: nav.deviceMemory ?? null,
    renderer: readRenderer(),
  });
  return { quality: qualityForTier(tier, dpr), pinned: false };
}

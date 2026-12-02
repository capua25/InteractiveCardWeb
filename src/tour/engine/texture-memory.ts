import type { Texture } from "three";

// Memoria de GPU estimada (MB) de las texturas del motor: ancho x alto x 4 bytes, +1/3 si llevan mipmaps.
// Cuenta cada textura una vez aunque varias claves la compartan. Sin imagen (placeholders de test) suma 0.
export function estimateTextureMB(textures: Record<string, Texture>): number {
  let bytes = 0;
  for (const t of new Set(Object.values(textures))) {
    const image = t.image as { width?: number; height?: number } | null;
    const w = image?.width ?? 0;
    const h = image?.height ?? 0;
    const mips = t.generateMipmaps || (t.mipmaps?.length ?? 0) > 0;
    bytes += w * h * 4 * (mips ? 4 / 3 : 1);
  }
  return bytes / (1024 * 1024);
}

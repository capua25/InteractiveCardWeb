// Solo para tests: contexto del motor con texturas falsas (sin canvas).
import * as THREE from "three";
import { createMaterials, type MaterialFactory } from "./materials";
import { createPrimitives, type Primitives } from "./primitives";
import type { QualityTier } from "../types";
import { TEXTURE_KEYS, type Textures } from "./textures";

// `tier` por defecto "low": la geometría más liviana, que ya asumían los tests sin nivel explícito.
export function createTestEngineContext(tier: QualityTier = "low"): {
  materials: MaterialFactory;
  textures: Textures;
  primitives: Primitives;
  tier: QualityTier;
} {
  const textures = Object.fromEntries(TEXTURE_KEYS.map((k) => [k, new THREE.Texture()])) as Textures;
  const materials = createMaterials(textures, null, { roof: "#3b4f66" });
  return { materials, textures, primitives: createPrimitives(materials), tier };
}

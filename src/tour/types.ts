// Único archivo de tipos del recorrido que React puede importar: three solo como `import type`.
import type { Group, Object3D } from "three";
import type { MaterialFactory } from "./engine/materials";
import type { Primitives } from "./engine/primitives";
import type { Textures } from "./engine/textures";

export type Vec3 = readonly [number, number, number];
export type Bounds = { min: Vec3; max: Vec3 };

export type TourView = "out" | "in";

export type TourController = {
  setView(view: TourView): void;
  setRoofVisible(visible: boolean): void;
  // Cortinas de la galería: `open` = enrolladas. Sin cortinas en la escena, no hace nada.
  readonly hasCurtains: boolean;
  setCurtainsOpen(open: boolean, animate: boolean): void;
  // Mobiliario (mesas, sillas, alfombra): las piezas marcadas `userData.furniture`. Sin ellas, no hace nada.
  // Oculto, tampoco choca para quien camina; no mueve la cámara ni la persona.
  readonly hasFurniture: boolean;
  setFurnitureVisible(visible: boolean): void;
  // Primera persona: `canWalk` = la escena trae `walk`. Corte directo (el fundido es de React).
  readonly canWalk: boolean;
  setWalking(on: boolean): void;
  setWalkInput(x: number, y: number): void; // x = derecha, y = adelante; sin efecto si no se camina
  dispose(): void;
};

export type MountOptions = { onContextLost(): void };

export type TourModule = { mount(container: HTMLElement, options: MountOptions): TourController };

export type CameraView = { pos: Vec3; target: Vec3 };

// Nivel de calidad del visor, elegido por dispositivo (engine/quality.ts) y rebajable en caliente.
// Los elementos de la escena lo leen de `ctx.tier` y ramifican su geometría/texturas según el nivel.
export type QualityTier = "high" | "medium" | "low";

// Ajustes ya resueltos para un nivel y un dpr (qualityForTier): lo que consumen el visor y las luces.
export type Quality = {
  tier: QualityTier;
  pixelRatio: number;
  shadows: boolean; // false: sin shadow map (el visor no marca castShadow/receiveShadow)
  shadowMapSize: number;
  antialias: boolean;
  maxAnisotropy: number;
};

// `tier`: nivel de calidad con el que se construye la escena (siempre presente).
export type EngineContext = { materials: MaterialFactory; textures: Textures; primitives: Primitives; tier: QualityTier };

export type BuildContext<L> = EngineContext & { layout: L };

// Pieza de una escena. `group: "roof"` la cuelga del grupo que oculta "Sin techo".
export type SceneElement<L> = {
  id: string;
  group?: "root" | "roof";
  // Pieza animable por el controlador: el motor la expone en `curtains` y la excluye del merge.
  animates?: "curtains";
  build(ctx: BuildContext<L>): Object3D;
};

export type Bounds2D = { x0: number; z0: number; x1: number; z1: number };

export type Collider2D =
  | ({ kind: "box" } & Bounds2D)
  | { kind: "circle"; x: number; z: number; r: number };

export type WalkConfig = {
  spawn: { x: number; z: number; yaw: number }; // yaw 0 = mirando a -z
  eyeHeight: number;
  radius: number;
  speed: number;
  colliders: Collider2D[];
  curtainColliders: Collider2D[]; // activos solo con las cortinas bajas
  furnitureColliders: Collider2D[]; // mesas y sillas: activos solo con el mobiliario visible
  walkable: Bounds2D; // red de seguridad final (centro de la persona)
};

export type TourScene = {
  palette: { roof: string };
  build(ctx: EngineContext): { root: Group; roofGroup: Group; curtains: Object3D[] };
  lights(quality: Quality): Object3D[];
  views: Record<TourView, CameraView>;
  background: string;
  fog: { near: number; far: number };
  targetBounds: Bounds;
  walk?: WalkConfig;
};

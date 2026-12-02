import type { Quality, TourController, TourView } from "../types";
import { createFrameMonitor, type FrameMonitorOptions } from "./frame-monitor";
import { stepDownQuality } from "./quality";

export type Vec3Tuple = [number, number, number];

// Todo lo que hay que devolverle a un visor nuevo para que el usuario no note la reconstrucción.
export type ViewerSnapshot = {
  orbit: { position: Vec3Tuple; target: Vec3Tuple }; // pose aérea (si se camina, la guardada para volver)
  view: TourView;
  userMoved: boolean;
  roofVisible: boolean;
  furnitureVisible: boolean;
  curtainsOpen: boolean | null; // null = nadie las tocó
  walk: { x: number; z: number; yaw: number; pitch: number } | null; // null = no se camina
};

export type ViewerHandle = TourController & {
  snapshot(): ViewerSnapshot;
  restore(snapshot: ViewerSnapshot): void;
};

export type AdaptiveOptions = {
  /** false = nivel fijado por `?quality=`: el visor no baja solo. */
  adaptive: boolean;
  monitor?: FrameMonitorOptions;
  /** Difiere la reconstrucción fuera del render que la pidió (por defecto un timeout 0). */
  schedule?: (fn: () => void) => void;
  /** Falló reconstruir (p. ej. sin contexto WebGL): el visor viejo ya no existe. */
  onFatal(): void;
  onTierChange?(quality: Quality): void;
};

const defer = (fn: () => void) => void setTimeout(fn, 0);

/**
 * Visor con red de seguridad de rendimiento. Crea un visor con `create(quality, onFrame)`; si los frames
 * medidos son sostenidamente lentos (frame-monitor.ts) baja UN nivel: toma una foto del estado, libera el
 * visor entero (renderer, texturas, geometrías) y monta otro un nivel más bajo con la misma pose y estado.
 * Nunca sube de nivel y cada bajada exige una ventana completa nueva de frames lentos: no oscila.
 * Reconstruir entero es la única forma segura de cambiar antialias y de rehacer la geometría por nivel.
 */
export function createAdaptiveViewer(
  create: (quality: Quality, onFrame: (now: number) => void) => ViewerHandle,
  initial: Quality,
  options: AdaptiveOptions,
): TourController {
  const schedule = options.schedule ?? defer;
  const monitor = createFrameMonitor(options.monitor);
  let quality = initial;
  let disposed = false;
  let pending = false;
  let generation = 0; // los frames de un visor ya reemplazado se ignoran

  const mount = (): ViewerHandle => {
    const mine = ++generation;
    monitor.reset();
    return create(quality, (now) => {
      if (mine !== generation || !options.adaptive || pending || disposed) return;
      if (monitor.record(now) === "step-down") requestStepDown();
    });
  };

  let current = mount();

  function requestStepDown() {
    if (!stepDownQuality(quality)) return; // ya en el último nivel: nada que bajar
    pending = true;
    schedule(rebuild);
  }

  function rebuild() {
    if (disposed) return;
    const next = stepDownQuality(quality);
    pending = false;
    if (!next) return;
    const snapshot = current.snapshot();
    current.dispose();
    quality = next;
    try {
      current = mount();
      current.restore(snapshot);
    } catch {
      options.onFatal();
      return;
    }
    options.onTierChange?.(quality);
  }

  return {
    get hasCurtains() {
      return current.hasCurtains;
    },
    get hasFurniture() {
      return current.hasFurniture;
    },
    get canWalk() {
      return current.canWalk;
    },
    setView: (view) => current.setView(view),
    setRoofVisible: (visible) => current.setRoofVisible(visible),
    setCurtainsOpen: (open, animate) => current.setCurtainsOpen(open, animate),
    setFurnitureVisible: (visible) => current.setFurnitureVisible(visible),
    setWalking: (on) => current.setWalking(on),
    setWalkInput: (x, y) => current.setWalkInput(x, y),
    dispose() {
      if (disposed) return;
      disposed = true;
      current.dispose();
    },
  };
}


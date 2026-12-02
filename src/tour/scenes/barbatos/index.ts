import { assembleElements } from "../../engine/assemble";
import { createAdaptiveViewer } from "../../engine/adaptive";
import { detectQualitySelection } from "../../engine/quality";
import { createViewer } from "../../engine/viewer";
import type { MountOptions, TourController, TourScene } from "../../types";
import { ROOF_COLOR } from "./dimensions";
import { ELEMENTS } from "./elements";
import { BARBATOS_LAYOUT } from "./layout";
import { createLights } from "./lights";
import { BARBATOS_VIEWS } from "./views";
import { computeWalk } from "./walk";

export const barbatosScene: TourScene = {
  palette: { roof: ROOF_COLOR },
  build: (ctx) => assembleElements(ELEMENTS, { ...ctx, layout: BARBATOS_LAYOUT }),
  lights: (quality) => createLights(BARBATOS_LAYOUT, quality),
  views: BARBATOS_VIEWS,
  background: "#e7a77a",
  fog: { near: 70, far: 190 },
  targetBounds: BARBATOS_LAYOUT.targetBounds,
  walk: computeWalk(BARBATOS_LAYOUT),
};

export function mount(container: HTMLElement, options: MountOptions): TourController {
  // Nivel por dispositivo (o `?quality=`); sin `?quality=` el visor baja solo si los frames son lentos.
  const { quality, pinned } = detectQualitySelection();
  return createAdaptiveViewer((q, onFrame) => createViewer(container, barbatosScene, q, { ...options, onFrame }), quality, {
    adaptive: !pinned,
    onFatal: options.onContextLost,
  });
}

import { describe, expect, it, vi } from "vitest";
import type { Quality, TourController } from "../types";
import { createAdaptiveViewer, type ViewerHandle, type ViewerSnapshot } from "./adaptive";
import { qualityForTier } from "./quality";

const SNAP: ViewerSnapshot = {
  orbit: { position: [1, 2, 3], target: [0, 1, 0] },
  view: "in",
  userMoved: true,
  roofVisible: false,
  furnitureVisible: false,
  curtainsOpen: true,
  walk: { x: 4, z: 5, yaw: 0.5, pitch: 0.1 },
};

function fakeHandle(quality: Quality, onFrame: (now: number) => void) {
  const handle = {
    quality,
    onFrame,
    hasCurtains: true,
    hasFurniture: true,
    canWalk: true,
    setView: vi.fn(),
    setRoofVisible: vi.fn(),
    setCurtainsOpen: vi.fn(),
    setFurnitureVisible: vi.fn(),
    setWalking: vi.fn(),
    setWalkInput: vi.fn(),
    dispose: vi.fn(),
    snapshot: vi.fn(() => SNAP),
    restore: vi.fn(),
  };
  return handle satisfies ViewerHandle & { quality: Quality; onFrame: (now: number) => void };
}

function setup(opts: { tier?: Quality["tier"]; adaptive?: boolean; failOn?: number } = {}) {
  const handles: ReturnType<typeof fakeHandle>[] = [];
  const tasks: (() => void)[] = [];
  const onFatal = vi.fn();
  const onTierChange = vi.fn();
  const create = vi.fn((q: Quality, onFrame: (now: number) => void) => {
    if (opts.failOn === handles.length + 1) throw new Error("no context");
    const h = fakeHandle(q, onFrame);
    handles.push(h);
    return h;
  });
  const controller: TourController = createAdaptiveViewer(create, qualityForTier(opts.tier ?? "high", 2), {
    adaptive: opts.adaptive ?? true,
    schedule: (fn) => tasks.push(fn),
    onFatal,
    onTierChange,
  });
  // Frames lentos (60 ms) durante ~6 s sobre el visor actual.
  const slowFrames = (n = 100) => {
    const h = handles[handles.length - 1];
    let now = 1000 + handles.length * 1_000_000;
    h.onFrame(now);
    for (let i = 0; i < n; i++) h.onFrame((now += 60));
  };
  const flush = () => tasks.splice(0).forEach((t) => t());
  return { controller, handles, create, tasks, flush, slowFrames, onFatal, onTierChange };
}

describe("createAdaptiveViewer", () => {
  it("monta un visor con el nivel inicial y expone sus capacidades", () => {
    const { controller, handles } = setup();
    expect(handles).toHaveLength(1);
    expect(handles[0].quality.tier).toBe("high");
    expect(controller).toMatchObject({ hasCurtains: true, hasFurniture: true, canWalk: true });
  });

  it("reenvía los comandos al visor actual", () => {
    const { controller, handles } = setup();
    controller.setView("in");
    controller.setRoofVisible(false);
    controller.setCurtainsOpen(true, false);
    controller.setFurnitureVisible(false);
    controller.setWalking(true);
    controller.setWalkInput(1, 0);
    expect(handles[0].setView).toHaveBeenCalledWith("in");
    expect(handles[0].setRoofVisible).toHaveBeenCalledWith(false);
    expect(handles[0].setCurtainsOpen).toHaveBeenCalledWith(true, false);
    expect(handles[0].setFurnitureVisible).toHaveBeenCalledWith(false);
    expect(handles[0].setWalking).toHaveBeenCalledWith(true);
    expect(handles[0].setWalkInput).toHaveBeenCalledWith(1, 0);
  });

  it("FPS sostenido bajo: baja un nivel, difiere la reconstrucción y restaura el estado", () => {
    const { controller, handles, slowFrames, flush, tasks, onTierChange } = setup();
    slowFrames();
    expect(tasks).toHaveLength(1); // nunca se destruye dentro del render que lo pidió
    expect(handles).toHaveLength(1);
    flush();
    expect(handles).toHaveLength(2);
    expect(handles[0].dispose).toHaveBeenCalledTimes(1);
    expect(handles[1].quality.tier).toBe("medium");
    expect(handles[1].restore).toHaveBeenCalledWith(SNAP);
    expect(onTierChange).toHaveBeenCalledWith(expect.objectContaining({ tier: "medium" }));
    controller.setView("out");
    expect(handles[1].setView).toHaveBeenCalledWith("out");
  });

  it("baja de a un nivel por vez y se detiene en low (nunca sube)", () => {
    const { handles, slowFrames, flush, tasks } = setup();
    slowFrames();
    flush();
    slowFrames();
    flush();
    expect(handles.map((h) => h.quality.tier)).toEqual(["high", "medium", "low"]);
    slowFrames(200);
    expect(tasks).toHaveLength(0);
    expect(handles).toHaveLength(3);
  });

  it("el visor nuevo arranca con monitor limpio: no baja dos niveles seguidos con el mismo lote de frames", () => {
    const { handles, slowFrames, flush, tasks } = setup();
    slowFrames();
    flush();
    // Frames del visor viejo que llegan tarde no afectan al nuevo.
    handles[0].onFrame(5_000_000);
    expect(tasks).toHaveLength(0);
  });

  it("con nivel fijado por URL (adaptive: false) no baja nunca", () => {
    const { handles, slowFrames, tasks } = setup({ adaptive: false });
    slowFrames(300);
    expect(tasks).toHaveLength(0);
    expect(handles).toHaveLength(1);
  });

  it("si el visor nuevo no se puede crear avisa con onFatal", () => {
    const { slowFrames, flush, onFatal } = setup({ failOn: 2 });
    slowFrames();
    flush();
    expect(onFatal).toHaveBeenCalledTimes(1);
  });

  it("dispose cancela una reconstrucción pendiente y libera el visor", () => {
    const { controller, handles, slowFrames, flush } = setup();
    slowFrames();
    controller.dispose();
    flush();
    expect(handles).toHaveLength(1);
    expect(handles[0].dispose).toHaveBeenCalledTimes(1);
    controller.dispose(); // idempotente
    expect(handles[0].dispose).toHaveBeenCalledTimes(1);
  });
});

import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WalkConfig } from "../types";
import type { FrameScheduler } from "./curtains";
import { DRAG_LOOK, LOCK_LOOK, PITCH_LIMIT, createWalker } from "./walker";

function fakeFrames() {
  let time = 0;
  let nextId = 1;
  const pending = new Map<number, () => void>();
  const frames: FrameScheduler & { request: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> } = {
    request: vi.fn((cb: () => void) => {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    }),
    cancel: vi.fn((id: number) => void pending.delete(id)),
    now: () => time,
  };
  // Avanza el reloj y corre los callbacks pendientes en ese instante.
  const advanceTo = (t: number) => {
    time = t;
    for (const [id, cb] of [...pending]) {
      pending.delete(id);
      cb();
    }
  };
  return { frames, advanceTo, pending };
}

const config = (): WalkConfig => ({
  spawn: { x: 0, z: 0, yaw: 0 },
  eyeHeight: 1.65,
  radius: 0.25,
  speed: 1.4,
  colliders: [{ kind: "box", x0: -5, z0: -2.2, x1: 5, z1: -2 }],
  curtainColliders: [],
  furnitureColliders: [],
  walkable: { x0: -50, z0: -50, x1: 50, z1: 50 },
});

const setup = () => {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  const render = vi.fn();
  const f = fakeFrames();
  const walker = createWalker({ camera, canvas, config: config(), render, frames: f.frames });
  return { camera, canvas, render, walker, ...f };
};

// jsdom pone `timeStamp` con el reloj real: se fija explícito.
const at = <E extends Event>(ev: E, timeStamp = 0): E => {
  Object.defineProperty(ev, "timeStamp", { value: timeStamp });
  return ev;
};
const pointer = (type: string, init: PointerEventInit) =>
  at(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "touch", ...init }));

const setLockElement = (el: Element | null) =>
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => el });

afterEach(() => {
  setLockElement(null);
  document.body.replaceChildren();
});

describe("createWalker", () => {
  it("enter pone la cámara en el spawn a 1.65 mirando a −z y renderiza una vez sin pedir frames", () => {
    const { camera, render, walker, frames } = setup();
    expect(walker.active).toBe(false);
    walker.enter();
    expect(walker.active).toBe(true);
    expect(camera.position.x).toBe(0);
    expect(camera.position.y).toBe(1.65);
    expect(camera.position.z).toBe(0);
    expect(camera.rotation.order).toBe("YXZ");
    const dir = camera.getWorldDirection(new THREE.Vector3());
    expect(dir.x).toBeCloseTo(0, 6);
    expect(dir.y).toBeCloseTo(0, 6);
    expect(dir.z).toBeCloseTo(-1, 6);
    expect(render).toHaveBeenCalledTimes(1);
    expect(frames.request).not.toHaveBeenCalled();
  });

  it("en reposo no pide frames", () => {
    const { walker, frames } = setup();
    walker.enter();
    walker.setInput(0, 0);
    expect(frames.request).not.toHaveBeenCalled();
  });

  it("con input hay un solo frame pendiente y se corta al soltar", () => {
    const { walker, pending, advanceTo } = setup();
    walker.enter();
    walker.setInput(0, 1);
    walker.setInput(0, 1);
    expect(pending.size).toBe(1);
    advanceTo(16);
    advanceTo(32);
    expect(pending.size).toBe(1);
    walker.setInput(0, 0);
    advanceTo(48);
    expect(pending.size).toBe(0);
  });

  it("camina 1.4 m/s", () => {
    const { camera, walker, advanceTo } = setup();
    walker.enter();
    walker.setInput(0, 1);
    for (let i = 1; i <= 10; i++) advanceTo(i * 16);
    expect(camera.position.z).toBeCloseTo(-0.224, 3);
    expect(Math.abs(camera.position.z + 0.224)).toBeLessThan(1e-3);
    expect(camera.position.x).toBeCloseTo(0, 6);
  });

  it("tras un rato en reposo, el primer tick mide desde el pedido del frame", () => {
    const { camera, walker, advanceTo } = setup();
    walker.enter();
    advanceTo(5000); // reposo: sin frames pendientes, solo corre el reloj
    walker.setInput(0, 1);
    advanceTo(5016);
    expect(camera.position.z).toBeCloseTo(-0.0224, 9);
  });

  it("un frame de 2 s avanza a lo sumo 0.07", () => {
    const { camera, walker, advanceTo } = setup();
    walker.enter();
    walker.setInput(0, 1);
    advanceTo(2000);
    expect(-camera.position.z).toBeLessThanOrEqual(0.07 + 1e-9);
    expect(-camera.position.z).toBeGreaterThan(0.069);
  });

  it("recorta la magnitud del input a 1", () => {
    const { camera, walker, advanceTo } = setup();
    walker.enter();
    walker.setInput(3, 4);
    advanceTo(50);
    expect(Math.hypot(camera.position.x, camera.position.z)).toBeCloseTo(0.07, 6);
    expect(camera.position.x).toBeCloseTo(0.042, 6); // derecha = +x con yaw 0
  });

  it("no atraviesa la caja aunque insista", () => {
    const { camera, walker, advanceTo } = setup();
    walker.enter();
    walker.setInput(0, 1);
    for (let i = 1; i <= 200; i++) advanceTo(i * 16);
    expect(camera.position.z).toBeGreaterThan(-2 + 0.25 - 1e-6);
  });

  it("arrastrar gira y mirar arriba no cambia la caminata", () => {
    const { camera, canvas, walker, advanceTo } = setup();
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 100, clientY: 0 }));
    expect(camera.rotation.y).toBeCloseTo(-100 * DRAG_LOOK, 9);
    expect(camera.rotation.y).toBeCloseTo(-0.5, 9);
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 100, clientY: -1000 }));
    expect(camera.rotation.x).toBe(PITCH_LIMIT);
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 1, clientX: 100, clientY: -1000 }));
    walker.setInput(0, 1);
    for (let i = 1; i <= 10; i++) advanceTo(i * 16);
    expect(camera.position.y).toBe(1.65);
    // Adelante con yaw −0.5: (−sin yaw, −cos yaw) → +x y −z, en el plano.
    expect(camera.position.x).toBeGreaterThan(0);
    expect(camera.position.z).toBeLessThan(0);
    expect(Math.hypot(camera.position.x, camera.position.z)).toBeCloseTo(0.224, 3);
  });

  it("una segunda pointer en el canvas no mueve la mirada", () => {
    const { camera, canvas, walker } = setup();
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 2, clientX: 50, clientY: 50 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 2, clientX: 250, clientY: 250 }));
    expect(camera.rotation.y).toBe(0);
    expect(camera.rotation.x).toBe(0);
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 2, clientX: 250, clientY: 250 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 10, clientY: 0 }));
    expect(camera.rotation.y).toBeCloseTo(-10 * DRAG_LOOK, 9);
  });

  it("lostpointercapture libera la pointer: otra puede arrastrar la mirada", () => {
    const { camera, canvas, walker } = setup();
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("lostpointercapture", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 2, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 2, clientX: 10, clientY: 0 }));
    expect(camera.rotation.y).toBeCloseTo(-10 * DRAG_LOOK, 9);
  });

  it("mirar pide un solo frame y renderiza sin caminar", () => {
    const { camera, canvas, walker, render, pending, advanceTo } = setup();
    walker.enter();
    render.mockClear();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 10, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 20, clientY: 0 }));
    expect(pending.size).toBe(1);
    advanceTo(16);
    expect(render).toHaveBeenCalledTimes(1);
    expect(pending.size).toBe(0);
    expect(camera.position.z).toBe(0);
  });

  it("click de mouse pide pointer lock y con lock usa movementX", () => {
    const { camera, canvas, walker } = setup();
    const requestPointerLock = vi.fn();
    Object.assign(canvas, { requestPointerLock });
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, pointerType: "mouse", clientX: 5, clientY: 5 }));
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 1, pointerType: "mouse", clientX: 5, clientY: 5 }));
    canvas.dispatchEvent(at(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })));
    expect(requestPointerLock).toHaveBeenCalledTimes(1);
    setLockElement(canvas);
    document.dispatchEvent(at(new MouseEvent("mousemove", { movementX: 100, movementY: 0 })));
    expect(camera.rotation.y).toBeCloseTo(-100 * LOCK_LOOK, 9);
    expect(camera.rotation.y).toBeCloseTo(-0.22, 9);
  });

  it("un click tras arrastrar o de un toque no pide pointer lock", () => {
    const { canvas, walker } = setup();
    const requestPointerLock = vi.fn();
    Object.assign(canvas, { requestPointerLock });
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, pointerType: "mouse", clientX: 60, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 1, pointerType: "mouse", clientX: 60, clientY: 0 }));
    canvas.dispatchEvent(at(new MouseEvent("click", { bubbles: true })));
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 2, pointerType: "touch", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 2, pointerType: "touch", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(at(new MouseEvent("click", { bubbles: true })));
    expect(requestPointerLock).not.toHaveBeenCalled();
  });

  it("sin lock, mousemove en document no gira", () => {
    const { camera, walker } = setup();
    walker.enter();
    document.dispatchEvent(at(new MouseEvent("mousemove", { movementX: 100 })));
    expect(camera.rotation.y).toBe(0);
  });

  it("pointerlockerror no rompe: sigue el arrastre", async () => {
    const { camera, canvas, walker } = setup();
    const requestPointerLock = vi.fn(() => Promise.reject(new Error("denied")));
    Object.assign(canvas, { requestPointerLock });
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    expect(() => canvas.dispatchEvent(at(new MouseEvent("click", { bubbles: true })))).not.toThrow();
    document.dispatchEvent(at(new Event("pointerlockerror")));
    await Promise.resolve();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, pointerType: "mouse", clientX: 40, clientY: 0 }));
    expect(camera.rotation.y).toBeCloseTo(-40 * DRAG_LOOK, 9);
  });

  it("requestPointerLock que tira no rompe el click", () => {
    const { canvas, walker } = setup();
    Object.assign(canvas, {
      requestPointerLock: () => {
        throw new Error("not allowed");
      },
    });
    walker.enter();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointerup", { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0 }));
    expect(() => canvas.dispatchEvent(at(new MouseEvent("click", { bubbles: true })))).not.toThrow();
  });

  it("exit saca listeners, cancela el frame y suelta el lock", () => {
    const { camera, canvas, walker, render, pending, frames } = setup();
    const exitPointerLock = vi.fn();
    Object.assign(document, { exitPointerLock });
    walker.enter();
    walker.setInput(0, 1);
    expect(pending.size).toBe(1);
    setLockElement(canvas);
    walker.exit();
    expect(walker.active).toBe(false);
    expect(frames.cancel).toHaveBeenCalledTimes(1);
    expect(pending.size).toBe(0);
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    render.mockClear();
    canvas.dispatchEvent(pointer("pointerdown", { pointerId: 1, clientX: 0, clientY: 0 }));
    canvas.dispatchEvent(pointer("pointermove", { pointerId: 1, clientX: 100, clientY: 0 }));
    document.dispatchEvent(at(new MouseEvent("mousemove", { movementX: 100 })));
    walker.setInput(0, 1);
    expect(render).not.toHaveBeenCalled();
    expect(pending.size).toBe(0);
    expect(camera.rotation.y).toBe(0);
    Reflect.deleteProperty(document, "exitPointerLock");
  });

  it("exit no suelta un lock que no es del canvas", () => {
    const { walker } = setup();
    const exitPointerLock = vi.fn();
    Object.assign(document, { exitPointerLock });
    walker.enter();
    setLockElement(document.createElement("div"));
    walker.exit();
    expect(exitPointerLock).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, "exitPointerLock");
  });

  it("writes data-walk-pose", () => {
    const { canvas, walker, advanceTo } = setup();
    walker.enter();
    walker.setInput(0, 1);
    advanceTo(16);
    expect(canvas.dataset.walkPose).toMatch(/^-?\d+\.\d{2},-?\d+\.\d{2},-?\d+\.\d{2}$/);
    expect(canvas.dataset.walkPose).toBe("0.00,-0.02,0.00");
  });

  it("enter escribe data-walk-pose y exit lo saca", () => {
    const { canvas, walker } = setup();
    walker.enter();
    expect(canvas.dataset.walkPose).toBe("0.00,0.00,0.00");
    walker.exit();
    expect(canvas.dataset.walkPose).toBeUndefined();
  });

  it("setCurtainsBlocking suma los colliders de las cortinas y empuja afuera", () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    const canvas = document.createElement("canvas");
    const render = vi.fn();
    const f = fakeFrames();
    const cfg = { ...config(), curtainColliders: [{ kind: "box" as const, x0: -5, z0: -0.1, x1: 5, z1: 0.05 }] };
    const walker = createWalker({ camera, canvas, config: cfg, render, frames: f.frames });
    walker.enter();
    render.mockClear();
    walker.setCurtainsBlocking(true);
    // Parada dentro de la caja: el borde +z (a 0.05) está más cerca que el −z (a 0.1), sale por +z.
    expect(camera.position.z).toBeCloseTo(0.3, 9);
    expect(render).toHaveBeenCalledTimes(1);
    walker.setCurtainsBlocking(false);
    walker.setInput(0, 1);
    for (let i = 1; i <= 60; i++) f.advanceTo(i * 16);
    // Sin cortinas cruza la línea libremente.
    expect(camera.position.z).toBeLessThan(-0.5);
  });

  it("enter con las cortinas ya bajas no deja a la persona dentro de su collider", () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    const canvas = document.createElement("canvas");
    const f = fakeFrames();
    const cfg = { ...config(), curtainColliders: [{ kind: "box" as const, x0: -5, z0: -0.1, x1: 5, z1: 0.05 }] };
    const walker = createWalker({ camera, canvas, config: cfg, render: vi.fn(), frames: f.frames });
    walker.setCurtainsBlocking(true);
    walker.enter();
    expect(camera.position.z).toBeCloseTo(0.3, 9);
    expect(canvas.dataset.walkPose).toBe("0.00,0.30,0.00");
  });

  it("setFurnitureBlocking(false) saca los colliders del mobiliario y (true) los devuelve", () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    const canvas = document.createElement("canvas");
    const f = fakeFrames();
    const render = vi.fn();
    // Una mesa justo delante del spawn (a −z), más cerca que el muro.
    const cfg = { ...config(), furnitureColliders: [{ kind: "box" as const, x0: -1, z0: -1.2, x1: 1, z1: -1 }] };
    const walker = createWalker({ camera, canvas, config: cfg, render, frames: f.frames });
    walker.enter();
    const walkForward = (frames: number, from = 0) => {
      walker.setInput(0, 1);
      for (let i = 1; i <= frames; i++) f.advanceTo(from + i * 16);
      walker.setInput(0, 0);
    };
    // Amoblado (por defecto): la mesa frena antes de la línea z = −1.
    walkForward(60);
    expect(camera.position.z).toBeGreaterThan(-1);
    // Vacío: la misma ruta cruza donde estaba la mesa (el muro fijo está en z = −2).
    render.mockClear();
    walker.setFurnitureBlocking(false);
    expect(render).toHaveBeenCalledTimes(1);
    walkForward(60, 1000);
    expect(camera.position.z).toBeLessThan(-1.2);
    // De vuelta con mobiliario: quien quedó pegado a la huella sale de ella (radio 0.25 desde el borde −z).
    walker.setFurnitureBlocking(true);
    expect(camera.position.z).toBeLessThanOrEqual(-1.2 - 0.25 + 1e-6);
  });

  it("dispose sale y deja inerte al walker", () => {
    const { walker, frames, render } = setup();
    walker.enter();
    walker.dispose();
    expect(walker.active).toBe(false);
    render.mockClear();
    walker.enter();
    walker.setInput(0, 1);
    expect(walker.active).toBe(false);
    expect(render).not.toHaveBeenCalled();
    expect(frames.request).not.toHaveBeenCalled();
  });
});

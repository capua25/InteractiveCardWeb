import type * as THREE from "three";
import type { WalkConfig } from "../types";
import type { FrameScheduler } from "./curtains";
import { resolve, stepWalk, type P2, type WalkWorld } from "./walk-physics";

export const MAX_DT = 0.05;
export const PITCH_LIMIT = (65 * Math.PI) / 180;
export const DRAG_LOOK = 0.005; // rad por px arrastrado
export const LOCK_LOOK = 0.0022; // rad por px de movementX/Y con pointer lock

// Desplazamiento (px) a partir del cual un apretar-soltar de mouse es arrastre y no click.
const CLICK_SLOP = 4;

export type Walker = {
  enter(): void; // cámara al spawn, listeners del canvas, render 1 vez
  exit(): void; // saca listeners, cancela frame, exitPointerLock si el lock es del canvas
  setInput(x: number, y: number): void; // x = derecha, y = adelante; magnitud recortada a 1
  setCurtainsBlocking(blocking: boolean): void; // suma/saca curtainColliders y llama resolve
  setFurnitureBlocking(blocking: boolean): void; // ídem con furnitureColliders (por defecto bloquean)
  readonly active: boolean;
  /** Pose actual (para reconstruir el visor sin que la persona se mueva) y su restauración; sin efecto si no se camina. */
  pose(): { x: number; z: number; yaw: number; pitch: number };
  setPose(p: { x: number; z: number; yaw: number; pitch: number }): void;
  dispose(): void;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

// Primera persona sobre el plano xz. El rAF es transitorio: `kick()` pide un frame solo si no
// hay uno pendiente y el tick vuelve a pedir solo mientras haya input; en reposo, cero frames.
export function createWalker(o: {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  config: WalkConfig;
  render(): void;
  frames: FrameScheduler;
}): Walker {
  const { camera, canvas, config, render, frames } = o;
  let active = false;
  let disposed = false;
  let pos: P2 = { x: config.spawn.x, z: config.spawn.z };
  let yaw = config.spawn.yaw;
  let pitch = 0;
  let inX = 0;
  let inY = 0;
  let frameId: number | null = null;
  let last = 0;
  let curtainsBlocking = false;
  let furnitureBlocking = true;
  const buildWorld = (): WalkWorld => ({
    colliders: [
      ...config.colliders,
      ...(furnitureBlocking ? config.furnitureColliders : []),
      ...(curtainsBlocking ? config.curtainColliders : []),
    ],
    walkable: config.walkable,
    radius: config.radius,
  });
  let world: WalkWorld = buildWorld();

  let lookId: number | null = null;
  let lookType = "";
  let lookX = 0;
  let lookY = 0;
  let travel = 0;
  // Último apretar-soltar: el `click` que le sigue pide pointer lock solo si fue un mouse sin arrastre.
  let clickArmed = false;

  const locked = () => document.pointerLockElement === canvas;

  const applyCamera = () => {
    camera.position.set(pos.x, config.eyeHeight, pos.z);
    camera.rotation.set(pitch, yaw, 0);
  };
  const writePose = () => {
    canvas.dataset.walkPose = `${pos.x.toFixed(2)},${pos.z.toFixed(2)},${yaw.toFixed(2)}`;
  };
  const cancelFrame = () => {
    if (frameId !== null) frames.cancel(frameId);
    frameId = null;
  };

  const tick = () => {
    frameId = null;
    if (!active) return;
    const now = frames.now();
    const dt = Math.min(now - last, MAX_DT * 1000) / 1000;
    last = now;
    const moving = inX !== 0 || inY !== 0;
    if (moving && dt > 0) {
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      // adelante = (−sin yaw, −cos yaw); derecha = (cos yaw, −sin yaw)
      const k = config.speed * dt;
      pos = stepWalk(pos, { x: (inX * cos - inY * sin) * k, z: (-inX * sin - inY * cos) * k }, world);
    }
    applyCamera();
    render();
    writePose();
    if (moving) frameId = frames.request(tick);
  };
  const kick = () => {
    if (!active || frameId !== null) return;
    last = frames.now();
    frameId = frames.request(tick);
  };

  const look = (dYaw: number, dPitch: number) => {
    yaw += dYaw;
    pitch = clamp(pitch + dPitch, -PITCH_LIMIT, PITCH_LIMIT);
    camera.rotation.set(pitch, yaw, 0);
    kick();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (lookId !== null) return;
    lookId = e.pointerId;
    lookType = e.pointerType;
    lookX = e.clientX;
    lookY = e.clientY;
    travel = 0;
    clickArmed = false;
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Sin captura igual se gira mientras el puntero esté sobre el canvas.
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== lookId) return;
    const dx = e.clientX - lookX;
    const dy = e.clientY - lookY;
    lookX = e.clientX;
    lookY = e.clientY;
    travel += Math.abs(dx) + Math.abs(dy);
    // Con lock la mirada va por `mousemove`; acá no se suma dos veces.
    if (locked() || (dx === 0 && dy === 0)) return;
    look(-dx * DRAG_LOOK, -dy * DRAG_LOOK);
  };
  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerId !== lookId) return;
    clickArmed = e.type === "pointerup" && lookType === "mouse" && travel <= CLICK_SLOP;
    lookId = null;
  };
  const onClick = () => {
    if (!clickArmed) return;
    clickArmed = false;
    if (locked()) return;
    try {
      const r: unknown = canvas.requestPointerLock?.();
      if (r instanceof Promise) r.catch(() => {});
    } catch {
      // Sin pointer lock queda el arrastre.
    }
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!locked()) return;
    if (e.movementX === 0 && e.movementY === 0) return;
    look(-e.movementX * LOCK_LOOK, -e.movementY * LOCK_LOOK);
  };

  const listen = () => {
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerEnd);
    canvas.addEventListener("pointercancel", onPointerEnd);
    canvas.addEventListener("lostpointercapture", onPointerEnd);
    canvas.addEventListener("click", onClick);
    document.addEventListener("mousemove", onMouseMove);
  };
  const unlisten = () => {
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerEnd);
    canvas.removeEventListener("pointercancel", onPointerEnd);
    canvas.removeEventListener("lostpointercapture", onPointerEnd);
    canvas.removeEventListener("click", onClick);
    document.removeEventListener("mousemove", onMouseMove);
  };

  // Cambió qué bloquea: quien quedó dentro de una huella nueva sale de ella.
  const refreshWorld = () => {
    world = buildWorld();
    if (!active) return;
    pos = resolve(pos, world);
    applyCamera();
    render();
    writePose();
  };

  const exit = () => {
    if (!active) return;
    active = false;
    unlisten();
    cancelFrame();
    inX = 0;
    inY = 0;
    lookId = null;
    clickArmed = false;
    if (locked()) document.exitPointerLock?.();
    delete canvas.dataset.walkPose;
  };

  return {
    enter() {
      if (disposed || active) return;
      active = true;
      // Con las cortinas ya bajas el spawn puede caer dentro de su caja: se lo empuja afuera.
      pos = resolve({ x: config.spawn.x, z: config.spawn.z }, world);
      yaw = config.spawn.yaw;
      pitch = 0;
      inX = 0;
      inY = 0;
      camera.rotation.order = "YXZ";
      applyCamera();
      listen();
      render();
      writePose();
    },
    exit,
    setInput(x, y) {
      const m = Math.hypot(x, y);
      const s = m > 1 ? 1 / m : 1;
      inX = x * s;
      inY = y * s;
      if (inX !== 0 || inY !== 0) kick();
    },
    setCurtainsBlocking(blocking) {
      curtainsBlocking = blocking;
      refreshWorld();
    },
    setFurnitureBlocking(blocking) {
      furnitureBlocking = blocking;
      refreshWorld();
    },
    get active() {
      return active;
    },
    pose: () => ({ x: pos.x, z: pos.z, yaw, pitch }),
    setPose(p) {
      if (!active) return;
      pos = resolve({ x: p.x, z: p.z }, world);
      yaw = p.yaw;
      pitch = clamp(p.pitch, -PITCH_LIMIT, PITCH_LIMIT);
      applyCamera();
      render();
      writePose();
    },
    dispose() {
      exit();
      disposed = true;
    },
  };
}

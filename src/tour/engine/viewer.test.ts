import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { Quality, TourScene } from "../types";
import { TEXTURE_KEYS as KEYS, type Textures } from "./textures";
import type { ViewerSnapshot } from "./adaptive";
import { clampPan, createViewer, type ViewerDeps } from "./viewer";

const quality: Quality = { tier: "low", pixelRatio: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, maxAnisotropy: 4 };

function fakeRenderer() {
  return {
    domElement: document.createElement("canvas"),
    render: vi.fn(),
    setSize: vi.fn(),
    setPixelRatio: vi.fn(),
    dispose: vi.fn(),
    forceContextLoss: vi.fn(),
    capabilities: { getMaxAnisotropy: () => 16 },
    info: { render: { calls: 42 } },
    shadowMap: {} as Record<string, unknown>,
  };
}

let renderer: ReturnType<typeof fakeRenderer>;
let env: { texture: THREE.Texture; dispose: ReturnType<typeof vi.fn<() => void>> };
let createTextures: ReturnType<typeof vi.fn<ViewerDeps["createTextures"]>>;
let deps: Partial<ViewerDeps>;
let container: HTMLDivElement;
let rootMesh: THREE.Mesh;
let roofMesh: THREE.Mesh;
let furnitureGroup: THREE.Group;
let furnitureMesh: THREE.Mesh;
let curtainGroup: THREE.Group;
let curtainGeos: THREE.BufferGeometry[];
let curtainMats: THREE.Material[];
let frames: ViewerDeps["frames"] & { request: ReturnType<typeof vi.fn> };
let scene: TourScene & { lights: ReturnType<typeof vi.fn<TourScene["lights"]>> };
let onContextLost: ReturnType<typeof vi.fn<() => void>>;
let observer: { observe: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
let resizeCallback: ResizeObserverCallback;
// Callbacks de `frames.request` pendientes y reloj falso del motor: los frames se corren a mano.
let pendingFrames: Map<number, () => void>;
let time: number;

function runFrame(dtMs = 16) {
  time += dtMs;
  for (const [id, cb] of [...pendingFrames]) {
    pendingFrames.delete(id);
    cb();
  }
}

function setSize(el: HTMLElement, w: number, h: number) {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: w });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: h });
}

function lastRenderedCamera(): THREE.PerspectiveCamera {
  return renderer.render.mock.calls.at(-1)![1] as THREE.PerspectiveCamera;
}

beforeEach(() => {
  renderer = fakeRenderer();
  env = { texture: new THREE.Texture(), dispose: vi.fn<() => void>() };
  createTextures = vi.fn<ViewerDeps["createTextures"]>(() => Object.fromEntries(KEYS.map((k) => [k, new THREE.Texture()])) as Textures);
  pendingFrames = new Map();
  time = 0;
  let nextFrame = 1;
  frames = {
    request: vi.fn((cb: () => void) => {
      const id = nextFrame++;
      pendingFrames.set(id, cb);
      return id;
    }),
    cancel: vi.fn((id: number) => void pendingFrames.delete(id)),
    now: () => time,
  };
  curtainGeos = [new THREE.BoxGeometry(), new THREE.BoxGeometry()];
  curtainMats = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 })];
  furnitureMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  furnitureGroup = new THREE.Group();
  furnitureGroup.userData.furniture = true;
  furnitureGroup.add(furnitureMesh);
  curtainGroup = new THREE.Group();
  curtainGroup.userData.noMerge = true;
  curtainGroup.add(new THREE.Mesh(curtainGeos[0], curtainMats[0]), new THREE.Mesh(curtainGeos[1], curtainMats[1]));
  deps = {
    createRenderer: () => renderer as unknown as THREE.WebGLRenderer,
    createEnvironment: () => env,
    createTextures,
    frames,
  };
  container = document.createElement("div");
  document.body.append(container);
  rootMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  roofMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  scene = {
    palette: { roof: "#3b4f66" },
    build: () => {
      const root = new THREE.Group();
      const roofGroup = new THREE.Group();
      root.add(roofGroup, rootMesh, curtainGroup, furnitureGroup);
      roofGroup.add(roofMesh);
      return { root, roofGroup, curtains: [curtainGroup] };
    },
    lights: vi.fn<TourScene["lights"]>(() => [new THREE.HemisphereLight()]),
    views: {
      out: { pos: [19, 10, 23], target: [-1, 2.5, 0] },
      in: { pos: [-11.2, 1.75, 0], target: [-4, 1.5, 0] },
    },
    background: "#e7a77a",
    fog: { near: 60, far: 170 },
    targetBounds: { min: [-30, 0, -30], max: [30, 6, 30] },
    walk: {
      spawn: { x: 0, z: 4, yaw: 0 },
      eyeHeight: 1.65,
      radius: 0.25,
      speed: 1.4,
      colliders: [],
      curtainColliders: [{ kind: "box", x0: -5, x1: 5, z0: 3.9, z1: 4.1 }],
      furnitureColliders: [{ kind: "box", x0: -1, x1: 1, z0: 2.4, z1: 2.6 }],
      walkable: { x0: -30, z0: -30, x1: 30, z1: 30 },
    },
  };
  onContextLost = vi.fn<() => void>();
  observer = { observe: vi.fn(), disconnect: vi.fn() };
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(function (cb: ResizeObserverCallback) {
      resizeCallback = cb;
      return observer;
    }),
  );
});

afterEach(() => {
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createViewer", () => {
  it("renderiza al crear, marca draw calls y no deja un loop de requestAnimationFrame", () => {
    const raf = vi.spyOn(window, "requestAnimationFrame");
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(renderer.render).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
    const canvas = container.querySelector("canvas");
    expect(canvas?.dataset.drawCalls).toBe("42");
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas!.style.touchAction).toBe("none");
  });

  it("hasCurtains refleja los objetos de la escena", () => {
    expect(createViewer(container, scene, quality, { onContextLost, deps }).hasCurtains).toBe(true);
    const bare = { ...scene, build: () => ({ ...scene.build({} as never), curtains: [] }) };
    const c = createViewer(container, bare, quality, { onContextLost, deps });
    expect(c.hasCurtains).toBe(false);
    renderer.render.mockClear();
    c.setCurtainsOpen(false, false);
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it("setCurtainsOpen(false,false) baja las cortinas y renderiza una vez", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    expect(curtainGroup.visible).toBe(false);
    renderer.render.mockClear();
    c.setCurtainsOpen(false, false);
    expect(curtainGroup.scale.y).toBe(1);
    expect(curtainGroup.visible).toBe(true);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(frames.request).not.toHaveBeenCalled();
  });

  it("las cortinas siguen en su grupo después del merge", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(curtainGroup.children).toHaveLength(2);
    expect(curtainGroup.parent).not.toBeNull();
  });

  it("dispose libera geometrías y materiales de las cortinas (noMerge) y cancela su animación", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setCurtainsOpen(false, true);
    const spies = [...curtainGeos, ...curtainMats].map((r) => vi.spyOn(r, "dispose"));
    c.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
    expect(frames.cancel).toHaveBeenCalledWith(1);
  });

  it("aplica pixel ratio y tamaño de sombra de la calidad", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(1.5);
    expect(scene.lights).toHaveBeenCalledWith(quality);
    expect(renderer.shadowMap.enabled).toBe(true);
    // three 0.186 eliminó PCFSoftShadowMap (cae a PCF con un warning en consola).
    expect(renderer.shadowMap.type).toBe(THREE.PCFShadowMap);
  });

  it("cruza la anisotropía de la calidad con la de la GPU y genera las texturas una sola vez, con el detalle de la calidad", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(createTextures).toHaveBeenCalledTimes(1);
    expect(createTextures).toHaveBeenCalledWith(4, "low");
  });

  it("estado inicial: vista Afuera y techo visible", () => {
    setSize(container, 800, 600);
    createViewer(container, scene, quality, { onContextLost, deps });
    const cam = lastRenderedCamera();
    expect(cam.aspect).toBeCloseTo(800 / 600, 6);
    expect(cam.position.x).toBeCloseTo(19, 4);
    expect(cam.position.y).toBeCloseTo(10, 4);
    expect(cam.position.z).toBeCloseTo(23, 4);
    expect(roofMesh.parent!.visible).toBe(true);
  });

  it("setRoofVisible oculta el grupo del techo y renderiza una vez", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    renderer.render.mockClear();
    c.setRoofVisible(false);
    expect(roofMesh.parent!.visible).toBe(false);
    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it("hasFurniture es true con piezas marcadas furniture y false sin ellas", () => {
    expect(createViewer(container, scene, quality, { onContextLost, deps }).hasFurniture).toBe(true);
    furnitureGroup.userData.furniture = false;
    expect(createViewer(container, scene, quality, { onContextLost, deps }).hasFurniture).toBe(false);
  });

  it("setFurnitureVisible oculta solo lo marcado furniture, renderiza una vez y no mueve la cámara ni libera nada", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    expect(furnitureGroup.visible).toBe(true); // amoblado por defecto
    const cam = lastRenderedCamera();
    const before = cam.position.clone();
    const curtainsBefore = curtainGroup.visible;
    const geoDispose = vi.spyOn(furnitureMesh.geometry, "dispose");
    const matDispose = vi.spyOn(furnitureMesh.material as THREE.Material, "dispose");
    renderer.render.mockClear();
    c.setFurnitureVisible(false);
    expect(furnitureGroup.visible).toBe(false);
    expect(rootMesh.visible).toBe(true);
    expect(roofMesh.parent!.visible).toBe(true);
    expect(curtainGroup.visible).toBe(curtainsBefore);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(cam.position.distanceTo(before)).toBe(0);
    c.setFurnitureVisible(true);
    expect(furnitureGroup.visible).toBe(true);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    expect(geoDispose).not.toHaveBeenCalled();
    expect(matDispose).not.toHaveBeenCalled();
  });

  it("caminando, setFurnitureVisible no mueve a la persona y suelta/devuelve las colisiones", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    const canvas = container.querySelector("canvas")!;
    const pose = canvas.dataset.walkPose;
    c.setFurnitureVisible(false);
    expect(canvas.dataset.walkPose).toBe(pose);
    // spawn (0, 4) mirando a −z: la caja del mobiliario (z 2.4–2.6) ya no frena.
    c.setWalkInput(0, 1);
    for (let i = 0; i < 120; i++) runFrame(16);
    expect(Number(canvas.dataset.walkPose!.split(",")[1])).toBeLessThan(2.3);
    c.setWalkInput(0, 0);
    c.setFurnitureVisible(true);
    expect(c.canWalk).toBe(true);
  });

  it("amoblado (por defecto) el mobiliario frena a quien camina", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    const canvas = container.querySelector("canvas")!;
    c.setWalkInput(0, 1);
    for (let i = 0; i < 120; i++) runFrame(16);
    expect(Number(canvas.dataset.walkPose!.split(",")[1])).toBeGreaterThan(2.6);
  });

  it("setView('in') lleva cámara y target a la vista Adentro", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    renderer.render.mockClear();
    c.setView("in");
    expect(renderer.render).toHaveBeenCalled();
    const cam = lastRenderedCamera();
    expect(cam.position.x).toBeCloseTo(-11.2, 4);
    expect(cam.position.y).toBeCloseTo(1.75, 4);
    expect(cam.position.z).toBeCloseTo(0, 4);
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const toTarget = new THREE.Vector3(-4, 1.5, 0).sub(cam.position).normalize();
    expect(dir.dot(toTarget)).toBeCloseTo(1, 4);
  });

  it("el ResizeObserver ajusta tamaño y aspecto y renderiza", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(observer.observe).toHaveBeenCalledWith(container);
    renderer.render.mockClear();
    setSize(container, 400, 800);
    resizeCallback([], observer as unknown as ResizeObserver);
    expect(renderer.setSize).toHaveBeenCalledWith(400, 800, false);
    const cam = lastRenderedCamera();
    expect(cam.aspect).toBe(0.5);
    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it("dispose libera GPU, controles, observer y quita el canvas", () => {
    const geoDispose = vi.spyOn(rootMesh.geometry, "dispose");
    const matDispose = vi.spyOn(rootMesh.material as THREE.Material, "dispose");
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.dispose();
    expect(geoDispose).toHaveBeenCalled();
    expect(matDispose).toHaveBeenCalled();
    expect(env.dispose).toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalled();
    expect(renderer.forceContextLoss).toHaveBeenCalled();
    expect(observer.disconnect).toHaveBeenCalled();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("webglcontextlost en el canvas avisa con onContextLost", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    container.querySelector("canvas")!.dispatchEvent(new Event("webglcontextlost"));
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });

  it("después de dispose ya no escucha webglcontextlost", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    const canvas = container.querySelector("canvas")!;
    c.dispose();
    canvas.dispatchEvent(new Event("webglcontextlost"));
    expect(onContextLost).not.toHaveBeenCalled();
  });
});

describe("createViewer si el montaje tira", () => {
  it("con un paso que tira (texturas) libera el renderer, quita el canvas y re-lanza", () => {
    createTextures.mockImplementation(() => {
      throw new Error("texturas");
    });
    expect(() => createViewer(container, scene, quality, { onContextLost, deps })).toThrow("texturas");
    expect(container.querySelector("canvas")).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(env.dispose).toHaveBeenCalledTimes(1);
  });

  it("si tira el build de la escena también libera las texturas", () => {
    const textures = Object.fromEntries(KEYS.map((k) => [k, new THREE.Texture()])) as Textures;
    const texDispose = vi.spyOn(textures.stone, "dispose");
    createTextures.mockReturnValue(textures);
    scene.build = () => {
      throw new Error("build");
    };
    expect(() => createViewer(container, scene, quality, { onContextLost, deps })).toThrow("build");
    expect(container.querySelector("canvas")).toBeNull();
    expect(texDispose).toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
  });

  it("si tira después de crear controles y observer, los desconecta", () => {
    renderer.render.mockImplementation(() => {
      throw new Error("render");
    });
    expect(() => createViewer(container, scene, quality, { onContextLost, deps })).toThrow("render");
    expect(observer.disconnect).toHaveBeenCalled();
    expect(container.querySelector("canvas")).toBeNull();
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
  });

  it("sin forceContextLoss en el renderer igual limpia", () => {
    const r = renderer as Partial<ReturnType<typeof fakeRenderer>>;
    delete r.forceContextLoss;
    createTextures.mockImplementation(() => {
      throw new Error("texturas");
    });
    expect(() => createViewer(container, scene, quality, { onContextLost, deps })).toThrow("texturas");
    expect(container.querySelector("canvas")).toBeNull();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("createViewer al cambiar el aspecto", () => {
  const OUT_WIDE = [19, 10, 23];
  // Vista angosta: ×1,5 desde el target (-1, 2.5, 0).
  const OUT_NARROW = [29, 13.75, 34.5];
  const expectPos = (pos: number[]) => {
    const cam = lastRenderedCamera();
    expect(cam.position.x).toBeCloseTo(pos[0], 4);
    expect(cam.position.y).toBeCloseTo(pos[1], 4);
    expect(cam.position.z).toBeCloseTo(pos[2], 4);
  };
  const resizeTo = (w: number, h: number) => {
    setSize(container, w, h);
    resizeCallback([], observer as unknown as ResizeObserver);
  };

  it("montado en un contenedor 0×0, el primer tamaño real recalcula la vista Afuera", () => {
    setSize(container, 0, 0);
    createViewer(container, scene, quality, { onContextLost, deps });
    resizeTo(800, 600);
    expectPos(OUT_WIDE);
  });

  it("rotar el celular en Afuera sin tocar la cámara recalcula la distancia", () => {
    setSize(container, 400, 800);
    createViewer(container, scene, quality, { onContextLost, deps });
    expectPos(OUT_NARROW);
    resizeTo(800, 400);
    expectPos(OUT_WIDE);
    resizeTo(400, 800);
    expectPos(OUT_NARROW);
  });

  it("si el usuario movió la cámara, rotar no la pisa", () => {
    setSize(container, 400, 800);
    createViewer(container, scene, quality, { onContextLost, deps });
    const canvas = container.querySelector("canvas")!;
    // jsdom no tiene layout: el zoom al cursor necesita el rect del canvas.
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 800));
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, clientX: 200, clientY: 400, cancelable: true }));
    const moved = lastRenderedCamera().position.clone();
    expect(moved.distanceTo(new THREE.Vector3(...OUT_NARROW))).toBeGreaterThan(0.01);
    resizeTo(800, 400);
    expectPos(moved.toArray());
  });

  it("en Adentro rotar no cambia la pose", () => {
    setSize(container, 400, 800);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setView("in");
    resizeTo(800, 400);
    expectPos([-11.2, 1.75, 0]);
  });

  it("un resize sin cambio de aspecto no reubica la cámara", () => {
    setSize(container, 400, 800);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setView("out");
    renderer.render.mockClear();
    resizeTo(400, 800);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expectPos(OUT_NARROW);
  });
});

describe("createViewer caminando", () => {
  const OUT_WIDE = [19, 10, 23];
  const canvasOf = () => container.querySelector("canvas")!;
  const resizeTo = (w: number, h: number) => {
    setSize(container, w, h);
    resizeCallback([], observer as unknown as ResizeObserver);
  };
  // Igual que en `si el usuario movió la cámara…`: jsdom no tiene layout y el zoom al cursor necesita el rect.
  const wheel = () => {
    const canvas = canvasOf();
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, container.clientWidth, container.clientHeight));
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, clientX: 200, clientY: 200, cancelable: true }));
  };
  const pose = () => {
    const cam = lastRenderedCamera();
    return { pos: cam.position.clone(), dir: cam.getWorldDirection(new THREE.Vector3()) };
  };
  const expectSamePose = (a: ReturnType<typeof pose>, b: ReturnType<typeof pose>) => {
    for (const k of ["x", "y", "z"] as const) {
      expect(Math.abs(a.pos[k] - b.pos[k])).toBeLessThanOrEqual(1e-6);
      expect(Math.abs(a.dir[k] - b.dir[k])).toBeLessThanOrEqual(1e-6);
    }
  };
  const expectPos = (pos: number[]) => {
    const cam = lastRenderedCamera();
    expect(cam.position.x).toBeCloseTo(pos[0], 4);
    expect(cam.position.y).toBeCloseTo(pos[1], 4);
    expect(cam.position.z).toBeCloseTo(pos[2], 4);
  };

  it("canWalk refleja tourScene.walk", () => {
    expect(createViewer(container, scene, quality, { onContextLost, deps }).canWalk).toBe(true);
    const c = createViewer(container, { ...scene, walk: undefined }, quality, { onContextLost, deps });
    expect(c.canWalk).toBe(false);
    renderer.render.mockClear();
    c.setWalking(true);
    c.setWalkInput(0, 1);
    expect(renderer.render).not.toHaveBeenCalled();
    expect(frames.request).not.toHaveBeenCalled();
  });

  it("entrar lleva la cámara al spawn y la rueda ya no mueve la cámara", () => {
    setSize(container, 400, 400);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    expectPos([0, 1.65, 4]);
    expect(canvasOf().dataset.walkPose).toBe("0.00,4.00,0.00");
    const cam = lastRenderedCamera();
    renderer.render.mockClear();
    wheel();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(cam.position.toArray()).toEqual([0, 1.65, 4]);
  });

  it("salir restaura la pose exacta y la rueda vuelve a andar", () => {
    setSize(container, 400, 400);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    wheel();
    const before = pose();
    expect(before.pos.distanceTo(new THREE.Vector3(...OUT_WIDE))).toBeGreaterThan(0.01);
    c.setWalking(true);
    c.setWalking(false);
    expectSamePose(pose(), before);
    expect(canvasOf().dataset.walkPose).toBeUndefined();
    renderer.render.mockClear();
    wheel();
    expect(renderer.render).toHaveBeenCalled();
    expect(pose().pos.distanceTo(before.pos)).toBeGreaterThan(0.01);
  });

  it("caminando, un resize con cambio de aspecto no aplica Afuera", () => {
    setSize(container, 400, 800);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    renderer.render.mockClear();
    resizeTo(800, 400);
    expect(renderer.setSize).toHaveBeenLastCalledWith(800, 400, false);
    expect(lastRenderedCamera().aspect).toBe(2);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expectPos([0, 1.65, 4]);
  });

  it("salir tras rotar en Afuera sin tocar recalcula Afuera para el aspecto nuevo", () => {
    setSize(container, 400, 800);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    resizeTo(800, 400);
    c.setWalking(false);
    expectPos(OUT_WIDE);
  });

  it("salir tras rotar con la cámara movida restaura la pose exacta", () => {
    setSize(container, 400, 800);
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    wheel();
    const before = pose();
    c.setWalking(true);
    resizeTo(800, 400);
    c.setWalking(false);
    expectSamePose(pose(), before);
  });

  it("setView caminando sale del modo y va a esa vista", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    c.setView("in");
    expectPos([-11.2, 1.75, 0]);
    expect(canvasOf().dataset.walkPose).toBeUndefined();
    c.setWalkInput(0, 1);
    expect(frames.request).not.toHaveBeenCalled();
    // Los controles volvieron: la rueda mueve la cámara.
    renderer.render.mockClear();
    wheel();
    expect(renderer.render).toHaveBeenCalled();
  });

  it("sin entrada no hay rAF; con entrada uno solo que se corta al soltar", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    expect(frames.request).not.toHaveBeenCalled();
    c.setWalkInput(0, 1);
    c.setWalkInput(0.5, 1);
    expect(frames.request).toHaveBeenCalledTimes(1);
    runFrame();
    expect(frames.request).toHaveBeenCalledTimes(2);
    expect(pendingFrames.size).toBe(1);
    c.setWalkInput(0, 0);
    runFrame();
    expect(frames.request).toHaveBeenCalledTimes(2);
    expect(pendingFrames.size).toBe(0);
  });

  it("bajar cortinas con la persona sobre la línea la empuja afuera", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setWalking(true);
    c.setCurtainsOpen(false, false);
    c.setWalkInput(0, 0.01);
    runFrame();
    // Ruling F5: 0.35 exactos es un empate en punto flotante; lo que importa es salir de la caja.
    expect(Math.abs(lastRenderedCamera().position.z - 4)).toBeGreaterThanOrEqual(0.34);
  });

  it("entrar con las cortinas ya bajas no deja a la persona dentro de la caja", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    c.setCurtainsOpen(false, false);
    c.setWalking(true);
    expect(Math.abs(lastRenderedCamera().position.z - 4)).toBeGreaterThanOrEqual(0.34);
  });

  it("dispose caminando cancela el frame, suelta el lock y saca los listeners", () => {
    const c = createViewer(container, scene, quality, { onContextLost, deps });
    const canvas = canvasOf();
    const exitPointerLock = vi.fn();
    Object.defineProperty(document, "exitPointerLock", { configurable: true, value: exitPointerLock });
    Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => canvas });
    onTestFinished(() => {
      delete (document as { exitPointerLock?: unknown }).exitPointerLock;
      delete (document as { pointerLockElement?: unknown }).pointerLockElement;
    });
    c.setWalking(true);
    c.setWalkInput(0, 1);
    c.dispose();
    expect(frames.cancel).toHaveBeenCalledWith(1);
    expect(pendingFrames.size).toBe(0);
    expect(exitPointerLock).toHaveBeenCalledTimes(1);
    renderer.render.mockClear();
    const down = new PointerEvent("pointerdown", { pointerId: 1, clientX: 0, clientY: 0, pointerType: "touch" });
    const move = new PointerEvent("pointermove", { pointerId: 1, clientX: 50, clientY: 0, pointerType: "touch" });
    for (const ev of [down, move]) {
      Object.defineProperty(ev, "timeStamp", { value: 0 });
      canvas.dispatchEvent(ev);
    }
    expect(renderer.render).not.toHaveBeenCalled();
    expect(frames.request).toHaveBeenCalledTimes(1);
  });
});

// OrbitControls.update() recalcula la pose por coordenadas esféricas: igual salvo ruido de coma flotante.
function expectOrbitClose(a: ViewerSnapshot["orbit"], b: ViewerSnapshot["orbit"]) {
  for (const k of ["position", "target"] as const) a[k].forEach((v, i) => expect(v).toBeCloseTo(b[k][i], 6));
}

describe("createViewer: niveles de calidad", () => {
  it("la escena se construye con el nivel de la calidad en el contexto (ctx.tier)", () => {
    const build = vi.fn(scene.build);
    createViewer(container, { ...scene, build }, { ...quality, tier: "medium" }, { onContextLost, deps });
    expect(build).toHaveBeenCalledWith(expect.objectContaining({ tier: "medium" }));
    expect(createTextures).toHaveBeenCalledWith(4, "medium");
  });

  it("expone el nivel y la memoria de texturas estimada en el canvas", () => {
    createViewer(container, scene, { ...quality, tier: "high" }, { onContextLost, deps });
    const canvas = container.querySelector("canvas")!;
    expect(canvas.dataset.quality).toBe("high");
    expect(Number(canvas.dataset.textureMb)).toBeGreaterThanOrEqual(0);
  });

  it("sin sombras (shadows: false): shadow map apagado y ninguna malla proyecta ni recibe", () => {
    createViewer(container, scene, { ...quality, shadows: false }, { onContextLost, deps });
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(rootMesh.castShadow).toBe(false);
    expect(rootMesh.receiveShadow).toBe(false);
  });

  it("con sombras, las mallas opacas proyectan y reciben", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(rootMesh.castShadow && rootMesh.receiveShadow).toBe(true);
  });

  it("onFrame avisa cada frame dibujado con el reloj del motor", () => {
    const onFrame = vi.fn();
    const c = createViewer(container, scene, quality, { onContextLost, deps, onFrame });
    onFrame.mockClear();
    time = 777;
    c.setRoofVisible(false);
    expect(onFrame).toHaveBeenCalledWith(777);
  });

  it("snapshot refleja pose, vista, techo, mobiliario y cortinas; restore los reaplica en un visor nuevo", () => {
    const a = createViewer(container, scene, quality, { onContextLost, deps });
    a.setView("in");
    a.setRoofVisible(false);
    a.setFurnitureVisible(false);
    a.setCurtainsOpen(false, false);
    const snap = a.snapshot();
    expect(snap).toMatchObject({ view: "in", roofVisible: false, furnitureVisible: false, curtainsOpen: false, walk: null });
    snap.orbit.position.forEach((v, i) => expect(v).toBeCloseTo([-11.2, 1.75, 0][i], 6));
    a.dispose();

    const b = createViewer(container, scene, quality, { onContextLost, deps });
    b.restore(snap);
    const again = b.snapshot();
    expect(again).toMatchObject({ view: snap.view, userMoved: snap.userMoved, roofVisible: false, furnitureVisible: false, curtainsOpen: false, walk: null });
    expectOrbitClose(again.orbit, snap.orbit);
    expect(furnitureGroup.visible).toBe(false);
    expect(curtainGroup.visible).toBe(true);
  });

  it("restore reanuda la caminata en la misma pose y, al volver a aérea, a la pose aérea previa", () => {
    const a = createViewer(container, scene, quality, { onContextLost, deps });
    a.setView("in");
    a.setWalking(true);
    a.setWalkInput(0, 1);
    for (let i = 0; i < 30; i++) runFrame(16);
    a.setWalkInput(0, 0);
    const snap = a.snapshot();
    expect(snap.walk).not.toBeNull();
    const pose = container.querySelector("canvas")!.dataset.walkPose;
    a.dispose();

    const b = createViewer(container, scene, quality, { onContextLost, deps });
    b.restore(snap);
    expect(container.querySelector("canvas")!.dataset.walkPose).toBe(pose);
    expectOrbitClose(b.snapshot().orbit, snap.orbit);
    b.setWalking(false);
    expect(b.snapshot()).toMatchObject({ view: "in", walk: null });
    expectOrbitClose(b.snapshot().orbit, snap.orbit);
  });
});

describe("contenido tardío (árboles GLB)", () => {
  const withLate = (late: Promise<void>) => {
    const build = scene.build;
    scene.build = (ctx) => {
      const built = build(ctx);
      const trees = new THREE.Group();
      trees.userData.whenLoaded = late;
      built.root.add(trees);
      return built;
    };
  };
  it("dibuja una vez más cuando llegan y marca data-late-content pending -> ready", async () => {
    let done!: () => void;
    withLate(new Promise<void>((r) => (done = r)));
    createViewer(container, scene, quality, { onContextLost, deps });
    const canvas = container.querySelector("canvas")!;
    expect(canvas.dataset.lateContent).toBe("pending");
    const before = renderer.render.mock.calls.length;
    done();
    await vi.waitFor(() => expect(canvas.dataset.lateContent).toBe("ready"));
    expect(renderer.render.mock.calls.length).toBe(before + 1);
  });
  it("no dibuja si el visor ya se destruyó, y sin contenido tardío no marca nada", async () => {
    let done!: () => void;
    withLate(new Promise<void>((r) => (done = r)));
    const viewer = createViewer(container, scene, quality, { onContextLost, deps });
    const canvas = container.querySelector("canvas")!;
    viewer.dispose();
    const before = renderer.render.mock.calls.length;
    done();
    await Promise.resolve();
    await Promise.resolve();
    expect(renderer.render.mock.calls.length).toBe(before);
    expect(canvas.dataset.lateContent).toBe("pending");
  });
  it("sin contenido tardío no hay data-late-content", () => {
    createViewer(container, scene, quality, { onContextLost, deps });
    expect(container.querySelector("canvas")!.dataset.lateContent).toBeUndefined();
  });
});

describe("clampPan", () => {
  const bounds = { min: [-2, 0, -2], max: [2, 3, 2] } as const;

  it("recorta el target a la caja y corre la cámara con el mismo delta", () => {
    const target = new THREE.Vector3(10, 2.5, -5);
    const position = new THREE.Vector3(20, 5, 0);
    clampPan(target, position, bounds);
    expect(target.toArray()).toEqual([2, 2.5, -2]);
    expect(position.toArray()).toEqual([12, 5, 3]);
  });

  it("no toca nada si el target ya está dentro", () => {
    const target = new THREE.Vector3(1, 1, 1);
    const position = new THREE.Vector3(5, 5, 5);
    clampPan(target, position, bounds);
    expect(target.toArray()).toEqual([1, 1, 1]);
    expect(position.toArray()).toEqual([5, 5, 5]);
  });
});

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Bounds, MountOptions, Quality, TourScene, TourView } from "../types";
import type { ViewerHandle, ViewerSnapshot } from "./adaptive";
import { createCurtainRig, type FrameScheduler } from "./curtains";
import { clampTarget, resolveViewPose } from "./camera";
import { createMaterials } from "./materials";
import { mergeByMaterial } from "./merge";
import { createPrimitives } from "./primitives";
import { estimateTextureMB } from "./texture-memory";
import { acquireTextures, releaseTextures, type Textures } from "./textures";
import { createWalker } from "./walker";

export type ViewerDeps = {
  createRenderer(quality: Quality): THREE.WebGLRenderer;
  createEnvironment(renderer: THREE.WebGLRenderer): { texture: THREE.Texture; dispose(): void };
  createTextures(maxAnisotropy: number, tier: Quality["tier"]): Textures;
  releaseTextures(textures: Textures): void;
  frames: FrameScheduler;
};

const defaultDeps: ViewerDeps = {
  createRenderer: (quality) => new THREE.WebGLRenderer({ antialias: quality.antialias }),
  createEnvironment: (renderer) => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    room.dispose();
    return {
      texture: target.texture,
      dispose() {
        target.dispose();
        pmrem.dispose();
      },
    };
  },
  createTextures: acquireTextures,
  releaseTextures,
  frames: {
    request: (cb) => requestAnimationFrame(cb),
    cancel: (id) => cancelAnimationFrame(id),
    now: () => performance.now(),
  },
};

// Recorta el target a la caja y mueve la cámara con el mismo delta: el pan se frena sin girar.
export function clampPan(target: THREE.Vector3, position: THREE.Vector3, bounds: Bounds): void {
  const [x, y, z] = clampTarget([target.x, target.y, target.z], bounds);
  const dx = x - target.x, dy = y - target.y, dz = z - target.z;
  if (dx === 0 && dy === 0 && dz === 0) return;
  target.set(x, y, z);
  position.set(position.x + dx, position.y + dy, position.z + dz);
}

// Visor con render on demand: solo se dibuja en `change` de los controles, resize, setView,
// setRoofVisible y setCurtainsOpen (que corre un rAF solo durante la animación). Sin damping.
// `onFrame(now)` avisa cada frame dibujado (lo usa la red de seguridad de FPS, engine/adaptive.ts);
// snapshot()/restore() permiten reemplazar el visor por otro de menor calidad sin que se note.
// El canvas expone lo medido en data-*: draw-calls, triangles, quality (nivel) y texture-mb (estimado).
// Caminando, el walker toma la cámara (OrbitControls deshabilitado) y su rAF vive solo con entrada.
export function createViewer(
  container: HTMLElement,
  tourScene: TourScene,
  quality: Quality,
  options: MountOptions & { deps?: Partial<ViewerDeps>; onFrame?(now: number): void },
): ViewerHandle {
  const deps: ViewerDeps = { ...defaultDeps, ...options.deps };

  const renderer = deps.createRenderer(quality);
  const canvas = renderer.domElement;
  // Lo creado durante el montaje, para deshacerlo si un paso posterior tira.
  const undo: (() => void)[] = [
    () => {
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
    },
  ];
  try {
    return mountViewer();
  } catch (error) {
    for (const step of undo.reverse()) {
      try {
        step();
      } catch {
        // Seguir limpiando: el error que importa es el del montaje.
      }
    }
    throw error;
  }

  function mountViewer(): ViewerHandle {
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.touchAction = "none";
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.append(canvas);

    const env = deps.createEnvironment(renderer);
    undo.push(() => env.dispose());
    const textures = deps.createTextures(Math.min(quality.maxAnisotropy, renderer.capabilities.getMaxAnisotropy()), quality.tier);
    undo.push(() => {
      deps.releaseTextures(textures);
    });
    const materials = createMaterials(textures, env.texture, tourScene.palette, quality.tier);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(tourScene.background);
    scene.fog = new THREE.Fog(tourScene.background, tourScene.fog.near, tourScene.fog.far);
    const disposeScene = () =>
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        if (mesh.material) {
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            m.dispose(); // las texturas (map) son compartidas: las suelta releaseTextures
          }
        }
        if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
      });

    const { root, roofGroup, curtains } = tourScene.build({ materials, textures, primitives: createPrimitives(materials), tier: quality.tier });
    mergeByMaterial(root, roofGroup);
    mergeByMaterial(roofGroup);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!quality.shadows || !mesh.isMesh || mesh.userData.noShadow || Array.isArray(mesh.material)) return;
      if (mesh.material.opacity === 1) mesh.castShadow = mesh.receiveShadow = true;
    });
    // Piezas que "Vaciar" esconde: se piden marcadas `furniture` (las no fusionables quedan aparte).
    const furniture: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (o.userData.furniture) furniture.push(o);
    });
    scene.add(root, ...tourScene.lights(quality));
    undo.push(disposeScene);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 400);
    const controls = new OrbitControls(camera, canvas);
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.3;
    controls.maxDistance = 90;
    controls.zoomToCursor = true;

    canvas.dataset.quality = quality.tier;
    canvas.dataset.textureMb = estimateTextureMB(textures).toFixed(1);
    const render = () => {
      renderer.render(scene, camera);
      canvas.dataset.drawCalls = String(renderer.info.render.calls);
      canvas.dataset.triangles = String(renderer.info.render.triangles);
      options.onFrame?.(deps.frames.now());
    };
    const clampAndRender = () => {
      clampPan(controls.target, camera.position, tourScene.targetBounds);
      render();
    };
    // Vista pedida por última vez y si el usuario movió la cámara desde entonces.
    let currentView: TourView = "out";
    let userMoved = false;
    let ready = false; // el montaje ya hizo su setView inicial
    let curtainsOpen: boolean | null = null; // último pedido de cortinas (para snapshot)
    const onChange = () => {
      userMoved = true;
      clampAndRender();
    };
    controls.addEventListener("change", onChange);
    undo.push(() => {
      controls.removeEventListener("change", onChange);
      controls.dispose();
    });

    const onContextLost = () => options.onContextLost();
    canvas.addEventListener("webglcontextlost", onContextLost);
    undo.push(() => canvas.removeEventListener("webglcontextlost", onContextLost));

    // update() solo emite `change` si la cámara se movió: se lo silencia y se renderiza una sola vez.
    const silentUpdate = () => {
      controls.removeEventListener("change", onChange);
      controls.update();
      controls.addEventListener("change", onChange);
    };

    // Solo con `walk` en la escena; no escucha nada hasta `enter()`.
    const walker = tourScene.walk ? createWalker({ camera, canvas, config: tourScene.walk, render, frames: deps.frames }) : null;
    if (walker) undo.push(() => walker.dispose());
    // Pose aérea al entrar a caminar, para volver exactamente ahí.
    let aerial: { position: THREE.Vector3; target: THREE.Vector3; view: TourView; userMoved: boolean; aspect: number } | null = null;

    const leaveWalk = () => {
      walker?.exit();
      delete canvas.dataset.walkPose;
      controls.enabled = true;
      const saved = aerial;
      aerial = null;
      return saved;
    };

    // Salto instantáneo (también con reduced motion): sin transición de cámara.
    const setView = (view: TourView) => {
      if (aerial) leaveWalk(); // sale del modo sin restaurar la pose aérea
      const pose = resolveViewPose(tourScene.views, view, camera.aspect);
      camera.position.set(...pose.pos);
      controls.target.set(...pose.target);
      silentUpdate();
      currentView = view;
      userMoved = false;
      clampAndRender();
    };

    const setWalking = (on: boolean) => {
      if (!walker || on === (aerial !== null)) return;
      if (on) {
        aerial = { position: camera.position.clone(), target: controls.target.clone(), view: currentView, userMoved, aspect: camera.aspect };
        controls.enabled = false;
        walker.enter();
        return;
      }
      const saved = leaveWalk()!;
      // Rotó el teléfono caminando con Afuera intacto: se recalcula Afuera para el aspecto nuevo.
      if (saved.view === "out" && !saved.userMoved && saved.aspect !== camera.aspect) {
        setView("out");
        return;
      }
      camera.position.copy(saved.position);
      controls.target.copy(saved.target);
      silentUpdate();
      currentView = saved.view;
      userMoved = saved.userMoved;
      render();
    };

    const resize = () => {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      const aspect = w / h;
      const aspectChanged = aspect !== camera.aspect;
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      // Rotar el celular (o el primer tamaño real si se montó en 0×0) cambia la distancia de
      // "out" en pantallas angostas: se reaplica mientras el usuario no haya movido la cámara.
      // Caminando nunca se reencuadra: solo tamaño, aspecto y render.
      if (ready && !aerial && aspectChanged && currentView === "out" && !userMoved) setView("out");
      else render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    undo.push(() => observer.disconnect());

    resize();
    setView("out");
    ready = true;

    // Las cortinas (noMerge) siguen en sus grupos tras el merge; el rig solo corre mientras anima.
    const rig = createCurtainRig(curtains, render, deps.frames);
    undo.push(() => rig.dispose());

    let disposed = false;
    // Contenido que llega después del montaje (los árboles son GLB): cada pieza avisa con `userData.whenLoaded` y
    // el visor, que dibuja a pedido, dibuja una vez más cuando llega. `data-late-content` = pending | ready.
    const late: Promise<unknown>[] = [];
    root.traverse((o) => {
      if (o.userData.whenLoaded) late.push(o.userData.whenLoaded as Promise<unknown>);
    });
    if (late.length > 0) {
      canvas.dataset.lateContent = "pending";
      void Promise.all(late).then(() => {
        if (disposed) return;
        canvas.dataset.lateContent = "ready";
        render();
      });
    }
    const controller: ViewerHandle = {
      setView,
      hasCurtains: rig.available,
      setCurtainsOpen(open, animate) {
        curtainsOpen = open;
        rig.set(open, animate);
        // Bajas, las cortinas son pared también para quien camina.
        if (rig.available) walker?.setCurtainsBlocking(!open);
      },
      canWalk: walker !== null,
      setWalking,
      setWalkInput(x, y) {
        if (walker?.active) walker.setInput(x, y);
      },
      hasFurniture: furniture.length > 0,
      setFurnitureVisible(visible) {
        if (furniture.length === 0) return;
        for (const o of furniture) o.visible = visible;
        walker?.setFurnitureBlocking(visible);
        render();
      },
      setRoofVisible(visible) {
        roofGroup.visible = visible;
        render();
      },
      snapshot(): ViewerSnapshot {
        const orbitPosition = aerial?.position ?? camera.position;
        const orbitTarget = aerial?.target ?? controls.target;
        return {
          orbit: { position: orbitPosition.toArray(), target: orbitTarget.toArray() },
          view: aerial?.view ?? currentView,
          userMoved: aerial?.userMoved ?? userMoved,
          roofVisible: roofGroup.visible,
          furnitureVisible: furniture.length === 0 || furniture[0].visible,
          curtainsOpen,
          walk: aerial && walker ? walker.pose() : null,
        };
      },
      restore(s) {
        if (disposed) return;
        setView(s.view);
        camera.position.set(...s.orbit.position);
        controls.target.set(...s.orbit.target);
        silentUpdate();
        userMoved = s.userMoved;
        roofGroup.visible = s.roofVisible;
        if (furniture.length > 0 && !s.furnitureVisible) {
          for (const o of furniture) o.visible = false;
          walker?.setFurnitureBlocking(false);
        }
        if (s.curtainsOpen !== null) controller.setCurtainsOpen(s.curtainsOpen, false);
        if (s.walk && walker) {
          setWalking(true);
          walker.setPose(s.walk);
        } else render();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        walker?.dispose();
        rig.dispose();
        observer.disconnect();
        controls.removeEventListener("change", onChange);
        controls.dispose();
        canvas.removeEventListener("webglcontextlost", onContextLost);
        disposeScene();
        deps.releaseTextures(textures);
        env.dispose();
        renderer.dispose();
        renderer.forceContextLoss?.();
        canvas.remove();
      },
    };
    return controller;
  }
}

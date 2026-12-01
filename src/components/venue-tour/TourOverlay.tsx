"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { TourSceneId, VenueTheme } from "@/domain/venue";
import { themeToCssVars } from "@/lib/theme";
import { useShouldAnimate } from "@/lib/use-should-animate";
// Solo tipos y el registro: three llega recién con el import() dinámico de loadTourScene.
import { loadTourScene } from "@/tour/registry";
import type { TourController, TourView } from "@/tour/types";
import { hasWebGL } from "@/tour/webgl";
import { TourLoader } from "./TourLoader";
import { WalkControls, WalkHint, type WalkControlsHandle } from "./WalkControls";

// Un back() pedido por un desmontaje que todavía no corrió (ver efecto de historial).
let backPending = false;

type Status = "unsupported" | "loading" | "ready" | "error";

// Cada tramo del fundido al entrar o salir de caminar: a negro, corte, y de vuelta.
export const FADE_MS = 200;

// Un Escape que llega hasta 500 ms después de soltar el pointer lock es el mismo que lo soltó.
const LOCK_ESCAPE_MS = 500;

// En pantalla baja (teléfono en horizontal) el texto de abajo se va solo a los 4 s.
export const HINT_MS = 4000;
const SHORT_SCREEN = "(max-height: 500px)";

type TourOverlayProps = { scene: TourSceneId; venueName: string; theme: VenueTheme; onClose: () => void };

// En pantalla baja la barra va en una fila: menos relleno, pero el alto táctil de 44 px se queda.
const buttonClass =
  "min-h-11 min-w-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium [@media(max-height:500px)]:px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const toggleClass = (active: boolean) =>
  `${buttonClass} ${active ? "bg-primary text-white" : "bg-white/10 text-white hover:bg-white/20"}`;

export function TourOverlay({ scene, venueName, theme, onClose }: TourOverlayProps) {
  // Corre solo en el cliente: TourLauncher lo monta tras el toque (open arranca en false), nunca en SSR.
  const [supported] = useState(hasWebGL);
  const [status, setStatus] = useState<Status>(supported ? "loading" : "unsupported");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<TourView>("out");
  const [roofVisible, setRoofVisible] = useState(true);
  const [curtainsOpen, setCurtainsOpen] = useState(true);
  const [hasCurtains, setHasCurtains] = useState(false);
  const [furnitureVisible, setFurnitureVisible] = useState(true);
  const [hasFurniture, setHasFurniture] = useState(false);
  const [walking, setWalking] = useState(false);
  const [canWalk, setCanWalk] = useState(false);
  const [veil, setVeil] = useState<"opaque" | "clear">("clear");
  const [hiddenHint, setHiddenHint] = useState<"aerial" | "walk" | null>(null);
  const shouldAnimate = useShouldAnimate();
  const shortScreen = useSyncExternalStore(subscribeShortScreen, readShortScreen, () => false);
  const hostRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const controllerRef = useRef<TourController | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const walkControlsRef = useRef<WalkControlsHandle>(null);
  const lockReleasedAtRef = useRef<number | null>(null);
  const requestClose = useEffectEvent(onClose);

  // Caminando, el Escape que suelta el pointer lock no cierra el visor (se consume una vez).
  const escapeReleasesLock = useEffectEvent((event: KeyboardEvent) => {
    if (!walking) return false;
    if (document.pointerLockElement) return true;
    const releasedAt = lockReleasedAtRef.current;
    if (releasedAt === null || event.timeStamp - releasedAt > LOCK_ESCAPE_MS) return false;
    lockReleasedAtRef.current = null;
    return true;
  });

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  // Escape y la trampa de Tab escuchan en document: tocar el canvas deja el foco en
  // body, y desde ahí Tab tiene que volver al diálogo y no a la página de atrás.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!escapeReleasesLock(event)) requestClose();
      } else if (event.key === "Tab" && dialogRef.current) trapFocus(dialogRef.current, event);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Al fallar se desmontan Afuera/Adentro/Sin techo: si el foco estaba ahí (o fuera
  // del diálogo) quedaría en body, así que pasa a Cerrar.
  useEffect(() => {
    if (status !== "error") return;
    if (!dialogRef.current?.contains(document.activeElement)) closeRef.current?.focus();
  }, [status]);

  // Botón atrás de Android: una entrada propia en el historial; `popstate` cierra.
  // Al cerrar por otra vía se quita esa entrada con history.back().
  useEffect(() => {
    let closedByPopstate = false;
    const onPopState = () => {
      closedByPopstate = true;
      requestClose();
    };
    // StrictMode (dev) desmonta y vuelve a montar en el mismo tick: si el back() del
    // desmontaje sigue pendiente, se cancela y se reusa la entrada ya apilada. Así no
    // llega un popstate propio que cierre el visor ni queda historial desfasado
    // (Chrome resuelve el destino de back() al llamarlo, no al recorrerlo).
    if (backPending) backPending = false;
    else history.pushState({ venueTour: true }, "");
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (closedByPopstate) return;
      backPending = true;
      queueMicrotask(() => {
        if (!backPending) return;
        backPending = false;
        history.back();
      });
    };
  }, []);

  // El listener de pointerlockchange vive solo mientras se camina.
  useEffect(() => {
    if (!walking) return;
    const onLockChange = (event: Event) => {
      lockReleasedAtRef.current = document.pointerLockElement ? null : event.timeStamp;
    };
    document.addEventListener("pointerlockchange", onLockChange);
    return () => {
      document.removeEventListener("pointerlockchange", onLockChange);
      lockReleasedAtRef.current = null;
    };
  }, [walking]);

  // El reloj del texto de abajo arranca con la escena lista y de nuevo con cada cambio de texto.
  // Cada ciclo termina olvidando lo ocultado: el mismo texto que vuelve (Vista aérea antes de
  // los 4 s, Reintentar, girar a alta y de nuevo a baja) se ve otros 4 s.
  const hint = walking ? "walk" : "aerial";
  const hintCounts = shortScreen && status === "ready";
  useEffect(() => {
    if (!hintCounts) return;
    const timer = setTimeout(() => setHiddenHint(hint), HINT_MS);
    return () => {
      clearTimeout(timer);
      setHiddenHint(null);
    };
  }, [hintCounts, hint]);
  const hintHidden = hintCounts && hiddenHint === hint;

  // Cerrar a mitad del fundido: el corte no llega a un controlador ya liberado.
  useEffect(() => () => cancelFade(fadeTimerRef), []);

  // Bloqueo anidado sobre el de CardShell (ya liberado: solo se abre con el sobre abierto).
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    let controller: TourController | null = null;
    const fail = () => {
      // Un fundido pendiente no llega a un controlador liberado: vuelve a vista aérea.
      cancelFade(fadeTimerRef);
      setVeil("clear");
      setWalking(false);
      controller?.dispose();
      controller = null;
      controllerRef.current = null;
      setStatus("error");
    };
    loadTourScene(scene).then(
      (tour) => {
        // Desmontado o reintentado antes de que llegara la escena: se descarta.
        if (cancelled || !hostRef.current) return;
        try {
          controller = tour.mount(hostRef.current, {
            onContextLost: () => {
              if (!cancelled) fail();
            },
          });
        } catch {
          fail();
          return;
        }
        controllerRef.current = controller;
        setHasCurtains(controller.hasCurtains);
        setHasFurniture(controller.hasFurniture);
        setCanWalk(controller.canWalk);
        setStatus("ready");
      },
      () => {
        if (!cancelled) fail();
      },
    );
    return () => {
      cancelled = true;
      controller?.dispose();
      controllerRef.current = null;
    };
  }, [scene, supported, attempt]);

  const retry = () => {
    // Reintentar desaparece al cargar: el foco no puede quedar en un nodo que se va.
    closeRef.current?.focus();
    cancelFade(fadeTimerRef);
    setVeil("clear");
    setWalking(false);
    setView("out");
    setRoofVisible(true);
    setCurtainsOpen(true);
    setFurnitureVisible(true);
    setStatus("loading");
    setAttempt((n) => n + 1);
  };

  // Entrar o salir de caminar pasa por el velo; un toque con el fundido en curso se ignora.
  // Con reduced motion el corte es directo, sin velo.
  const switchWalk = (apply: () => void) => {
    if (fadeTimerRef.current !== null) return;
    if (!shouldAnimate) {
      apply();
      return;
    }
    setVeil("opaque");
    fadeTimerRef.current = setTimeout(() => {
      fadeTimerRef.current = null;
      apply();
      setVeil("clear");
    }, FADE_MS);
  };

  const toggleWalking = () => {
    const next = !walking;
    switchWalk(() => {
      controllerRef.current?.setWalking(next);
      setWalking(next);
    });
  };

  // Durante el fundido de Caminar/Vista aérea, Afuera y Adentro no hacen nada.
  const selectView = (next: TourView) => {
    if (fadeTimerRef.current !== null) return;
    const apply = () => {
      // Caminando, setView ya saca al motor del modo.
      controllerRef.current?.setView(next);
      setView(next);
      setWalking(false);
    };
    if (walking) switchWalk(apply);
    else apply();
  };

  const toggleRoof = () => {
    const next = !roofVisible;
    controllerRef.current?.setRoofVisible(next);
    setRoofVisible(next);
  };

  // El rig no mira prefers-reduced-motion: con reduce las cortinas saltan sin animar.
  const toggleCurtains = () => {
    const next = !curtainsOpen;
    controllerRef.current?.setCurtainsOpen(next, shouldAnimate);
    setCurtainsOpen(next);
  };

  // Mesas, sillas y alfombra; la cámara y la persona no se tocan, caminando también.
  const toggleFurniture = () => {
    const next = !furnitureVisible;
    controllerRef.current?.setFurnitureVisible(next);
    setFurnitureVisible(next);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Recorrido 3D de ${venueName}`}
      style={themeToCssVars(theme)}
      ref={dialogRef}
      className="fixed inset-0 z-[60] bg-neutral-900 text-white"
    >
      {/* El 3D ocupa todo el diálogo; la barra y el texto de abajo flotan encima. */}
      <div className="absolute inset-0">
        {supported ? (
          <div
            data-testid="tour-canvas-host"
            aria-hidden="true"
            className="absolute inset-0"
            style={{ touchAction: "none" }}
            ref={hostRef}
            // Mirar alrededor también cierra la ayuda de primera vez.
            onPointerDown={walking ? () => walkControlsRef.current?.dismissHelp() : undefined}
          />
        ) : null}
        {supported ? (
          <div
            data-testid="walk-veil"
            data-state={veil}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-black transition-opacity ${veil === "opaque" ? "opacity-100" : "opacity-0"}`}
            style={{ transitionDuration: `${FADE_MS}ms` }}
          />
        ) : null}
      </div>

      {/* Encima del loader (z-10); el joystick (z-20) se dibuja por encima de este texto. */}
      {supported ? (
        <p
          data-testid="tour-hint"
          data-state={hintHidden ? "hidden" : "shown"}
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-neutral-900/75 pt-3 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] text-center text-sm text-white/85 backdrop-blur-sm [@media(max-height:500px)]:pt-2 [@media(max-height:500px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))] ${shouldAnimate ? "transition-[opacity,visibility] duration-500" : ""} ${hintHidden ? "invisible opacity-0" : "opacity-100"}`}
        >
          {status === "ready" && walking ? <WalkHint /> : "Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos"}
        </p>
      ) : null}

      {/* Columna sin eventos: los toques pasan al canvas salvo en lo que los pide. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <div
          data-testid="tour-toolbar"
          className="pointer-events-auto relative z-10 flex flex-wrap items-center gap-2 bg-neutral-900/75 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-3 pl-[max(0.75rem,env(safe-area-inset-left))] backdrop-blur-sm [@media(max-height:500px)]:flex-nowrap [@media(max-height:500px)]:gap-1.5 [@media(max-height:500px)]:overflow-x-auto [@media(max-height:500px)]:pt-[max(0.5rem,env(safe-area-inset-top))] [@media(max-height:500px)]:pr-[max(0.5rem,env(safe-area-inset-right))] [@media(max-height:500px)]:pb-2 [@media(max-height:500px)]:pl-[max(0.5rem,env(safe-area-inset-left))]"
        >
          {status === "ready" ? (
            <>
              <button type="button" aria-pressed={!walking && view === "out"} className={toggleClass(!walking && view === "out")} onClick={() => selectView("out")}>
                Afuera
              </button>
              <button type="button" aria-pressed={!walking && view === "in"} className={toggleClass(!walking && view === "in")} onClick={() => selectView("in")}>
                Adentro
              </button>
              <button type="button" aria-pressed={!roofVisible} className={toggleClass(!roofVisible)} onClick={toggleRoof}>
                {roofVisible ? "Sin techo" : "Con techo"}
              </button>
              {hasCurtains ? (
                <button type="button" aria-pressed={!curtainsOpen} className={toggleClass(!curtainsOpen)} onClick={toggleCurtains}>
                  {curtainsOpen ? "Bajar cortinas" : "Subir cortinas"}
                </button>
              ) : null}
              {hasFurniture ? (
                <button type="button" aria-pressed={!furnitureVisible} className={toggleClass(!furnitureVisible)} onClick={toggleFurniture}>
                  {furnitureVisible ? "Vaciar" : "Amoblar"}
                </button>
              ) : null}
              {canWalk ? (
                <button type="button" aria-pressed={walking} className={toggleClass(walking)} onClick={toggleWalking}>
                  {walking ? "Vista aérea" : "Caminar"}
                </button>
              ) : null}
            </>
          ) : null}
          <button ref={closeRef} type="button" className={`${buttonClass} ml-auto bg-white/10 text-white hover:bg-white/20`} onClick={onClose}>
            Cerrar
          </button>
        </div>

        {/* Debajo de la barra: la ayuda de caminar, el aviso de girar y los estados de carga. */}
        <div className="relative flex-1">
          {status === "ready" && walking ? (
            <WalkControls ref={walkControlsRef} onInput={(x, y) => controllerRef.current?.setWalkInput(x, y)} />
          ) : null}
          {status === "loading" ? (
            <TourLoader />
          ) : null}
          {status === "unsupported" ? (
            <p className="absolute inset-0 flex items-center justify-center px-6 text-center">
              Tu dispositivo no puede mostrar el recorrido 3D
            </p>
          ) : null}
          {status === "error" ? (
            <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <p>No se pudo cargar el recorrido 3D</p>
              <button type="button" className={`${buttonClass} bg-primary text-white`} onClick={retry}>
                Reintentar
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function readShortScreen(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(SHORT_SCREEN).matches;
}

// Sin matchMedia la pantalla cuenta como alta: el texto de abajo no se oculta.
function subscribeShortScreen(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const list = window.matchMedia(SHORT_SCREEN);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

function cancelFade(timerRef: { current: ReturnType<typeof setTimeout> | null }) {
  if (timerRef.current === null) return;
  clearTimeout(timerRef.current);
  timerRef.current = null;
}

// Tab y Shift+Tab ciclan entre los botones habilitados del diálogo; con el foco
// fuera de ellos, Tab va al primero y Shift+Tab al último.
function trapFocus(dialog: HTMLElement, event: KeyboardEvent) {
  const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>("button:not([disabled])"));
  if (buttons.length === 0) return;
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  const current = document.activeElement;
  const inside = buttons.some((button) => button === current);
  if (event.shiftKey && (current === first || !inside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (current === last || !inside)) {
    event.preventDefault();
    first.focus();
  }
}

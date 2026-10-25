import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Joystick } from "./Joystick";
import { useWalkEnvironment } from "./use-walk-environment";
import { markWalkHelpSeen, shouldShowWalkHelp } from "./walk-help";

// La ayuda de primera vez se va sola a los 4 s.
export const HELP_MS = 4000;

const TOUCH_HELP = "Mové el círculo para caminar y arrastrá para mirar";
const MOUSE_HELP = "Caminá con W A S D. Hacé clic y mové el mouse para mirar";
const TOUCH_HINT = "Mover: joystick · Mirar: arrastrá";
const MOUSE_HINT = "Mover: WASD · Mirar: clic y mouse";

type Direction = "forward" | "back" | "left" | "right";
const KEYS: Record<string, Direction> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

export type WalkControlsHandle = { dismissHelp(): void };

type WalkControlsProps = { onInput: (x: number, y: number) => void; ref?: Ref<WalkControlsHandle> };

/** Montado solo caminando, debajo de la barra (contenedor posicionado y sin eventos de puntero). */
export function WalkControls({ onInput, ref }: WalkControlsProps) {
  const { coarse, mouse, phonePortrait } = useWalkEnvironment();
  const [help, setHelp] = useState(shouldShowWalkHelp);
  const onInputRef = useRef(onInput);
  const keys = useRef(new Set<Direction>());
  const joystick = useRef({ x: 0, y: 0 });
  const sent = useRef({ x: 0, y: 0 });
  const blocked = useRef(phonePortrait);

  useEffect(() => {
    onInputRef.current = onInput;
  }, [onInput]);

  const helpOpen = useRef(help);
  const dismissHelp = useCallback(() => {
    if (!helpOpen.current) return;
    helpOpen.current = false;
    markWalkHelpSeen();
    setHelp(false);
  }, []);

  useImperativeHandle(ref, () => ({ dismissHelp }), [dismissHelp]);

  // Joystick + teclado, recortado a magnitud 1; con el aviso de girar, siempre cero.
  const update = useCallback(() => {
    let x = 0;
    let y = 0;
    if (!blocked.current) {
      const held = keys.current;
      x = joystick.current.x + (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
      y = joystick.current.y + (held.has("forward") ? 1 : 0) - (held.has("back") ? 1 : 0);
      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }
    }
    if (x === sent.current.x && y === sent.current.y) return;
    sent.current = { x, y };
    onInputRef.current(x, y);
    if (x !== 0 || y !== 0) dismissHelp();
  }, [dismissHelp]);

  const onJoystick = useCallback(
    (x: number, y: number) => {
      joystick.current = { x, y };
      update();
    },
    [update],
  );

  // El joystick se desmonta al aparecer el aviso: su cero llega igual, pero el aviso bloquea todo.
  useEffect(() => {
    blocked.current = phonePortrait;
    update();
  }, [phonePortrait, update]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const direction = KEYS[event.code];
      if (!direction) return;
      if (event.code.startsWith("Arrow")) event.preventDefault();
      keys.current.add(direction);
      update();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const direction = KEYS[event.code];
      if (!direction) return;
      keys.current.delete(direction);
      update();
    };
    // Sin foco no llegan los keyup: nada queda apretado.
    const stop = () => {
      keys.current.clear();
      joystick.current = { x: 0, y: 0 };
      update();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", stop);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", stop);
    };
  }, [update]);

  useEffect(
    () => () => {
      onInputRef.current(0, 0);
    },
    [],
  );

  // El reloj de la ayuda corre solo mientras se ve (no detrás del aviso de girar).
  useEffect(() => {
    if (!help || phonePortrait) return;
    const timer = setTimeout(dismissHelp, HELP_MS);
    return () => clearTimeout(timer);
  }, [help, phonePortrait, dismissHelp]);

  if (phonePortrait) {
    return (
      <div role="alert" className="pointer-events-auto absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-neutral-900 px-6 text-center">
        <svg aria-hidden="true" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="2" width="10" height="16" rx="2" />
          <path d="M11 15h2" />
          <path d="M20 13a8 8 0 0 1-6 8" />
          <path d="m15 19-1 2 2 1" />
        </svg>
        <p>Girá el teléfono para caminar</p>
      </div>
    );
  }

  // Sin datos del puntero (p. ej. sin matchMedia) queda el teclado: se explica ese.
  const showMouse = mouse || !coarse;
  return (
    <>
      {coarse ? <Joystick onChange={onJoystick} /> : null}
      {help ? (
        <div role="status" className="pointer-events-none absolute inset-x-0 top-4 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-col gap-1 rounded-2xl bg-black/60 px-4 py-2 text-center text-sm">
          {coarse ? <p>{TOUCH_HELP}</p> : null}
          {showMouse ? <p>{MOUSE_HELP}</p> : null}
        </div>
      ) : null}
    </>
  );
}

/** Texto de abajo mientras se camina. */
export function WalkHint() {
  const { coarse, mouse } = useWalkEnvironment();
  const parts = [coarse ? TOUCH_HINT : null, mouse || !coarse ? MOUSE_HINT : null].filter(Boolean);
  return <>{parts.join(" · ")}</>;
}

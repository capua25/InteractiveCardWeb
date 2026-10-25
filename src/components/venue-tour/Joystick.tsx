import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { joystickVector } from "./joystick-math";

export const JOYSTICK_RADIUS = 44;
const BASE_SIZE = 112;
const KNOB_SIZE = 48;

type JoystickProps = { onChange: (x: number, y: number) => void };

export function Joystick({ onChange }: JoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const activeId = useRef<number | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Desmontado con el dedo apretado (p. ej. al girar el teléfono): el pointerup nunca llega.
  useEffect(
    () => () => {
      if (activeId.current === null) return;
      activeId.current = null;
      onChangeRef.current(0, 0);
    },
    [],
  );

  const track = (event: ReactPointerEvent) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const k = dist > JOYSTICK_RADIUS ? JOYSTICK_RADIUS / dist : 1;
    setOffset({ x: dx * k, y: dy * k });
    const { x, y } = joystickVector(dx, dy, JOYSTICK_RADIUS);
    onChangeRef.current(x, y);
  };

  const release = (event: ReactPointerEvent) => {
    if (activeId.current !== event.pointerId) return;
    activeId.current = null;
    setOffset({ x: 0, y: 0 });
    onChangeRef.current(0, 0);
  };

  return (
    <div
      ref={baseRef}
      data-testid="walk-joystick"
      aria-hidden="true"
      onPointerDown={(event) => {
        if (activeId.current !== null) return;
        activeId.current = event.pointerId;
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId);
        } catch {
          // sin captura el dedo igual se sigue por el pointermove del propio elemento
        }
        track(event);
      }}
      onPointerMove={(event) => {
        if (activeId.current === event.pointerId) track(event);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      className="pointer-events-auto absolute z-20 rounded-full border border-white/30 bg-white/10 backdrop-blur-sm"
      style={{
        width: BASE_SIZE,
        height: BASE_SIZE,
        left: "max(16px, env(safe-area-inset-left))",
        bottom: "max(16px, env(safe-area-inset-bottom))",
        touchAction: "none",
      }}
    >
      <div
        className="pointer-events-none absolute rounded-full bg-white/60"
        style={{
          width: KNOB_SIZE,
          height: KNOB_SIZE,
          left: (BASE_SIZE - KNOB_SIZE) / 2,
          top: (BASE_SIZE - KNOB_SIZE) / 2,
          transform: `translate(${offset.x}px, ${offset.y}px)`,
        }}
      />
    </div>
  );
}

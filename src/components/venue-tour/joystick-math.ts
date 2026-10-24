/** Desplazamiento del dedo (px, y hacia abajo) a un vector de marcha: y = +1 es adelante. */
export function joystickVector(dx: number, dy: number, radius: number, deadZone = 0.12): { x: number; y: number } {
  const nx = dx / radius;
  const ny = -dy / radius;
  const raw = Math.hypot(nx, ny);
  if (raw < deadZone) return { x: 0, y: 0 };
  const m = Math.min(raw, 1);
  const scaled = (m - deadZone) / (1 - deadZone);
  return { x: (nx / raw) * scaled, y: (ny / raw) * scaled };
}

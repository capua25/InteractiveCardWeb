// Red de seguridad de FPS (parte pura). El visor dibuja bajo demanda (arrastre de cámara, caminata): un frame
// llega cuando el usuario interactúa, así que se mide el intervalo entre frames consecutivos de una misma ráfaga.
// Un intervalo mayor a `idleGapMs` es una pausa (no un frame lento) y corta la ráfaga.

export const FRAME_MONITOR_DEFAULTS = {
  thresholdMs: 40, // mediana por encima = menos de 25 fps sostenidos
  windowMs: 3000, // tiempo de ráfaga acumulado antes de decidir
  minSamples: 5, // piso de frames para que la mediana signifique algo (dispositivos de ~2 fps)
  idleGapMs: 500,
  warmupFrames: 5, // primeros frames tras montar: compilación de shaders y subida de texturas
};

export type FrameMonitorOptions = Partial<typeof FRAME_MONITOR_DEFAULTS>;

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export type FrameMonitor = {
  /** Registra un frame dibujado en `now` (ms). Devuelve "step-down" una sola vez, hasta el próximo reset(). */
  record(now: number): "step-down" | null;
  reset(): void;
};

export function createFrameMonitor(options: FrameMonitorOptions = {}): FrameMonitor {
  const o = { ...FRAME_MONITOR_DEFAULTS, ...options };
  let last: number | null = null;
  let warmup = o.warmupFrames;
  let samples: number[] = [];
  let elapsed = 0;
  let fired = false;

  const reset = () => {
    last = null;
    warmup = o.warmupFrames;
    samples = [];
    elapsed = 0;
    fired = false;
  };

  return {
    reset,
    record(now) {
      if (fired) return null;
      const previous = last;
      last = now;
      if (previous === null || now - previous > o.idleGapMs) return null;
      if (warmup > 0) {
        warmup--;
        return null;
      }
      const dt = now - previous;
      samples.push(dt);
      elapsed += dt;
      if (elapsed < o.windowMs) return null;
      const slow = samples.length >= o.minSamples && median(samples) > o.thresholdMs;
      samples = [];
      elapsed = 0;
      if (!slow) return null;
      fired = true;
      return "step-down";
    },
  };
}

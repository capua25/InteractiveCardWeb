import { describe, expect, it } from "vitest";
import { createFrameMonitor, median } from "./frame-monitor";

// Reproduce una ráfaga de frames con intervalos dados (ms); devuelve el primer veredicto distinto de null.
function feed(monitor: ReturnType<typeof createFrameMonitor>, intervals: number[], start = 1000) {
  let now = start;
  let verdict: ReturnType<typeof monitor.record> = monitor.record(now);
  for (const dt of intervals) {
    now += dt;
    verdict = monitor.record(now) ?? verdict;
  }
  return { verdict, now };
}

describe("median", () => {
  it("impar, par y robusta a un pico", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([16, 16, 16, 16, 900])).toBe(16);
  });
});

describe("createFrameMonitor", () => {
  it("60 fps sostenidos durante 6 s: nunca pide bajar", () => {
    const m = createFrameMonitor();
    expect(feed(m, Array(400).fill(16.7)).verdict).toBeNull();
  });
  it("mediana > 40 ms durante ~3 s: pide bajar un nivel", () => {
    const m = createFrameMonitor();
    expect(feed(m, Array(100).fill(60)).verdict).toBe("step-down");
  });
  it("lento pero justo bajo el umbral (35 ms): no baja", () => {
    const m = createFrameMonitor();
    expect(feed(m, Array(200).fill(35)).verdict).toBeNull();
  });
  it("no decide antes de acumular ~3 s de frames", () => {
    const m = createFrameMonitor();
    expect(feed(m, Array(30).fill(60)).verdict).toBeNull(); // 1,8 s
  });
  it("un pico aislado (carga de shaders) no baja el nivel: manda la mediana", () => {
    const m = createFrameMonitor();
    const intervals = Array(300).fill(16.7);
    intervals[50] = 450;
    intervals[120] = 300;
    expect(feed(m, intervals).verdict).toBeNull();
  });
  it("los primeros frames (warm-up) no cuentan", () => {
    const m = createFrameMonitor({ warmupFrames: 5 });
    // 5 frames lentos y después rápidos: nunca baja
    expect(feed(m, [200, 200, 200, 200, 200, ...Array(300).fill(16.7)]).verdict).toBeNull();
  });
  it("una pausa larga (render on demand en reposo) corta la ráfaga y no cuenta como frame lento", () => {
    const m = createFrameMonitor();
    let now = 0;
    m.record(now);
    // 10 ráfagas cortas de 5 frames a 16 ms separadas por pausas de 5 s: 3,5 s de pausa nunca suman
    let verdict: ReturnType<typeof m.record> = null;
    for (let burst = 0; burst < 10; burst++) {
      now += 5000;
      verdict = m.record(now) ?? verdict;
      for (let i = 0; i < 5; i++) {
        now += 16;
        verdict = m.record(now) ?? verdict;
      }
    }
    expect(verdict).toBeNull();
  });
  it("lento de verdad aunque llegue en ráfagas separadas por pausas: baja", () => {
    const m = createFrameMonitor({ warmupFrames: 0 });
    let now = 0;
    m.record(now);
    let verdict: ReturnType<typeof m.record> = null;
    for (let burst = 0; burst < 10; burst++) {
      now += 5000;
      verdict = m.record(now) ?? verdict;
      for (let i = 0; i < 10; i++) {
        now += 80;
        verdict = m.record(now) ?? verdict;
      }
    }
    expect(verdict).toBe("step-down");
  });
  it("tras pedir bajar queda en silencio hasta reset (sin pedidos repetidos)", () => {
    const m = createFrameMonitor();
    expect(feed(m, Array(100).fill(60)).verdict).toBe("step-down");
    expect(feed(m, Array(200).fill(60), 100_000).verdict).toBeNull();
    m.reset();
    expect(feed(m, Array(100).fill(60), 200_000).verdict).toBe("step-down");
  });
});

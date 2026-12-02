import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { acquireTextures, canvasTex, clearSharedTextures, makeTextures, releaseTextures, rng, STONE_TEXTURE_SIZE } from "./textures";

const REPEAT = ["block", "carpet", "ceiling", "cement", "fluted", "grass", "gravel", "marble", "panel", "plaster", "roof", "stone", "wallLow", "wood"] as const;

// jsdom no dibuja en canvas 2D: getContext("2d") se stubbea con un Proxy de no-ops.
beforeEach(() => {
  const noop = new Proxy(function () {}, {
    get: () => noop,
    set: () => true,
    apply: () => undefined,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    noop as unknown as CanvasRenderingContext2D,
  );
});

describe("textures", () => {
  it("rng es determinista y devuelve valores en [0, 1)", () => {
    const a = rng(7);
    const b = rng(7);
    const xs = Array.from({ length: 50 }, a);
    expect(xs).toEqual(Array.from({ length: 50 }, b));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it("makeTextures crea 14 texturas repetibles en sRGB con anisotropía limitada y ninguna de follaje (la vegetación es geometría)", () => {
    const t = makeTextures(4);
    expect(Object.keys(t).sort()).toEqual([...REPEAT].sort());
    expect(t.wood).toBe(t.ceiling);
    for (const k of REPEAT) {
      expect(t[k].wrapS).toBe(THREE.RepeatWrapping);
      expect(t[k].colorSpace).toBe(THREE.SRGBColorSpace);
      expect(t[k].anisotropy).toBe(4);
    }
  });

  it.each(["high", "medium", "low"] as const)("la piedra se dibuja a %s: 512 px en high, 256 en el resto", (tier) => {
    expect(STONE_TEXTURE_SIZE).toEqual({ high: 512, medium: 256, low: 256 });
    const img = makeTextures(4, tier).stone.image as HTMLCanvasElement;
    expect(img.width).toBe(STONE_TEXTURE_SIZE[tier]);
    expect(img.height).toBe(STONE_TEXTURE_SIZE[tier]);
  });

  it("cada textura se dibuja una sola vez (un canvas por textura; wood comparte el de ceiling)", () => {
    const create = vi.spyOn(document, "createElement");
    makeTextures(4, "low");
    const canvases = create.mock.calls.filter(([tag]) => tag === "canvas").length;
    expect(canvases).toBe(REPEAT.length - 1);
  });

  it("canvasTex respeta el máximo de anisotropía recibido", () => {
    expect(canvasTex(16, () => {}, 2).anisotropy).toBe(2);
  });

  describe("cache compartido entre montajes", () => {
    beforeEach(() => clearSharedTextures());

    it("reabrir el recorrido (o el doble montaje de StrictMode) no vuelve a dibujar las texturas", () => {
      const create = vi.spyOn(document, "createElement");
      const a = acquireTextures(4, "low");
      const drawn = create.mock.calls.length;
      releaseTextures(a);
      const b = acquireTextures(4, "low");
      expect(b).toBe(a);
      expect(create.mock.calls.length).toBe(drawn);
      // otro nivel de detalle es otro juego (la piedra: 512 vs 256 px)
      expect(acquireTextures(4, "high")).not.toBe(a);
    });

    it("la GPU se libera recién cuando el último visor las suelta, y se pueden volver a usar", () => {
      const a = acquireTextures(2, "low");
      const dispose = vi.spyOn(a.stone, "dispose");
      acquireTextures(2, "low"); // segundo visor montado a la vez
      releaseTextures(a);
      expect(dispose).not.toHaveBeenCalled();
      releaseTextures(a);
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(acquireTextures(2, "low")).toBe(a);
    });

    it("texturas que no vienen del cache se liberan al soltarlas", () => {
      const own = makeTextures(1, "low");
      const dispose = vi.spyOn(own.stone, "dispose");
      releaseTextures(own);
      expect(dispose).toHaveBeenCalledTimes(1);
    });
  });
});

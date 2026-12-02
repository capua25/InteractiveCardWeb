import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { estimateTextureMB } from "./texture-memory";

const tex = (w: number, h: number, mips: boolean) => {
  const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h);
  t.generateMipmaps = mips;
  return t;
};

describe("estimateTextureMB", () => {
  it("ancho x alto x 4 bytes, con un tercio más si hay mipmaps", () => {
    expect(estimateTextureMB({ a: tex(512, 512, false) })).toBeCloseTo(1, 5);
    expect(estimateTextureMB({ a: tex(512, 512, true) })).toBeCloseTo(4 / 3, 5);
  });
  it("cuenta una vez las texturas compartidas por varias claves", () => {
    const t = tex(256, 256, false);
    expect(estimateTextureMB({ a: t, b: t })).toBeCloseTo(0.25, 5);
  });
  it("sin imagen real suma 0", () => {
    expect(estimateTextureMB({ a: new THREE.Texture() })).toBe(0);
  });
});

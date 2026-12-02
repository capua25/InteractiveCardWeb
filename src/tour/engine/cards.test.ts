import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CardBuilder } from "./cards";

describe("cards", () => {
  it("una tarjeta mapea la región del atlas pedida (v = 0 abajo)", () => {
    const b = new CardBuilder().add({
      center: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0),
      width: 1, height: 2, bendFrom: new THREE.Vector3(0, 0, -1), bend: 0, uv: [0.5, 0, 1, 1],
    });
    const g = b.geometry();
    const uv = g.getAttribute("uv"), pos = g.getAttribute("position");
    for (let k = 0; k < 4; k++) {
      expect(uv.getX(k)).toBeCloseTo(pos.getX(k) > 0 ? 1 : 0.5, 6);
      expect(uv.getY(k)).toBeCloseTo(pos.getY(k) > 0 ? 1 : 0, 6);
    }
  });
});

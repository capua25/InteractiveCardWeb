import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { qualityForTier } from "@/tour/engine/quality";
import { BARBATOS_LAYOUT } from "./layout";
import { createLights } from "./lights";

const lights = createLights(BARBATOS_LAYOUT, qualityForTier("medium", 3));

describe("createLights", () => {
  it("hemisférica cálida del v6", () => {
    const h = lights.find((l) => l instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    expect(h.color.getHexString()).toBe("ffd2a8");
    expect(h.groundColor.getHexString()).toBe("5a4634");
    expect(h.intensity).toBe(1.25);
  });
  it("el radio de la sombra del sol crece con el nivel: 2,5 en high, 1,5 en medium, 1 en low", () => {
    const radius = (tier: "high" | "medium" | "low") => {
      const ls = createLights(BARBATOS_LAYOUT, qualityForTier(tier, 2));
      return (ls.find((l) => l instanceof THREE.DirectionalLight) as THREE.DirectionalLight).shadow.radius;
    };
    expect([radius("high"), radius("medium"), radius("low")]).toEqual([2.5, 1.5, 1]);
  });
  it("sol de atardecer desde el oeste con sombra del tamaño de la calidad", () => {
    const sun = lights.find((l) => l instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
    expect(sun.color.getHexString()).toBe("ffb36b");
    expect(sun.intensity).toBe(3);
    const c = BARBATOS_LAYOUT.lot.centerZ;
    expect(sun.target.position.x).toBeCloseTo(0);
    expect(sun.target.position.y).toBeCloseTo(0);
    expect(sun.target.position.z).toBeCloseTo(c);
    expect(sun.position.x).toBeCloseTo(7.8);
    expect(sun.position.y).toBeCloseTo(13);
    expect(sun.position.z).toBeCloseTo(c - 57.2);
    expect(sun.castShadow).toBe(true);
    expect(sun.shadow.mapSize.toArray()).toEqual([1024, 1024]);
    expect(lights).toContain(sun.target);
  });
  it("la dirección del sol no cambió", () => {
    const sun = lights.find((l) => l instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
    const dir = sun.position.clone().sub(sun.target.position).normalize();
    const ref = new THREE.Vector3(6, 10, -44).normalize();
    expect(dir.distanceTo(ref)).toBeLessThan(1e-6);
  });
  it("la cámara de sombra cubre el lote", () => {
    const sun = lights.find((l) => l instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
    const cam = sun.shadow.camera as THREE.OrthographicCamera;
    expect(cam.right - cam.left).toBeGreaterThanOrEqual(2 * BARBATOS_LAYOUT.lot.halfWidth + 8);
    expect([cam.left, cam.right, cam.top, cam.bottom, cam.near, cam.far]).toEqual([-26, 26, 20, -16, 5, 140]);
  });
  it("5 point lights cálidas sin sombra en las posiciones del layout", () => {
    const points = (lights.filter((l) => l instanceof THREE.PointLight) as THREE.PointLight[]).filter((p) => p.color.getHexString() === "ffb466");
    expect(points.map((p) => p.position.toArray())).toEqual(BARBATOS_LAYOUT.pointLights.map((p) => [...p]));
    expect(points.every((p) => p.color.getHexString() === "ffb466" && !p.castShadow)).toBe(true);
    expect(points.map((p) => [p.intensity, p.distance])).toEqual([[9, 9], [14, 16], [14, 16], [10, 8], [6, 12]]);
  });
});

describe("luces del interior del anexo", () => {
  it("la cocina lleva 2 puntuales blancas bajo el cielorraso y el pasillo 1, sin sombra", () => {
    const white = lights.filter((l) => l instanceof THREE.PointLight && l.color.getHexString() === "f4f7ff") as THREE.PointLight[];
    expect(white.map((p) => p.position.toArray())).toEqual(BARBATOS_LAYOUT.kitchen.lights.map((l) => [l.x, l.y, l.z]));
    expect(white).toHaveLength(3);
    expect(white.every((p) => !p.castShadow && p.position.y < BARBATOS_LAYOUT.kitchen.ceilingY)).toBe(true);
    const k = BARBATOS_LAYOUT.kitchen;
    for (const p of white.slice(0, 2)) {
      expect(p.position.x).toBeGreaterThan(k.room.x0);
      expect(p.position.z).toBeLessThan(k.room.z1);
      expect(p.position.z).toBeGreaterThan(k.room.z0);
    }
  });
});

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createVolumeMaterials, volumeFoliageShader } from "./foliage-material";

const fresh = () => ({ vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

describe("volume foliage shader patch", () => {
  it("drops the back-face normal flip, kills specular and adds a wrap term on the sun", () => {
    const s = fresh();
    volumeFoliageShader(s, false);
    expect(s.fragmentShader).not.toContain("normal *= faceDirection;");
    expect(s.fragmentShader).toContain("material.specularF90 = 0.0;");
    expect(s.fragmentShader).toContain("directionalLights[ 0 ].direction");
    expect(s.vertexShader).toBe(fresh().vertexShader); // leaves: no varying added
  });
  it("clumps add leaf-sized mottling driven by the world position", () => {
    const s = fresh();
    volumeFoliageShader(s, true);
    expect(s.vertexShader).toContain("varying vec3 vVolPos;");
    expect(s.vertexShader).toContain("vVolPos = ( modelMatrix");
    expect(s.fragmentShader).toContain("volNoise( vVolPos");
    expect(s.fragmentShader).not.toContain("viewMatrix * vec4( g, 0.0 )"); // no relief without `bump`
  });
  it("optionally tilts the normal by the noise gradient (relief) after the normal maps", () => {
    const s = fresh();
    volumeFoliageShader(s, true, true);
    expect(s.fragmentShader).toContain("viewMatrix * vec4( g, 0.0 )");
    expect(s.fragmentShader.indexOf("#include <normal_fragment_maps>")).toBeLessThan(s.fragmentShader.indexOf("viewMatrix * vec4( g, 0.0 )"));
  });
  it("fails loudly when a patched chunk disappears (a newer three)", () => {
    expect(() => volumeFoliageShader({ vertexShader: "", fragmentShader: "void main(){}" }, false)).toThrow(/volume foliage shader/);
  });
  it("materials: vertex colours, no textures; clumps single-sided, leaves double-sided; distinct programs", () => {
    const { clumps, leaves } = createVolumeMaterials();
    for (const m of [clumps, leaves]) {
      expect(m.vertexColors).toBe(true);
      expect(m.map).toBeNull();
    }
    expect(clumps.side).toBe(THREE.FrontSide);
    expect(leaves.side).toBe(THREE.DoubleSide);
    expect(clumps.customProgramCacheKey()).not.toBe(leaves.customProgramCacheKey());
    expect(createVolumeMaterials(false).clumps.customProgramCacheKey()).not.toBe(clumps.customProgramCacheKey());
  });
});

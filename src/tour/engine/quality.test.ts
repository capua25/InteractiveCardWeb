import { describe, expect, it } from "vitest";
import {
  classifyRenderer,
  decideTier,
  parseQualityParam,
  qualityForTier,
  stepDownQuality,
  TIER_SETTINGS,
  type DeviceSignals,
} from "./quality";

const NVIDIA = "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)";
const INTEL = "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)";
const SWIFT = "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)";
const ADRENO = "Adreno (TM) 619";
const MALI = "Mali-G78";

const desktop: DeviceSignals = { coarsePointer: false, width: 1440, dpr: 1, cores: 8, memoryGB: 8, renderer: NVIDIA };
const phone: DeviceSignals = { coarsePointer: true, width: 412, dpr: 2.6, cores: 8, memoryGB: 8, renderer: ADRENO };

describe("classifyRenderer", () => {
  it.each([
    [SWIFT, "software"],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", "software"],
    ["Microsoft Basic Render Driver", "software"],
    ["ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)", "software"],
    [NVIDIA, "discrete"],
    ["ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", "discrete"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "discrete"],
    [INTEL, "integrated"],
    ["ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "integrated"],
    [ADRENO, "mobile"],
    [MALI, "mobile"],
    ["Apple GPU", "apple-gpu"],
    ["Algo desconocido", "unknown"],
    [null, "unknown"],
  ] as const)("%s -> %s", (renderer, kind) => {
    expect(classifyRenderer(renderer)).toBe(kind);
  });
});

describe("decideTier", () => {
  it("escritorio con GPU discreta: high", () => {
    expect(decideTier(desktop)).toBe("high");
  });
  it("teléfono con GPU Adreno de 8 núcleos y 8 GB: medium", () => {
    expect(decideTier(phone)).toBe("medium");
  });
  it("teléfono con 4 núcleos: low", () => {
    expect(decideTier({ ...phone, cores: 4 })).toBe("low");
  });
  it("teléfono con 2 GB: low", () => {
    expect(decideTier({ ...phone, memoryGB: 2, renderer: MALI })).toBe("low");
  });
  it("laptop de gama baja con SwiftShader: low aunque sea escritorio potente", () => {
    expect(decideTier({ ...desktop, renderer: SWIFT })).toBe("low");
    expect(decideTier({ coarsePointer: false, width: 1366, dpr: 1, cores: 4, memoryGB: 4, renderer: SWIFT })).toBe("low");
  });
  it("laptop con GPU integrada Intel y 8 núcleos: medium", () => {
    expect(decideTier({ ...desktop, renderer: INTEL })).toBe("medium");
  });
  it("laptop con GPU integrada y 4 núcleos: low", () => {
    expect(decideTier({ ...desktop, renderer: INTEL, cores: 4 })).toBe("low");
  });
  it("cualquier equipo con 2 núcleos o 2 GB: low", () => {
    expect(decideTier({ ...desktop, cores: 2 })).toBe("low");
    expect(decideTier({ ...desktop, memoryGB: 2 })).toBe("low");
  });
  it("ventana angosta cuenta como teléfono: tope medium", () => {
    expect(decideTier({ ...desktop, width: 600 })).toBe("medium");
  });
  it("Apple GPU enmascarada: medium en teléfono, high en escritorio (Safari en Mac)", () => {
    expect(decideTier({ ...phone, renderer: "Apple GPU" })).toBe("medium");
    expect(decideTier({ ...desktop, renderer: "Apple GPU" })).toBe("high");
  });
  describe("sin APIs", () => {
    const blind = { cores: null, memoryGB: null, renderer: null };
    it("escritorio sin datos: high", () => {
      expect(decideTier({ ...desktop, ...blind })).toBe("high");
    });
    it("teléfono sin datos: medium", () => {
      expect(decideTier({ ...phone, ...blind })).toBe("medium");
    });
    it("escritorio sin renderer pero con CPU modesta (4 núcleos): medium", () => {
      expect(decideTier({ ...desktop, renderer: null, cores: 4 })).toBe("medium");
    });
    it("escritorio sin renderer con 4 GB: medium", () => {
      expect(decideTier({ ...desktop, renderer: null, memoryGB: 4 })).toBe("medium");
    });
  });
});

describe("parseQualityParam", () => {
  it.each([
    ["?quality=low", "low"],
    ["?quality=medium", "medium"],
    ["?foo=1&quality=high", "high"],
    ["?quality=HIGH", "high"],
  ] as const)("%s -> %s", (search, tier) => {
    expect(parseQualityParam(search)).toBe(tier);
  });
  it.each(["", "?quality=ultra", "?quality=", "?q=low"])("%j -> null", (search) => {
    expect(parseQualityParam(search)).toBeNull();
  });
});

describe("qualityForTier", () => {
  it("high: pixel ratio hasta 2, sombras 2048", () => {
    expect(qualityForTier("high", 3)).toMatchObject({ tier: "high", pixelRatio: 2, shadowMapSize: 2048, shadows: true, antialias: true });
  });
  it("medium: pixel ratio hasta 1,5, sombras 1024", () => {
    expect(qualityForTier("medium", 3)).toMatchObject({ tier: "medium", pixelRatio: 1.5, shadowMapSize: 1024 });
  });
  it("low: pixel ratio 1, sin sombras (la pasada de sombras duplicaba draw calls y triángulos: medido en T4) y sin antialias", () => {
    expect(qualityForTier("low", 3)).toMatchObject({ tier: "low", pixelRatio: 1, shadows: false, antialias: false });
  });
  it("solo low prescinde de las sombras; medium y high las conservan", () => {
    expect(TIER_SETTINGS.high.shadows).toBe(true);
    expect(TIER_SETTINGS.medium.shadows).toBe(true);
    expect(TIER_SETTINGS.low.shadows).toBe(false);
  });
  it("bajar de nivel (stepDown) a low apaga las sombras", () => {
    const low = stepDownQuality(qualityForTier("medium", 2));
    expect(low).toMatchObject({ tier: "low", shadows: false });
  });
  it("no sube el pixel ratio por encima del dpr real", () => {
    expect(qualityForTier("high", 1).pixelRatio).toBe(1);
  });
  it("cada nivel baja o mantiene cada parámetro respecto del anterior", () => {
    const order = ["high", "medium", "low"] as const;
    for (let i = 1; i < order.length; i++) {
      const a = TIER_SETTINGS[order[i - 1]];
      const b = TIER_SETTINGS[order[i]];
      expect(b.pixelRatioCap).toBeLessThanOrEqual(a.pixelRatioCap);
      expect(b.shadowMapSize).toBeLessThanOrEqual(a.shadowMapSize);
      expect(b.maxAnisotropy).toBeLessThanOrEqual(a.maxAnisotropy);
    }
  });
});

describe("stepDownQuality", () => {
  it("high -> medium -> low -> null, sin subir el pixel ratio", () => {
    const high = qualityForTier("high", 2);
    const medium = stepDownQuality(high)!;
    expect(medium).toMatchObject({ tier: "medium", pixelRatio: 1.5 });
    const low = stepDownQuality(medium)!;
    expect(low).toMatchObject({ tier: "low", pixelRatio: 1 });
    expect(stepDownQuality(low)).toBeNull();
  });
  it("respeta un dpr menor al tope del nivel de destino", () => {
    expect(stepDownQuality(qualityForTier("high", 1))!.pixelRatio).toBe(1);
  });
});

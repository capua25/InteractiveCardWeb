import { describe, expect, it } from "vitest";
import { joystickVector } from "./joystick-math";

describe("joystickVector", () => {
  it("centro y zona muerta dan cero", () => {
    expect(joystickVector(0, 0, 44)).toEqual({ x: 0, y: 0 });
    expect(joystickVector(3, -3, 44)).toEqual({ x: 0, y: 0 });
  });

  it("a fondo a la derecha da (1,0)", () => {
    const v = joystickVector(44, 0, 44);
    expect(v.x).toBeCloseTo(1, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it("arriba es adelante (y = 1)", () => {
    const v = joystickVector(0, -44, 44);
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(1, 6);
  });

  it("fuera del radio se recorta a magnitud 1", () => {
    const v = joystickVector(200, -200, 44);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 6);
    expect(v.x).toBeCloseTo(v.y, 6);
  });

  it("justo pasando la zona muerta arranca cerca de cero", () => {
    const v = joystickVector(0.13 * 44, 0, 44);
    expect(Math.hypot(v.x, v.y)).toBeLessThan(0.02);
    expect(v.x).toBeGreaterThan(0);
  });
});

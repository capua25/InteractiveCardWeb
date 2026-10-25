import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Joystick } from "./Joystick";

function setup() {
  const onChange = vi.fn();
  const view = render(<Joystick onChange={onChange} />);
  const base = screen.getByTestId("walk-joystick");
  // Base de 112 px con el centro en (100, 500).
  base.getBoundingClientRect = () =>
    ({ left: 44, top: 444, right: 156, bottom: 556, width: 112, height: 112, x: 44, y: 444, toJSON: () => ({}) }) as DOMRect;
  return { onChange, base, ...view };
}

const ptr = (pointerId: number, clientX: number, clientY: number) => ({ pointerId, clientX, clientY, isPrimary: pointerId === 1 });

describe("Joystick", () => {
  // Vive en una columna sin eventos de puntero, debajo del texto de abajo (z-10).
  it("toma los toques y se dibuja encima del texto de abajo", () => {
    const { base } = setup();
    expect(base).toHaveClass("pointer-events-auto", "z-20");
  });

  it("arrastrar manda el vector y soltar manda cero", () => {
    const { onChange, base } = setup();
    fireEvent.pointerDown(base, ptr(1, 100, 500));
    fireEvent.pointerMove(base, ptr(1, 144, 500));
    expect(onChange).toHaveBeenCalledTimes(2);
    const [x, y] = onChange.mock.calls[1] as [number, number];
    expect(x).toBeCloseTo(1, 6);
    expect(y).toBeCloseTo(0, 6);
    fireEvent.pointerUp(base, ptr(1, 144, 500));
    expect(onChange).toHaveBeenLastCalledWith(0, 0);
  });

  it("volver al centro apretado manda cero", () => {
    const { onChange, base } = setup();
    fireEvent.pointerDown(base, ptr(1, 100, 500));
    fireEvent.pointerMove(base, ptr(1, 144, 500));
    expect(onChange).toHaveBeenLastCalledWith(expect.closeTo(1, 6), expect.closeTo(0, 6));
    fireEvent.pointerMove(base, ptr(1, 102, 499));
    expect(onChange).toHaveBeenLastCalledWith(0, 0);
    fireEvent.pointerMove(base, ptr(1, 100, 500));
    expect(onChange).toHaveBeenLastCalledWith(0, 0);
  });

  it("una segunda pointer se ignora", () => {
    const { onChange, base } = setup();
    fireEvent.pointerDown(base, ptr(1, 100, 500));
    onChange.mockClear();
    fireEvent.pointerDown(base, ptr(2, 100, 456));
    fireEvent.pointerMove(base, ptr(2, 100, 456));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(base, ptr(2, 100, 456));
    fireEvent.pointerMove(base, ptr(1, 144, 500));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each(["pointerCancel", "lostPointerCapture"] as const)("%s recentra y manda cero", (name) => {
    const { onChange, base } = setup();
    fireEvent.pointerDown(base, ptr(1, 100, 500));
    fireEvent.pointerMove(base, ptr(1, 100, 456));
    onChange.mockClear();
    fireEvent[name](base, ptr(1, 100, 456));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(0, 0);
    expect((base.firstElementChild as HTMLElement).style.transform).toContain("translate(0px, 0px)");
    // El up/lostcapture que suele seguir no repite el cero.
    fireEvent.lostPointerCapture(base, ptr(1, 100, 456));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("desmontarlo apretado manda cero", () => {
    const { onChange, base, unmount } = setup();
    fireEvent.pointerDown(base, ptr(1, 100, 500));
    fireEvent.pointerMove(base, ptr(1, 144, 500));
    onChange.mockClear();
    unmount();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(0, 0);
  });

  it("desmontarlo sin tocar no manda nada", () => {
    const { onChange, unmount } = setup();
    unmount();
    expect(onChange).not.toHaveBeenCalled();
  });
});

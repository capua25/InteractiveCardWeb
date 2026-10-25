import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HELP_MS, WalkControls, WalkHint } from "./WalkControls";
import { WALK_HELP_KEY } from "./walk-help";

type Listener = () => void;
const COARSE = "(pointer: coarse)";
const FINE = "(any-pointer: fine)";
const PORTRAIT = "(orientation: portrait)";
const state: Record<string, boolean> = {};
const listeners: Record<string, Set<Listener>> = {};

// Stub de matchMedia con listeners de `change` y tamaño de pantalla de teléfono o de PC.
function mockMedia({ coarse = false, mouse = false, portrait = false }: { coarse?: boolean; mouse?: boolean; portrait?: boolean }) {
  for (const k of Object.keys(state)) delete state[k];
  for (const k of Object.keys(listeners)) delete listeners[k];
  Object.assign(state, { [COARSE]: coarse, [FINE]: mouse, [PORTRAIT]: portrait });
  window.matchMedia = ((query: string) => {
    const set = (listeners[query] ??= new Set());
    return {
      get matches() {
        return state[query] ?? false;
      },
      media: query,
      addEventListener: (_: string, l: Listener) => set.add(l),
      removeEventListener: (_: string, l: Listener) => set.delete(l),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  const size = coarse ? [412, 915] : [1920, 1080];
  Object.defineProperty(window.screen, "width", { value: size[0], configurable: true });
  Object.defineProperty(window.screen, "height", { value: size[1], configurable: true });
}

function changeMedia(query: string, value: boolean) {
  state[query] = value;
  act(() => listeners[query]?.forEach((l) => l()));
}

const key = (type: "keyDown" | "keyUp", code: string) => fireEvent[type](document, { code });
const lastInput = (onInput: ReturnType<typeof vi.fn>) => onInput.mock.lastCall as [number, number];

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  // @ts-expect-error restaurar el estado de jsdom (sin matchMedia)
  delete window.matchMedia;
});

describe("WalkControls", () => {
  it("W adelante y D derecha combinan y se recortan a 1", () => {
    mockMedia({ mouse: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    key("keyDown", "KeyW");
    expect(onInput).toHaveBeenLastCalledWith(0, 1);
    key("keyDown", "KeyD");
    const [x, y] = lastInput(onInput);
    expect(x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(y).toBeCloseTo(Math.SQRT1_2, 6);
    key("keyUp", "KeyW");
    key("keyUp", "KeyD");
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
  });

  it("flechas mueven y no hacen scroll; con Ctrl se ignora; repetir la tecla no reenvía", () => {
    mockMedia({ mouse: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    const notCancelled = fireEvent.keyDown(document, { code: "ArrowDown" });
    expect(notCancelled).toBe(false);
    expect(onInput).toHaveBeenLastCalledWith(0, -1);
    fireEvent.keyDown(document, { code: "ArrowDown", repeat: true });
    expect(onInput).toHaveBeenCalledTimes(1);
    key("keyUp", "ArrowDown");
    fireEvent.keyDown(document, { code: "KeyA", ctrlKey: true });
    expect(onInput).toHaveBeenCalledTimes(2);
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
  });

  it("perder el foco de la ventana frena la caminata", () => {
    mockMedia({ mouse: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    key("keyDown", "KeyW");
    expect(onInput).toHaveBeenLastCalledWith(0, 1);
    fireEvent.blur(window);
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
    // La tecla no queda pegada: apretar otra no suma la W vieja.
    key("keyDown", "KeyD");
    expect(onInput).toHaveBeenLastCalledWith(1, 0);
  });

  it("ocultar la pestaña frena la caminata", () => {
    mockMedia({ mouse: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    key("keyDown", "KeyW");
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    try {
      fireEvent(document, new Event("visibilitychange"));
    } finally {
      // @ts-expect-error volver al getter del prototipo
      delete document.visibilityState;
    }
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
  });

  it("con puntero grueso muestra el joystick y sin él no", () => {
    mockMedia({ coarse: true });
    const { unmount } = render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByTestId("walk-joystick")).toBeInTheDocument();
    unmount();
    mockMedia({ mouse: true });
    render(<WalkControls onInput={vi.fn()} />);
    expect(screen.queryByTestId("walk-joystick")).not.toBeInTheDocument();
  });

  it("teléfono vertical muestra el aviso y no el joystick", () => {
    mockMedia({ coarse: true, portrait: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Girá el teléfono para caminar");
    expect(alert).toHaveClass("absolute", "inset-0", "z-20", "pointer-events-auto");
    expect(alert.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByTestId("walk-joystick")).not.toBeInTheDocument();
    // El teclado (de un teclado bluetooth) tampoco camina con el aviso puesto.
    key("keyDown", "KeyW");
    expect(onInput).not.toHaveBeenCalled();
  });

  it("si aparece el aviso con el joystick apretado, la caminata se frena", () => {
    mockMedia({ coarse: true });
    const onInput = vi.fn();
    render(<WalkControls onInput={onInput} />);
    const base = screen.getByTestId("walk-joystick");
    base.getBoundingClientRect = () =>
      ({ left: 44, top: 444, right: 156, bottom: 556, width: 112, height: 112, x: 44, y: 444, toJSON: () => ({}) }) as DOMRect;
    fireEvent.pointerDown(base, { pointerId: 1, clientX: 100, clientY: 500 });
    fireEvent.pointerMove(base, { pointerId: 1, clientX: 100, clientY: 444 });
    expect(lastInput(onInput)[1]).toBeCloseTo(1, 6);
    changeMedia(PORTRAIT, true);
    expect(screen.queryByTestId("walk-joystick")).not.toBeInTheDocument();
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
  });

  it("al girar a horizontal el aviso se va solo", () => {
    mockMedia({ coarse: true, portrait: true });
    render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    changeMedia(PORTRAIT, false);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("walk-joystick")).toBeInTheDocument();
  });

  it("la ayuda se cierra sola a los 4 s y no vuelve con el flag guardado", () => {
    vi.useFakeTimers();
    mockMedia({ mouse: true });
    const { unmount } = render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Caminá con W A S D. Hacé clic y mové el mouse para mirar");
    act(() => vi.advanceTimersByTime(HELP_MS - 1));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(localStorage.getItem(WALK_HELP_KEY)).not.toBeNull();
    unmount();
    render(<WalkControls onInput={vi.fn()} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("la ayuda se cierra al primer movimiento", () => {
    mockMedia({ mouse: true });
    render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    key("keyDown", "KeyS");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(localStorage.getItem(WALK_HELP_KEY)).not.toBeNull();
  });

  it("la ayuda táctil, y las dos en una laptop táctil", () => {
    mockMedia({ coarse: true });
    const { unmount } = render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Mové el círculo para caminar y arrastrá para mirar");
    expect(screen.getByRole("status")).not.toHaveTextContent("W A S D");
    unmount();
    mockMedia({ coarse: true, mouse: true });
    render(<WalkControls onInput={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Mové el círculo para caminar y arrastrá para mirar");
    expect(screen.getByRole("status")).toHaveTextContent("Caminá con W A S D. Hacé clic y mové el mouse para mirar");
  });

  it("desmontar manda cero y saca los listeners", () => {
    mockMedia({ mouse: true });
    const onInput = vi.fn();
    const { unmount } = render(<WalkControls onInput={onInput} />);
    key("keyDown", "KeyW");
    unmount();
    expect(onInput).toHaveBeenLastCalledWith(0, 0);
    const calls = onInput.mock.calls.length;
    key("keyDown", "KeyA");
    fireEvent.blur(window);
    expect(onInput).toHaveBeenCalledTimes(calls);
  });
});

describe("WalkHint", () => {
  it("texto según el dispositivo", () => {
    mockMedia({ coarse: true });
    const { unmount } = render(<WalkHint />);
    expect(screen.getByText("Mover: joystick · Mirar: arrastrá")).toBeInTheDocument();
    unmount();
    mockMedia({ mouse: true });
    const second = render(<WalkHint />);
    expect(screen.getByText("Mover: WASD · Mirar: clic y mouse")).toBeInTheDocument();
    second.unmount();
    mockMedia({ coarse: true, mouse: true });
    render(<WalkHint />);
    expect(screen.getByText("Mover: joystick · Mirar: arrastrá · Mover: WASD · Mirar: clic y mouse")).toBeInTheDocument();
  });
});

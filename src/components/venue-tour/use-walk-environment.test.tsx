import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useWalkEnvironment } from "./use-walk-environment";

type Listener = () => void;
const state: Record<string, boolean> = {};
const listeners: Record<string, Set<Listener>> = {};

function install(initial: Record<string, boolean>, screenSize: [number, number]) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, initial);
  for (const k of Object.keys(listeners)) delete listeners[k];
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
  Object.defineProperty(window.screen, "width", { value: screenSize[0], configurable: true });
  Object.defineProperty(window.screen, "height", { value: screenSize[1], configurable: true });
}

function change(query: string, value: boolean) {
  state[query] = value;
  act(() => listeners[query]?.forEach((l) => l()));
}

afterEach(() => {
  // @ts-expect-error restaurar el estado de jsdom (sin matchMedia)
  delete window.matchMedia;
});

describe("useWalkEnvironment", () => {
  it("teléfono vertical", () => {
    install({ "(pointer: coarse)": true, "(orientation: portrait)": true }, [412, 915]);
    const { result } = renderHook(() => useWalkEnvironment());
    expect(result.current).toEqual({ coarse: true, mouse: false, phonePortrait: true });
  });

  it("tablet vertical no es teléfono", () => {
    install({ "(pointer: coarse)": true, "(orientation: portrait)": true }, [820, 1180]);
    const { result } = renderHook(() => useWalkEnvironment());
    expect(result.current.coarse).toBe(true);
    expect(result.current.phonePortrait).toBe(false);
  });

  it("PC con mouse", () => {
    install({ "(any-pointer: fine)": true }, [1920, 1080]);
    const { result } = renderHook(() => useWalkEnvironment());
    expect(result.current).toEqual({ coarse: false, mouse: true, phonePortrait: false });
  });

  it("girar actualiza", () => {
    install({ "(pointer: coarse)": true, "(orientation: portrait)": true }, [412, 915]);
    const { result } = renderHook(() => useWalkEnvironment());
    expect(result.current.phonePortrait).toBe(true);
    change("(orientation: portrait)", false);
    expect(result.current.phonePortrait).toBe(false);
  });

  it("sin matchMedia todo es false", () => {
    const { result } = renderHook(() => useWalkEnvironment());
    expect(result.current).toEqual({ coarse: false, mouse: false, phonePortrait: false });
  });
});

import { useMemo, useSyncExternalStore } from "react";

const COARSE = "(pointer: coarse)";
const FINE = "(any-pointer: fine)";
const PORTRAIT = "(orientation: portrait)";
const PHONE_MAX_SIDE = 768;

export type WalkEnvironment = { coarse: boolean; mouse: boolean; phonePortrait: boolean };

const matches = (query: string): boolean => window.matchMedia(query).matches;

// El snapshot es una cadena de 3 caracteres ("101"): primitivo estable para useSyncExternalStore.
function readKey(): string {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "000";
  const coarse = matches(COARSE);
  const mouse = matches(FINE);
  const phonePortrait = coarse && Math.min(window.screen.width, window.screen.height) < PHONE_MAX_SIDE && matches(PORTRAIT);
  return `${coarse ? 1 : 0}${mouse ? 1 : 0}${phonePortrait ? 1 : 0}`;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const lists = [COARSE, FINE, PORTRAIT].map((q) => window.matchMedia(q));
  for (const list of lists) list.addEventListener("change", onChange);
  return () => {
    for (const list of lists) list.removeEventListener("change", onChange);
  };
}

/** Se usa solo en componentes montados mientras se camina (siempre en el cliente). */
export function useWalkEnvironment(): WalkEnvironment {
  const key = useSyncExternalStore(subscribe, readKey, () => "000");
  return useMemo(() => ({ coarse: key[0] === "1", mouse: key[1] === "1", phonePortrait: key[2] === "1" }), [key]);
}

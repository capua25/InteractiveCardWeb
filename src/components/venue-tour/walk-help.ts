export const WALK_HELP_KEY = "tour-walk-help-seen";

// localStorage puede faltar o tirar (modo privado, datos bloqueados): la ayuda se muestra y nada se rompe.
export function shouldShowWalkHelp(): boolean {
  try {
    return window.localStorage.getItem(WALK_HELP_KEY) === null;
  } catch {
    return true;
  }
}

export function markWalkHelpSeen(): void {
  try {
    window.localStorage.setItem(WALK_HELP_KEY, "1");
  } catch {
    // sin almacenamiento: la ayuda volverá a mostrarse, es aceptable
  }
}

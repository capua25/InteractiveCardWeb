import { afterEach, describe, expect, it, vi } from "vitest";
import { markWalkHelpSeen, shouldShowWalkHelp, WALK_HELP_KEY } from "./walk-help";

describe("walk-help", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("muestra la primera vez y no después de marcar", () => {
    expect(shouldShowWalkHelp()).toBe(true);
    markWalkHelpSeen();
    expect(localStorage.getItem(WALK_HELP_KEY)).not.toBeNull();
    expect(shouldShowWalkHelp()).toBe(false);
  });

  it("si localStorage tira, muestra y no rompe", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(shouldShowWalkHelp()).toBe(true);
    expect(() => markWalkHelpSeen()).not.toThrow();
  });
});

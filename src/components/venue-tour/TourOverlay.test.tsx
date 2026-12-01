import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { FADE_MS, HINT_MS, TourOverlay } from "@/components/venue-tour/TourOverlay";
import { loadTourScene } from "@/tour/registry";
import type { TourModule } from "@/tour/types";
import { hasWebGL } from "@/tour/webgl";

vi.mock("@/tour/registry", () => ({ loadTourScene: vi.fn() }));
vi.mock("@/tour/webgl", () => ({ hasWebGL: vi.fn(() => true) }));
const reducedMotion = vi.hoisted(() => ({ value: false }));
vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => reducedMotion.value,
}));

const loadTourSceneMock = vi.mocked(loadTourScene);
const hasWebGLMock = vi.mocked(hasWebGL);

const controller = { setView: vi.fn(), setRoofVisible: vi.fn(), hasCurtains: true, setCurtainsOpen: vi.fn(), canWalk: true, hasFurniture: true, setFurnitureVisible: vi.fn(), setWalking: vi.fn(), setWalkInput: vi.fn(), dispose: vi.fn() };
const mount = vi.fn<TourModule["mount"]>(() => controller);

const theme = { primary: "#112233", accent: "#445566", fontHeading: "serif" };
const renderOverlay = (onClose = vi.fn()) =>
  render(<TourOverlay scene="barbatos" venueName="Barbato's" theme={theme} onClose={onClose} />);

// Ruling 9: cada test arranca con mocks limpios y `history.back` stubbeado, para que
// un `mockReturnValue(false)` o un `popstate` de jsdom no contaminen al siguiente.
beforeEach(() => {
  vi.restoreAllMocks();
  hasWebGLMock.mockReset().mockReturnValue(true);
  loadTourSceneMock.mockReset().mockResolvedValue({ mount });
  mount.mockReset().mockImplementation(() => controller);
  controller.setView.mockReset();
  controller.setRoofVisible.mockReset();
  controller.setCurtainsOpen.mockReset();
  controller.setFurnitureVisible.mockReset();
  controller.hasFurniture = true;
  controller.hasCurtains = true;
  reducedMotion.value = false;
  controller.dispose.mockReset();
  controller.setWalking.mockReset();
  controller.setWalkInput.mockReset();
  controller.canWalk = true;
  vi.spyOn(history, "back").mockImplementation(() => {});
  document.body.style.overflow = "";
});

describe("TourOverlay", () => {
  it("abre como diálogo modal con label y enfoca Cerrar", () => {
    renderOverlay();
    const dialog = screen.getByRole("dialog", { name: "Recorrido 3D de Barbato's" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "Cerrar" })).toHaveFocus();
  });

  it("la raíz del portal es hija de body y lleva las variables de tema", () => {
    renderOverlay();
    const root = screen.getByRole("dialog");
    expect(root.parentElement).toBe(document.body);
    expect(root.style.getPropertyValue("--venue-primary")).toBe("#112233");
  });

  it("muestra Cargando mientras baja la escena y la ayuda de gestos", () => {
    loadTourSceneMock.mockReturnValue(new Promise(() => {}));
    renderOverlay();
    expect(screen.getByRole("status")).toHaveTextContent("Cargando el recorrido…");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByTestId("tour-loader")).toBeInTheDocument();
    expect(screen.getByText("Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos")).toBeInTheDocument();
    // Ruling 14: sin escena montada no hay cámara que mover.
    expect(screen.queryByRole("button", { name: "Afuera" })).not.toBeInTheDocument();
  });

  it("monta la escena dentro del diálogo y muestra los controles", async () => {
    renderOverlay();
    await screen.findByRole("button", { name: "Afuera" });
    const host = screen.getByTestId("tour-canvas-host");
    expect(mount).toHaveBeenCalledWith(host, expect.objectContaining({ onContextLost: expect.any(Function) }));
    expect(host).toHaveAttribute("aria-hidden", "true");
    expect(host.style.touchAction).toBe("none");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("los botones siguen el orden Afuera, Adentro, Sin techo, Bajar cortinas, Vaciar, Caminar, Cerrar", async () => {
    renderOverlay();
    await screen.findByRole("button", { name: "Afuera" });
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Afuera", "Adentro", "Sin techo", "Bajar cortinas", "Vaciar", "Caminar", "Cerrar"]);
  });

  it("Afuera y Adentro llaman a setView y aria-pressed sigue la vista activa", async () => {
    renderOverlay();
    const out = await screen.findByRole("button", { name: "Afuera" });
    const inside = screen.getByRole("button", { name: "Adentro" });
    expect(out).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(inside);
    expect(controller.setView).toHaveBeenLastCalledWith("in");
    expect(inside).toHaveAttribute("aria-pressed", "true");
    expect(out).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(out);
    expect(controller.setView).toHaveBeenLastCalledWith("out");
    expect(out).toHaveAttribute("aria-pressed", "true");
  });

  it("Sin techo alterna setRoofVisible, aria-pressed y el texto", async () => {
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Sin techo" }));
    expect(controller.setRoofVisible).toHaveBeenLastCalledWith(false);
    const withRoof = screen.getByRole("button", { name: "Con techo" });
    expect(withRoof).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(withRoof);
    expect(controller.setRoofVisible).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Sin techo" })).toHaveAttribute("aria-pressed", "false");
  });

  it("Vaciar alterna setFurnitureVisible, aria-pressed y el texto; arranca amoblado", async () => {
    renderOverlay();
    const empty = await screen.findByRole("button", { name: "Vaciar" });
    expect(empty).toHaveAttribute("aria-pressed", "false");
    expect(controller.setFurnitureVisible).not.toHaveBeenCalled();
    await userEvent.click(empty);
    expect(controller.setFurnitureVisible).toHaveBeenLastCalledWith(false);
    const furnish = screen.getByRole("button", { name: "Amoblar" });
    expect(furnish).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(furnish);
    expect(controller.setFurnitureVisible).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Vaciar" })).toHaveAttribute("aria-pressed", "false");
  });

  it("Vaciar sigue disponible caminando y no cambia el modo", async () => {
    reducedMotion.value = true;
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Caminar" }));
    expect(controller.setWalking).toHaveBeenLastCalledWith(true);
    await userEvent.click(screen.getByRole("button", { name: "Vaciar" }));
    expect(controller.setFurnitureVisible).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
    expect(controller.setWalking).toHaveBeenCalledTimes(1);
  });

  it("sin hasFurniture no muestra Vaciar", async () => {
    controller.hasFurniture = false;
    renderOverlay();
    await screen.findByRole("button", { name: "Sin techo" });
    expect(screen.queryByRole("button", { name: "Vaciar" })).toBeNull();
  });

  it("Bajar cortinas alterna setCurtainsOpen, aria-pressed y el texto", async () => {
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Bajar cortinas" }));
    expect(controller.setCurtainsOpen).toHaveBeenLastCalledWith(false, expect.any(Boolean));
    const raise = screen.getByRole("button", { name: "Subir cortinas" });
    expect(raise).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(raise);
    expect(controller.setCurtainsOpen).toHaveBeenLastCalledWith(true, expect.any(Boolean));
    expect(screen.getByRole("button", { name: "Bajar cortinas" })).toHaveAttribute("aria-pressed", "false");
  });

  it("anima las cortinas por defecto", async () => {
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Bajar cortinas" }));
    expect(controller.setCurtainsOpen).toHaveBeenLastCalledWith(false, true);
  });

  it("con reduced motion pide setCurtainsOpen sin animar", async () => {
    reducedMotion.value = true;
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Bajar cortinas" }));
    expect(controller.setCurtainsOpen).toHaveBeenLastCalledWith(false, false);
  });

  it("sin cortinas en la escena no muestra el botón", async () => {
    controller.hasCurtains = false;
    renderOverlay();
    await screen.findByRole("button", { name: "Afuera" });
    expect(screen.queryByRole("button", { name: /cortinas/ })).not.toBeInTheDocument();
  });

  it("Reintentar vuelve las cortinas a enrolladas", async () => {
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Bajar cortinas" }));
    act(() => mount.mock.calls[0][1].onContextLost());
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("button", { name: "Bajar cortinas" })).toHaveAttribute("aria-pressed", "false");
  });

  it("Cerrar llama a onClose", async () => {
    const onClose = vi.fn();
    renderOverlay(onClose);
    await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Tab y Shift+Tab no salen del diálogo", async () => {
    renderOverlay();
    const out = await screen.findByRole("button", { name: "Afuera" });
    const close = screen.getByRole("button", { name: "Cerrar" });
    close.focus();
    await userEvent.tab();
    expect(out).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(close).toHaveFocus();
  });

  it("Tab con un solo botón (cargando) deja el foco en Cerrar", async () => {
    loadTourSceneMock.mockReturnValue(new Promise(() => {}));
    renderOverlay();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Cerrar" })).toHaveFocus();
  });

  // Tocar el canvas manda el foco a body: la trampa tiene que atraparlo igual.
  // Botones de la página alrededor del portal: sin la trampa, Tab desde body iría a ellos.
  const renderWithPage = () => {
    const before = document.createElement("button");
    before.textContent = "Antes";
    document.body.prepend(before);
    const utils = renderOverlay();
    const after = document.createElement("button");
    after.textContent = "Después";
    document.body.append(after);
    return { ...utils, cleanupPage: () => (before.remove(), after.remove()) };
  };

  it("Tab con el foco en body vuelve al primer botón del diálogo", async () => {
    const { cleanupPage } = renderWithPage();
    onTestFinished(cleanupPage);
    const out = await screen.findByRole("button", { name: "Afuera" });
    (document.activeElement as HTMLElement).blur();
    expect(document.body).toHaveFocus();
    await userEvent.tab();
    expect(out).toHaveFocus();
  });

  it("Shift+Tab con el foco en body va al último botón del diálogo", async () => {
    const { cleanupPage } = renderWithPage();
    onTestFinished(cleanupPage);
    await screen.findByRole("button", { name: "Afuera" });
    (document.activeElement as HTMLElement).blur();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Cerrar" })).toHaveFocus();
  });

  it("si el contexto se pierde con el foco en un control que desaparece, el foco va a Cerrar", async () => {
    renderOverlay();
    const inside = await screen.findByRole("button", { name: "Adentro" });
    inside.focus();
    act(() => mount.mock.calls[0][1].onContextLost());
    expect(inside).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar" })).toHaveFocus();
  });

  it("si la carga falla con el foco fuera del diálogo, el foco va a Cerrar", async () => {
    loadTourSceneMock.mockRejectedValueOnce(new Error("chunk"));
    renderOverlay();
    (document.activeElement as HTMLElement).blur();
    await screen.findByRole("button", { name: "Reintentar" });
    // El foco pasa en un efecto pasivo: puede correr después de que aparezca Reintentar.
    await waitFor(() => expect(screen.getByRole("button", { name: "Cerrar" })).toHaveFocus());
  });

  it("Escape llama a onClose", async () => {
    const onClose = vi.fn();
    renderOverlay(onClose);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("popstate (atrás de Android) llama a onClose", () => {
    const onClose = vi.fn();
    renderOverlay(onClose);
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // El back() del cierre corre en un microtask (ver StrictMode abajo).
  const flushMicrotasks = () => act(async () => {});

  it("al abrir apila una entrada y al cerrar sin popstate la quita", async () => {
    const push = vi.spyOn(history, "pushState");
    const { unmount } = renderOverlay();
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith({ venueTour: true }, "");
    unmount();
    await flushMicrotasks();
    expect(history.back).toHaveBeenCalledTimes(1);
  });

  it("si cerró un popstate no vuelve a ir atrás", async () => {
    const onClose = vi.fn();
    const { unmount } = renderOverlay(onClose);
    window.dispatchEvent(new PopStateEvent("popstate"));
    unmount();
    await flushMicrotasks();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(history.back).not.toHaveBeenCalled();
  });

  // Ruling 10: en dev StrictMode monta, desmonta y vuelve a montar en el mismo tick.
  // Ese desmontaje no debe ir atrás (su popstate cerraría el visor recién abierto)
  // ni apilar una segunda entrada.
  it("en StrictMode apila una sola entrada y no se cierra solo", async () => {
    const push = vi.spyOn(history, "pushState");
    vi.mocked(history.back).mockImplementation(() => {
      setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate")), 0);
    });
    const onClose = vi.fn();
    const { unmount } = render(
      <StrictMode>
        <TourOverlay scene="barbatos" venueName="Barbato's" theme={theme} onClose={onClose} />
      </StrictMode>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(push).toHaveBeenCalledTimes(1);
    expect(history.back).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    await flushMicrotasks();
    expect(history.back).not.toHaveBeenCalled();
  });

  it("fija overflow hidden y restaura el valor previo al desmontar", () => {
    document.body.style.overflow = "clip";
    const { unmount } = renderOverlay();
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("clip");
  });

  it("dispose al desmontar", async () => {
    const { unmount } = renderOverlay();
    await screen.findByRole("button", { name: "Afuera" });
    unmount();
    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });

  it("sin WebGL muestra el fallback y no llama al loader", () => {
    hasWebGLMock.mockReturnValue(false);
    renderOverlay();
    expect(screen.getByText("Tu dispositivo no puede mostrar el recorrido 3D")).toBeInTheDocument();
    expect(loadTourScene).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cerrar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Afuera" })).not.toBeInTheDocument();
  });

  it("si el loader rechaza muestra Reintentar, y reintentar carga y monta", async () => {
    loadTourSceneMock.mockRejectedValueOnce(new Error("chunk"));
    renderOverlay();
    expect(await screen.findByText("No se pudo cargar el recorrido 3D")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Afuera" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await screen.findByRole("button", { name: "Afuera" });
    expect(loadTourScene).toHaveBeenCalledTimes(2);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("si mount tira muestra Reintentar", async () => {
    mount.mockImplementationOnce(() => {
      throw new Error("shader");
    });
    renderOverlay();
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("contexto perdido: libera, muestra Reintentar y reintentar monta de nuevo", async () => {
    renderOverlay();
    await screen.findByRole("button", { name: "Afuera" });
    act(() => mount.mock.calls[0][1].onContextLost());
    expect(controller.dispose).toHaveBeenCalledTimes(1);
    expect(screen.getByText("No se pudo cargar el recorrido 3D")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await screen.findByRole("button", { name: "Afuera" });
    expect(mount).toHaveBeenCalledTimes(2);
    expect(controller.dispose).toHaveBeenCalledTimes(1);
  });

  it("al reintentar vuelve a la vista Afuera con techo", async () => {
    renderOverlay();
    await userEvent.click(await screen.findByRole("button", { name: "Adentro" }));
    await userEvent.click(screen.getByRole("button", { name: "Sin techo" }));
    act(() => mount.mock.calls[0][1].onContextLost());
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("button", { name: "Afuera" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Sin techo" })).toHaveAttribute("aria-pressed", "false");
  });

  it("no monta la escena si se desmonta antes de que termine la carga", async () => {
    let resolve!: (m: TourModule) => void;
    loadTourSceneMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const { unmount } = renderOverlay();
    unmount();
    await act(async () => resolve({ mount }));
    expect(mount).not.toHaveBeenCalled();
  });

  // El efecto de StrictMode corre dos veces: la carga del primero llega tarde y se descarta.
  it("en StrictMode monta una sola vez y la carga vieja se descarta", async () => {
    render(
      <StrictMode>
        <TourOverlay scene="barbatos" venueName="Barbato's" theme={theme} onClose={vi.fn()} />
      </StrictMode>,
    );
    await screen.findByRole("button", { name: "Afuera" });
    expect(loadTourScene).toHaveBeenCalledTimes(2);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(controller.dispose).not.toHaveBeenCalled();
  });

  describe("caminar", () => {
    // Se espera la escena con reloj real (findBy) y recién ahí se congela el tiempo.
    const renderReady = async () => {
      const utils = renderOverlay();
      await screen.findByRole("button", { name: "Afuera" });
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      return utils;
    };
    const click = (name: string) => act(() => fireEvent.click(screen.getByRole("button", { name })));
    const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
    const veil = () => screen.getByTestId("walk-veil");

    it("sin canWalk no muestra Caminar", async () => {
      controller.canWalk = false;
      renderOverlay();
      await screen.findByRole("button", { name: "Afuera" });
      expect(screen.queryByRole("button", { name: "Caminar" })).not.toBeInTheDocument();
    });

    it("Caminar funde, entra y pasa a Vista aérea con aria-pressed", async () => {
      await renderReady();
      expect(screen.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
      expect(veil()).toHaveAttribute("data-state", "clear");
      click("Caminar");
      expect(veil()).toHaveAttribute("data-state", "opaque");
      expect(controller.setWalking).not.toHaveBeenCalled();
      advance(FADE_MS);
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(controller.setWalking).toHaveBeenCalledWith(true);
      expect(screen.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
      expect(veil()).toHaveAttribute("data-state", "clear");
      // Caminando ninguna vista aérea está activa.
      expect(screen.getByRole("button", { name: "Afuera" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("button", { name: "Adentro" })).toHaveAttribute("aria-pressed", "false");
    });

    it("Vista aérea vuelve y restaura Afuera pressed", async () => {
      await renderReady();
      click("Caminar");
      advance(FADE_MS);
      click("Vista aérea");
      expect(veil()).toHaveAttribute("data-state", "opaque");
      advance(FADE_MS);
      expect(controller.setWalking).toHaveBeenLastCalledWith(false);
      expect(screen.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("button", { name: "Afuera" })).toHaveAttribute("aria-pressed", "true");
      expect(veil()).toHaveAttribute("data-state", "clear");
    });

    it("con reduced motion entra sin fundido", async () => {
      reducedMotion.value = true;
      await renderReady();
      const states: (string | null)[] = [];
      const observer = new MutationObserver(() => states.push(veil().getAttribute("data-state")));
      observer.observe(veil(), { attributes: true, attributeFilter: ["data-state"] });
      onTestFinished(() => observer.disconnect());
      click("Caminar");
      expect(controller.setWalking).toHaveBeenCalledWith(true);
      expect(screen.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
      advance(FADE_MS);
      await act(async () => {});
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(veil()).toHaveAttribute("data-state", "clear");
      expect(states).not.toContain("opaque");
    });

    it("Adentro caminando sale del modo y va a Adentro", async () => {
      await renderReady();
      click("Caminar");
      advance(FADE_MS);
      controller.setView.mockClear();
      click("Adentro");
      expect(veil()).toHaveAttribute("data-state", "opaque");
      expect(controller.setView).not.toHaveBeenCalled();
      advance(FADE_MS);
      expect(controller.setView).toHaveBeenCalledTimes(1);
      expect(controller.setView).toHaveBeenCalledWith("in");
      // El motor sale del modo con setView: no hace falta setWalking(false).
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("button", { name: "Adentro" })).toHaveAttribute("aria-pressed", "true");
      expect(veil()).toHaveAttribute("data-state", "clear");
    });

    it("un segundo toque durante el fundido se ignora", async () => {
      await renderReady();
      click("Caminar");
      click("Caminar");
      advance(FADE_MS);
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(controller.setWalking).toHaveBeenCalledWith(true);
      expect(screen.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
      advance(FADE_MS);
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
    });

    it("cerrar durante el fundido no llama a setWalking", async () => {
      const { unmount } = await renderReady();
      click("Caminar");
      unmount();
      expect(controller.dispose).toHaveBeenCalledTimes(1);
      // El corte pendiente se cancela, no solo cae sobre un controllerRef ya vacío.
      expect(vi.getTimerCount()).toBe(0);
      advance(FADE_MS);
      expect(controller.setWalking).not.toHaveBeenCalled();
      expect(controller.setView).not.toHaveBeenCalled();
    });

    it("Reintentar vuelve a vista aérea", async () => {
      await renderReady();
      click("Caminar");
      advance(FADE_MS);
      act(() => mount.mock.calls[0][1].onContextLost());
      vi.useRealTimers();
      await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(await screen.findByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("button", { name: "Afuera" })).toHaveAttribute("aria-pressed", "true");
      expect(veil()).toHaveAttribute("data-state", "clear");
    });

    it("Reintentar durante el fundido cancela la transición", async () => {
      await renderReady();
      click("Caminar");
      act(() => mount.mock.calls[0][1].onContextLost());
      click("Reintentar");
      advance(FADE_MS);
      expect(controller.setWalking).not.toHaveBeenCalled();
      expect(veil()).toHaveAttribute("data-state", "clear");
    });

    it("Afuera durante el fundido de entrada se ignora y la entrada termina", async () => {
      await renderReady();
      click("Caminar");
      click("Afuera");
      advance(FADE_MS);
      expect(controller.setView).not.toHaveBeenCalled();
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(controller.setWalking).toHaveBeenCalledWith(true);
      expect(screen.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
      expect(veil()).toHaveAttribute("data-state", "clear");
    });

    it("contexto perdido durante el fundido cancela la transición", async () => {
      await renderReady();
      click("Caminar");
      act(() => mount.mock.calls[0][1].onContextLost());
      expect(vi.getTimerCount()).toBe(0);
      expect(veil()).toHaveAttribute("data-state", "clear");
      advance(FADE_MS);
      expect(controller.setWalking).not.toHaveBeenCalled();
    });

    it("contexto perdido caminando vuelve a vista aérea (Escape cierra aunque recién se soltó el lock)", async () => {
      const onClose = vi.fn();
      renderOverlay(onClose);
      await screen.findByRole("button", { name: "Afuera" });
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      click("Caminar");
      advance(FADE_MS);
      click("Vista aérea");
      act(() => mount.mock.calls[0][1].onContextLost());
      expect(vi.getTimerCount()).toBe(0);
      expect(veil()).toHaveAttribute("data-state", "clear");
      expect(controller.setWalking).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos")).toBeInTheDocument();
      // Sin `walking` el filtro de Escape no corre: el listener de pointerlockchange ya no está.
      dispatchAt(new Event("pointerlockchange"), 1000);
      dispatchAt(escape(), 1100);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    const escape = () => new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true });
    const dispatchAt = (event: Event, timeStamp: number) => {
      Object.defineProperty(event, "timeStamp", { value: timeStamp });
      act(() => {
        document.dispatchEvent(event);
      });
    };
    const startWalking = async (onClose = vi.fn()) => {
      renderOverlay(onClose);
      await screen.findByRole("button", { name: "Afuera" });
      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      click("Caminar");
      advance(FADE_MS);
      return onClose;
    };

    it("con teléfono vertical el aviso aparece y Vista aérea y Cerrar siguen respondiendo", async () => {
      mockPhonePortrait();
      const onClose = await startWalking();
      expect(screen.getByRole("alert")).toHaveTextContent("Girá el teléfono para caminar");
      // La barra no queda debajo del aviso.
      expect(screen.getByRole("alert").contains(screen.getByRole("button", { name: "Vista aérea" }))).toBe(false);
      click("Vista aérea");
      advance(FADE_MS);
      expect(controller.setWalking).toHaveBeenLastCalledWith(false);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      click("Cerrar");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("el texto de abajo cambia caminando", async () => {
      await startWalking();
      expect(screen.queryByText("Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos")).not.toBeInTheDocument();
      expect(screen.getByText("Mover: WASD · Mirar: clic y mouse")).toBeInTheDocument();
      click("Vista aérea");
      advance(FADE_MS);
      expect(screen.getByText("Girar: arrastrá · Zoom: pellizcá · Mover: dos dedos")).toBeInTheDocument();
    });

    it("caminando, W llama a setWalkInput y tocar el canvas cierra la ayuda", async () => {
      localStorage.clear();
      await startWalking();
      expect(screen.getByRole("status")).toHaveTextContent("Caminá con W A S D");
      act(() => fireEvent.pointerDown(screen.getByTestId("tour-canvas-host")));
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      act(() => fireEvent.keyDown(document, { code: "KeyW" }));
      expect(controller.setWalkInput).toHaveBeenLastCalledWith(0, 1);
    });

    it("Escape que solo suelta el pointer lock no cierra", async () => {
      const onClose = await startWalking();
      dispatchAt(new Event("pointerlockchange"), 1000);
      dispatchAt(escape(), 1100);
      expect(onClose).not.toHaveBeenCalled();
      dispatchAt(escape(), 1200);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("Escape más de 500 ms después de soltar el lock cierra", async () => {
      const onClose = await startWalking();
      dispatchAt(new Event("pointerlockchange"), 1000);
      dispatchAt(escape(), 1501);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("Escape con pointer lock activo no cierra", async () => {
      const onClose = await startWalking();
      Object.defineProperty(document, "pointerLockElement", { value: screen.getByTestId("tour-canvas-host"), configurable: true });
      onTestFinished(() => {
        // @ts-expect-error volver al estado de jsdom
        delete document.pointerLockElement;
      });
      dispatchAt(escape(), 5000);
      expect(onClose).not.toHaveBeenCalled();
    });

    it("en vista aérea W no llama a setWalkInput", async () => {
      const added: string[] = [];
      const original = document.addEventListener.bind(document);
      vi.spyOn(document, "addEventListener").mockImplementation((type: string, ...rest: unknown[]) => {
        added.push(type);
        return (original as (...args: unknown[]) => void)(type, ...rest);
      });
      renderOverlay();
      await screen.findByRole("button", { name: "Afuera" });
      const afterMount = added.length;
      act(() => fireEvent.keyDown(document, { code: "KeyW" }));
      act(() => fireEvent.keyUp(document, { code: "KeyW" }));
      expect(controller.setWalkInput).not.toHaveBeenCalled();
      expect(added).not.toContain("keyup");
      expect(added).not.toContain("pointerlockchange");
      expect(added.length).toBe(afterMount);
    });
  });
});

describe("TourOverlay en pantalla baja", () => {
  // Reloj falso desde el render: la escena mockeada llega con microtareas (act las vacía).
  const renderShortReady = async (short: boolean) => {
    const screenSize = mockShortScreen(short);
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const utils = renderOverlay();
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Afuera" })).toBeInTheDocument();
    return { ...utils, screenSize };
  };
  const hint = () => screen.getByTestId("tour-hint");
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const click = (name: string) => act(() => fireEvent.click(screen.getByRole("button", { name })));

  it("el texto de abajo se oculta a los 4 s en pantalla baja", async () => {
    await renderShortReady(true);
    expect(hint()).toHaveAttribute("data-state", "shown");
    advance(HINT_MS - 1);
    expect(hint()).toHaveAttribute("data-state", "shown");
    advance(1);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    expect(hint()).toHaveClass("pointer-events-none", "invisible", "opacity-0");
  });

  it("reaparece al pasar a caminar y se vuelve a ocultar", async () => {
    await renderShortReady(true);
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    click("Caminar");
    advance(FADE_MS);
    expect(hint()).toHaveAttribute("data-state", "shown");
    expect(hint()).toHaveTextContent("Mover: WASD");
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    click("Vista aérea");
    advance(FADE_MS);
    expect(hint()).toHaveAttribute("data-state", "shown");
    expect(hint()).toHaveTextContent("Girar: arrastrá");
  });

  it("volver a vista aérea antes de 4 s caminando muestra el texto aéreo 4 s más", async () => {
    await renderShortReady(true);
    advance(HINT_MS);
    click("Caminar");
    advance(FADE_MS);
    advance(1000);
    click("Vista aérea");
    advance(FADE_MS);
    expect(hint()).toHaveAttribute("data-state", "shown");
    expect(hint()).toHaveTextContent("Girar: arrastrá");
    advance(HINT_MS - 1);
    expect(hint()).toHaveAttribute("data-state", "shown");
    advance(1);
    expect(hint()).toHaveAttribute("data-state", "hidden");
  });

  it("tras un error y Reintentar el texto vuelve a verse 4 s", async () => {
    await renderShortReady(true);
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    act(() => mount.mock.calls[0][1].onContextLost());
    click("Reintentar");
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Afuera" })).toBeInTheDocument();
    expect(hint()).toHaveAttribute("data-state", "shown");
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
  });

  it("baja → alta → baja vuelve a mostrar el texto 4 s", async () => {
    const { screenSize } = await renderShortReady(true);
    advance(HINT_MS);
    act(() => screenSize.set(false));
    act(() => screenSize.set(true));
    expect(hint()).toHaveAttribute("data-state", "shown");
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
  });

  it("no corre el reloj mientras carga la escena", () => {
    mockShortScreen(true);
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    loadTourSceneMock.mockReturnValue(new Promise(() => {}));
    renderOverlay();
    advance(HINT_MS * 3);
    expect(hint()).toHaveAttribute("data-state", "shown");
  });

  it("en pantalla alta queda siempre visible", async () => {
    await renderShortReady(false);
    advance(HINT_MS * 3);
    expect(hint()).toHaveAttribute("data-state", "shown");
    expect(hint()).not.toHaveClass("invisible");
  });

  it("sin matchMedia se trata como pantalla alta", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    renderOverlay();
    await act(async () => {});
    advance(HINT_MS * 3);
    expect(hint()).toHaveAttribute("data-state", "shown");
  });

  it("al pasar de alta a baja empieza a contar y al volver a alta reaparece", async () => {
    const { screenSize } = await renderShortReady(false);
    act(() => screenSize.set(true));
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    act(() => screenSize.set(false));
    expect(hint()).toHaveAttribute("data-state", "shown");
  });

  it("anima el fundido por defecto", async () => {
    await renderShortReady(true);
    expect(hint().className).toMatch(/transition-\[opacity,visibility\]/);
  });

  it("con reduced motion se oculta sin transición", async () => {
    reducedMotion.value = true;
    await renderShortReady(true);
    advance(HINT_MS);
    expect(hint()).toHaveAttribute("data-state", "hidden");
    expect(hint().className).not.toMatch(/transition/);
  });

  it("al desmontar se limpian el reloj del texto y el listener de matchMedia", async () => {
    const { unmount, screenSize } = await renderShortReady(true);
    expect(screenSize.listeners()).toBeGreaterThan(0);
    // Otro timer ajeno al texto queda vivo igual en pantalla alta: se mide solo el del texto.
    const pending = vi.getTimerCount();
    unmount();
    expect(vi.getTimerCount()).toBe(pending - 1);
    expect(screenSize.listeners()).toBe(0);
  });

  it("la barra flota sobre el canvas, que ocupa todo el diálogo", async () => {
    await renderShortReady(true);
    const toolbar = screen.getByTestId("tour-toolbar");
    const host = screen.getByTestId("tour-canvas-host");
    expect(toolbar.contains(host)).toBe(false);
    expect(host.parentElement).toHaveClass("absolute", "inset-0");
    expect(hint()).toHaveClass("absolute", "pointer-events-none");
  });
});

// matchMedia con solo `(max-height: 500px)` controlable y listeners de `change` contados.
function mockShortScreen(initial: boolean) {
  let short = initial;
  const listeners = new Set<() => void>();
  window.matchMedia = ((query: string) =>
    ({
      get matches() {
        return query === "(max-height: 500px)" ? short : false;
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => {
        if (query === "(max-height: 500px)") listeners.add(fn);
      },
      removeEventListener: (_: string, fn: () => void) => {
        listeners.delete(fn);
      },
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
  onTestFinished(() => {
    // @ts-expect-error restaurar el estado de jsdom (sin matchMedia)
    delete window.matchMedia;
  });
  return {
    set(value: boolean) {
      short = value;
      for (const fn of [...listeners]) fn();
    },
    listeners: () => listeners.size,
  };
}

// Teléfono en vertical para useWalkEnvironment; se borra al terminar el test.
function mockPhonePortrait() {
  const on = new Set(["(pointer: coarse)", "(orientation: portrait)"]);
  window.matchMedia = ((query: string) =>
    ({ matches: on.has(query), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList) as typeof window.matchMedia;
  Object.defineProperty(window.screen, "width", { value: 412, configurable: true });
  Object.defineProperty(window.screen, "height", { value: 915, configurable: true });
  onTestFinished(() => {
    // @ts-expect-error restaurar el estado de jsdom (sin matchMedia)
    delete window.matchMedia;
  });
}

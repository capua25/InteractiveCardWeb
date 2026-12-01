import { render, screen, waitFor } from "@testing-library/react";
import { AnimatePresence } from "motion/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Envelope } from "@/components/envelope/Envelope";

const reduced = vi.hoisted(() => ({ value: false }));
vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => reduced.value,
}));

// Deja correr unos frames reales del loop (jsdom anima con requestAnimationFrame).
const frames = () => new Promise((resolve) => setTimeout(resolve, 200));

describe("Envelope", () => {
  afterEach(() => {
    reduced.value = false;
  });

  it("muestra la leyenda y un botón con label accesible", () => {
    render(<Envelope venueName="Salón X" onOpen={() => {}} />);
    expect(screen.getByRole("button", { name: "Abrir la invitación de Salón X" })).toBeInTheDocument();
    expect(screen.getByText("tocá para abrir")).toBeInTheDocument();
  });

  it("muestra el logo cuando hay uno", () => {
    render(<Envelope venueName="Salón X" logo="/venues/x/logo.svg" onOpen={() => {}} />);
    expect(screen.getByAltText("Logo de Salón X")).toBeInTheDocument();
  });

  it("llama a onOpen al hacer click", async () => {
    const onOpen = vi.fn();
    render(<Envelope venueName="Salón X" onOpen={onOpen} />);
    await userEvent.click(screen.getByRole("button", { name: /Abrir la invitación/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([["{Enter}"], [" "]])("se abre con el teclado (%s)", async (key) => {
    const onOpen = vi.fn();
    render(<Envelope venueName="Salón X" onOpen={onOpen} />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: /Abrir la invitación/ })).toHaveFocus();
    await userEvent.keyboard(key);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("sin reduced motion el sobre flota en reposo (loop idle activo)", async () => {
    render(<Envelope venueName="Salón X" onOpen={() => {}} />);
    await frames();
    expect(screen.getByTestId("envelope-body").style.transform).not.toBe("");
    // El área de toque no se mueve: flota solo la capa visual.
    expect(screen.getByRole("button", { name: /Abrir la invitación/ }).style.transform).toBe("");
  });

  it("con reduced motion el sobre queda quieto: sin loop idle ni pulso del texto", async () => {
    reduced.value = true;
    render(<Envelope venueName="Salón X" onOpen={() => {}} />);
    await frames();
    expect(screen.getByTestId("envelope-body").style.transform).toBe("");
    expect(screen.getByText("tocá para abrir").style.opacity).toBe("");
  });

  describe("transición carta → página", () => {
    function renderPresence() {
      const ui = (show: boolean) => (
        <AnimatePresence>{show ? <Envelope key="e" venueName="Salón X" onOpen={() => {}} /> : null}</AnimatePresence>
      );
      const view = render(ui(true));
      return { close: () => view.rerender(ui(false)) };
    }

    it("al abrir, la carta pasa a pantalla completa y el overlay se desmonta al terminar", async () => {
      const { close } = renderPresence();
      const overlay = screen.getByTestId("envelope-overlay");
      expect(overlay).toHaveAttribute("data-phase", "idle");
      close();
      await waitFor(() => expect(screen.getByTestId("envelope-overlay")).toHaveAttribute("data-phase", "expanding"), {
        timeout: 4000,
      });
      // La carta queda por encima del frente y la solapa mientras crece.
      expect(screen.getByTestId("envelope-letter").className).toContain("z-20");
      await waitFor(() => expect(screen.queryByTestId("envelope-overlay")).not.toBeInTheDocument(), {
        timeout: 5000,
      });
      expect(screen.queryByRole("button", { name: /Abrir la invitación/ })).not.toBeInTheDocument();
    }, 10_000);

    it("con reduced motion hace solo un fundido corto, sin fase de pantalla completa", async () => {
      reduced.value = true;
      const { close } = renderPresence();
      close();
      await waitFor(() => expect(screen.getByTestId("envelope-overlay")).toHaveAttribute("data-phase", "fading"));
      expect(screen.getByTestId("envelope-overlay").getAttribute("data-phase")).not.toBe("expanding");
      await waitFor(() => expect(screen.queryByTestId("envelope-overlay")).not.toBeInTheDocument(), {
        timeout: 2000,
      });
    });
  });
});

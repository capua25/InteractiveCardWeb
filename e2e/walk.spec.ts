import { expect, test, type Page } from "@playwright/test";
import { TIER_BUDGETS } from "../src/tour/engine/budgets";
import { openTour, readPose } from "./helpers";

type Point = { x: number; y: number };

// Toque real por el protocolo de DevTools: un dedo propio (su pointerId), sin pasar por el mouse.
async function touchDrag(page: Page, from: Point, to: Point, holdMs: number) {
  const cdp = await page.context().newCDPSession(page);
  const STEPS = 8;
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...from, id: 1 }] });
    for (let i = 1; i <= STEPS; i += 1) {
      const t = i / STEPS;
      const point = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, id: 1 };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    }
    await page.waitForTimeout(holdMs);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

test("Caminar en vertical muestra el aviso; en horizontal aparece el joystick y caminar mueve la cámara", async ({ page }) => {
  const dialog = await openTour(page);
  const canvas = dialog.locator("canvas");
  await dialog.getByRole("button", { name: "Caminar" }).tap();

  await expect(dialog.getByRole("alert")).toHaveText("Girá el teléfono para caminar");
  await expect(dialog.getByRole("button", { name: "Vista aérea" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cerrar" })).toBeVisible();

  await page.setViewportSize({ width: 915, height: 412 });
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  const joystick = dialog.getByTestId("walk-joystick");
  await expect(joystick).toBeVisible();

  await expect(canvas).toHaveAttribute("data-walk-pose", /.+/);
  const start = (await readPose(canvas))!;
  const box = (await joystick.boundingBox())!;
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await touchDrag(page, center, { x: center.x, y: center.y - 40 }, 600);
  // Spawn con yaw 0 (mirando a −z): adelante baja z.
  await expect.poll(async () => (await readPose(canvas))!.z).toBeLessThan(start.z);

  await dialog.getByRole("button", { name: "Vista aérea" }).tap();
  await expect(dialog.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
  await expect(canvas).not.toHaveAttribute("data-walk-pose");
  await expect.poll(async () => Number(await canvas.getAttribute("data-draw-calls"))).toBeGreaterThan(0);
  const drawCalls = Number(await canvas.getAttribute("data-draw-calls"));
  test.info().annotations.push({ type: "draw-calls", description: String(drawCalls) });
  const tier = (await canvas.getAttribute("data-quality")) as keyof typeof TIER_BUDGETS;
  expect(drawCalls).toBeLessThanOrEqual(TIER_BUDGETS[tier].drawCalls);
});

test.describe("con prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("con reduced motion entra y sale sin fundido", async ({ page }) => {
    const dialog = await openTour(page);
    const veil = dialog.getByTestId("walk-veil");
    await dialog.getByRole("button", { name: "Caminar" }).tap();
    // Foto inmediata: con fundido el velo estaría `opaque` durante FADE_MS.
    expect(await veil.getAttribute("data-state")).not.toBe("opaque");
    await expect(dialog.getByRole("button", { name: "Vista aérea" })).toBeVisible();

    await dialog.getByRole("button", { name: "Vista aérea" }).tap();
    expect(await veil.getAttribute("data-state")).not.toBe("opaque");
    await expect(dialog.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
  });
});

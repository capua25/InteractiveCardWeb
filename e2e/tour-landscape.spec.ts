import { expect, test, type Locator, type Page } from "@playwright/test";
import { openTour } from "./helpers";

// Teléfono en horizontal: el 3D ocupa toda la pantalla y la barra y el texto de abajo flotan.
const SIZES = [
  { width: 915, height: 412 },
  { width: 640, height: 360 },
];

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return rect!;
}

async function expectFullScreenCanvas(page: Page, dialog: Locator) {
  const viewport = page.viewportSize()!;
  const host = await box(dialog.getByTestId("tour-canvas-host"));
  expect(Math.abs(host.height - viewport.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(host.width - viewport.width)).toBeLessThanOrEqual(1);
}

for (const size of SIZES) {
  test(`en ${size.width}×${size.height} el canvas ocupa la pantalla, la barra va en una fila y el texto de abajo se oculta`, async ({ page }) => {
    await page.setViewportSize(size);
    const dialog = await openTour(page);
    await expectFullScreenCanvas(page, dialog);

    const toolbar = dialog.getByTestId("tour-toolbar");
    const buttons = toolbar.getByRole("button");
    await expect(buttons).toHaveCount(6);
    const tops = await buttons.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    expect((await box(toolbar)).height).toBeLessThanOrEqual(64);
    // Entran los 6 sin desplazar la barra.
    expect(await toolbar.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    for (const button of await buttons.all()) expect((await box(button)).height).toBeGreaterThanOrEqual(44);

    const hint = dialog.getByTestId("tour-hint");
    await expect(hint).toBeVisible();
    await page.waitForTimeout(4500);
    await expect(hint).toBeHidden({ timeout: 2000 });
  });

  test(`en ${size.width}×${size.height} caminando el joystick entra entero y la ayuda queda debajo de la barra`, async ({ page }) => {
    await page.setViewportSize(size);
    const dialog = await openTour(page);
    await dialog.getByRole("button", { name: "Caminar" }).tap();
    await expect(dialog.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
    await expectFullScreenCanvas(page, dialog);

    const joystick = dialog.getByTestId("walk-joystick");
    await expect(joystick).toBeVisible();
    const stick = await box(joystick);
    expect(stick.x).toBeGreaterThanOrEqual(0);
    expect(stick.y).toBeGreaterThanOrEqual(0);
    expect(stick.x + stick.width).toBeLessThanOrEqual(size.width);
    expect(stick.y + stick.height).toBeLessThanOrEqual(size.height);

    const toolbar = await box(dialog.getByTestId("tour-toolbar"));
    const help = dialog.getByRole("status");
    await expect(help).toBeVisible();
    expect((await box(help)).y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);

    // El texto de caminar aparece de nuevo y se vuelve a ir.
    const hint = dialog.getByTestId("tour-hint");
    await expect(hint).toHaveText(/Mover: joystick/);
    await expect(hint).toBeVisible();
    await page.waitForTimeout(4500);
    await expect(hint).toBeHidden({ timeout: 2000 });
    await expect(joystick).toBeVisible();
  });
}

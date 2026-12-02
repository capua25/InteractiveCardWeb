import { expect, test, type Locator, type Page } from "@playwright/test";
import { openTour, readPose } from "./helpers";

// Corre solo en el proyecto `desktop-chrome` (mouse y teclado, sin pantalla táctil).

test("WASD mueve y arrastrar con el mouse gira", async ({ page }) => {
  let dialog = await openTour(page, "click");
  const canvas = dialog.locator("canvas");
  await dialog.getByRole("button", { name: "Caminar" }).click();
  await expect(dialog.getByRole("button", { name: "Vista aérea" })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-walk-pose", /.+/);

  const start = (await readPose(canvas))!;
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(500);
  await page.keyboard.up("KeyW");
  await expect.poll(async () => (await readPose(canvas))!.z).not.toBe(start.z);

  // Arrastre (no clic): no pide pointer lock, gira por el fallback de arrastre.
  const walked = (await readPose(canvas))!;
  const box = (await canvas.boundingBox())!;
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 120, from.y, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await readPose(canvas))!.yaw).not.toBe(walked.yaw);

  // Sin lock, el primer Escape cierra el visor.
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Recorrer el salón" }).click();
  dialog = page.getByRole("dialog", { name: "Recorrido 3D de Barbato's" });
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Caminar" })).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.locator("canvas")).not.toHaveAttribute("data-walk-pose");
});

// Camina con WASD y arrastre del mouse hasta (x, z): gira hacia el punto (adelante = (−sin yaw, −cos yaw)) y avanza.
async function walkTo(page: Page, canvas: Locator, x: number, z: number) {
  const box = (await canvas.boundingBox())!;
  const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const DRAG_LOOK = 0.005; // rad por píxel
  for (let leg = 0; leg < 6; leg += 1) {
    const p = (await readPose(canvas))!;
    if (Math.hypot(x - p.x, z - p.z) < 0.25) return;
    const target = Math.atan2(-(x - p.x), -(z - p.z));
    for (let k = 0; k < 6; k += 1) {
      const yaw = (await readPose(canvas))!.yaw;
      const d = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
      if (Math.abs(d) < 0.03) break;
      const dx = Math.max(-380, Math.min(380, -d / DRAG_LOOK));
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x + dx, c.y, { steps: 6 });
      await page.mouse.up();
    }
    await page.keyboard.down("KeyW");
    await expect.poll(async () => {
      const q = (await readPose(canvas))!;
      return Math.hypot(x - q.x, z - q.z);
    }, { timeout: 15_000, intervals: [100] }).toBeLessThan(0.25).catch(() => undefined);
    await page.keyboard.up("KeyW");
  }
}

test("se entra a la cocina por la puerta de madera, que da al salón abierto, y se camina el pasillo hasta su puerta cerrada", async ({ page }) => {
  test.setTimeout(180_000);
  const dialog = await openTour(page, "click");
  const canvas = dialog.locator("canvas");
  await dialog.getByRole("button", { name: "Vaciar" }).click(); // sin mesas el recorrido hasta la barra es directo
  await dialog.getByRole("button", { name: "Caminar" }).click();
  await expect(canvas).toHaveAttribute("data-walk-pose", /.+/);

  // salón abierto → derecho a la puerta de la cocina (z ≈ −0,3; la barra empieza del lado −z de la puerta) → cocina
  for (const [x, z] of [[-3, 3], [-4.5, -0.33], [-8.2, -0.33], [-10.3, -0.6], [-10.8, -3.1], [-13.3, -5.5]] as const) await walkTo(page, canvas, x, z);
  const inKitchen = (await readPose(canvas))!;
  expect(inKitchen.x).toBeLessThan(-12);
  expect(inKitchen.z).toBeLessThan(-3);

  // de vuelta al salón y por el hueco del pasillo (z ≈ 1,05, detrás de la columna acanalada) hasta la puerta cerrada del fondo (x ≈ −13,8)
  for (const [x, z] of [[-10.8, -3.1], [-10.3, -0.6], [-8.2, -0.33], [-8.2, 1.05], [-9.6, 1.05], [-13.2, 1.05]] as const) await walkTo(page, canvas, x, z);
  const inCorridor = (await readPose(canvas))!;
  expect(inCorridor.x).toBeLessThan(-12.5);
  expect(inCorridor.x).toBeGreaterThan(-13.8); // la puerta cierra el paso
  expect(Math.abs(inCorridor.z - 1.05)).toBeLessThan(0.6);

  // seguir empujando hacia −x no atraviesa la puerta ni entra a los sanitarios
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1200);
  await page.keyboard.up("KeyW");
  expect((await readPose(canvas))!.x).toBeGreaterThan(-13.8);
});

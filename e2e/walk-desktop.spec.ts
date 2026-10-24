import { expect, test } from "@playwright/test";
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

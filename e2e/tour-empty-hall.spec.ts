import { expect, test } from "@playwright/test";
import { openTour, readPose } from "./helpers";

// "Vaciar" esconde mesas, sillas y alfombra: el 3D cambia (menos triángulos) y la cámara no se mueve.
test("Vaciar y Amoblar alternan el salón sin mover la cámara ni la persona", async ({ page }) => {
  const dialog = await openTour(page);
  const canvas = dialog.locator("canvas");
  const triangles = async () => Number(await canvas.getAttribute("data-triangles"));
  await expect.poll(triangles).toBeGreaterThan(0);

  const furnishedTriangles = await triangles();
  const empty = dialog.getByRole("button", { name: "Vaciar" });
  await expect(empty).toHaveAttribute("aria-pressed", "false");
  await empty.tap();
  const furnish = dialog.getByRole("button", { name: "Amoblar" });
  await expect(furnish).toHaveAttribute("aria-pressed", "true");
  await expect.poll(triangles).toBeLessThan(furnishedTriangles);
  const emptyTriangles = await triangles();

  await furnish.tap();
  await expect(dialog.getByRole("button", { name: "Vaciar" })).toHaveAttribute("aria-pressed", "false");
  await expect.poll(triangles).toBe(furnishedTriangles);

  // Caminando: el salón vacío se conserva al entrar y la posición no salta al alternar.
  await dialog.getByRole("button", { name: "Vaciar" }).tap();
  await expect.poll(triangles).toBe(emptyTriangles);
  await page.setViewportSize({ width: 915, height: 412 });
  await dialog.getByRole("button", { name: "Caminar" }).tap();
  await expect(canvas).toHaveAttribute("data-walk-pose", /.+/);
  const before = (await readPose(canvas))!;
  // Los triángulos dependen de la vista (caminando se ve distinto que desde arriba): se compara contra el salón vacío caminando.
  const emptyWalkTriangles = await triangles();
  await dialog.getByRole("button", { name: "Amoblar" }).tap();
  await expect.poll(triangles).toBeGreaterThan(emptyWalkTriangles);
  expect(await readPose(canvas)).toEqual(before);
  await expect(dialog.getByRole("button", { name: "Vista aérea" })).toHaveAttribute("aria-pressed", "true");
});

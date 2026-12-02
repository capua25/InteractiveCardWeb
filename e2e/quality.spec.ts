import { expect, test } from "@playwright/test";
import { TIER_BUDGETS } from "../src/tour/engine/budgets";

// `?quality=high|medium|low` fija el nivel (y apaga la bajada automática por FPS). Sin el parámetro, el nivel sale
// del dispositivo: en el headless de Chromium (SwiftShader, WebGL por software) siempre es "low".
async function openTourWith(page: import("@playwright/test").Page, search: string) {
  await page.goto(`/barbatos${search}`);
  await page.getByRole("button", { name: /Abrir la invitación/ }).tap();
  await expect(page.getByRole("heading", { level: 1, name: "Barbato's" })).toBeVisible();
  await page.getByRole("button", { name: "Recorrer el salón" }).tap();
  const dialog = page.getByRole("dialog", { name: "Recorrido 3D de Barbato's" });
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Afuera" })).toBeVisible();
  return dialog.locator("canvas[data-draw-calls]");
}

for (const tier of ["high", "medium", "low"] as const) {
  test(`?quality=${tier}: monta ese nivel y la vista Afuera cabe en su presupuesto`, async ({ page }) => {
    const canvas = await openTourWith(page, `?quality=${tier}`);
    await expect(canvas).toHaveAttribute("data-quality", tier);
    const read = async (name: string) => Number(await canvas.getAttribute(`data-${name}`));
    const measured = { drawCalls: await read("draw-calls"), triangles: await read("triangles"), textureMB: await read("texture-mb") };
    test.info().annotations.push({ type: `renderer-info ${tier}`, description: JSON.stringify(measured) });
    const budget = TIER_BUDGETS[tier];
    expect(measured.drawCalls).toBeGreaterThan(0);
    expect(measured.drawCalls).toBeLessThanOrEqual(budget.drawCalls);
    expect(measured.triangles).toBeLessThanOrEqual(budget.triangles);
    expect(measured.textureMB).toBeLessThanOrEqual(budget.textureMB);
  });
}

test("?quality= inválido se ignora y el nivel sale del dispositivo (SwiftShader: low)", async ({ page }) => {
  const canvas = await openTourWith(page, "?quality=ultra");
  await expect(canvas).toHaveAttribute("data-quality", "low");
});

test("sin ?quality= el headless por software cae en low", async ({ page }) => {
  const canvas = await openTourWith(page, "");
  await expect(canvas).toHaveAttribute("data-quality", "low");
});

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

type Measured = { drawCalls: number; triangles: number; textureMB: number };
const readAll = async (canvas: import("@playwright/test").Locator): Promise<Measured> => {
  const read = async (name: string) => Number(await canvas.getAttribute(`data-${name}`));
  return { drawCalls: await read("draw-calls"), triangles: await read("triangles"), textureMB: await read("texture-mb") };
};

// Cada nivel se mide en las tres situaciones del recorrido: Afuera (vista aérea), Adentro (vista interior) y caminando
// (en horizontal, donde el walker entra). Todas deben caber en el mismo presupuesto del nivel.
for (const tier of ["high", "medium", "low"] as const) {
  test(`?quality=${tier}: monta ese nivel y Afuera, Adentro y caminando caben en su presupuesto`, async ({ page }) => {
    const canvas = await openTourWith(page, `?quality=${tier}`);
    await expect(canvas).toHaveAttribute("data-quality", tier);
    const dialog = page.getByRole("dialog", { name: "Recorrido 3D de Barbato's" });
    const budget = TIER_BUDGETS[tier];
    const check = (view: string, m: Measured) => {
      test.info().annotations.push({ type: `renderer-info ${tier} ${view}`, description: JSON.stringify(m) });
      expect(m.drawCalls, `${view}: draw calls`).toBeGreaterThan(0);
      expect(m.drawCalls, `${view}: draw calls`).toBeLessThanOrEqual(budget.drawCalls);
      expect(m.triangles, `${view}: triangles`).toBeGreaterThan(0);
      expect(m.triangles, `${view}: triangles`).toBeLessThanOrEqual(budget.triangles);
      expect(m.textureMB, `${view}: texture MB`).toBeLessThanOrEqual(budget.textureMB);
    };

    check("afuera", await readAll(canvas));

    const adentro = dialog.getByRole("button", { name: "Adentro" });
    await adentro.tap();
    await expect(adentro).toHaveAttribute("aria-pressed", "true");
    check("adentro", await readAll(canvas));

    await page.setViewportSize({ width: 915, height: 412 });
    await dialog.getByRole("button", { name: "Caminar" }).tap();
    await expect(canvas).toHaveAttribute("data-walk-pose", /.+/);
    check("caminando", await readAll(canvas));
  });
}

test("cada nivel pesa menos que el anterior: triángulos y draw calls de Afuera", async ({ page }) => {
  const afuera: Record<string, Measured> = {};
  for (const tier of ["high", "medium", "low"] as const) {
    const canvas = await openTourWith(page, `?quality=${tier}`);
    await expect(canvas).toHaveAttribute("data-quality", tier);
    afuera[tier] = await readAll(canvas);
  }
  expect(afuera.high.triangles).toBeGreaterThan(afuera.medium.triangles);
  expect(afuera.medium.triangles).toBeGreaterThan(afuera.low.triangles);
  expect(afuera.high.drawCalls).toBeGreaterThanOrEqual(afuera.medium.drawCalls);
  expect(afuera.medium.drawCalls).toBeGreaterThan(afuera.low.drawCalls); // low sin sombras: sin la pasada de sombras
  expect(afuera.high.textureMB).toBeGreaterThanOrEqual(afuera.medium.textureMB);
});

test("?quality= inválido se ignora y el nivel sale del dispositivo (SwiftShader: low)", async ({ page }) => {
  const canvas = await openTourWith(page, "?quality=ultra");
  await expect(canvas).toHaveAttribute("data-quality", "low");
});

test("sin ?quality= el headless por software cae en low", async ({ page }) => {
  const canvas = await openTourWith(page, "");
  await expect(canvas).toHaveAttribute("data-quality", "low");
});

import { expect, test } from "@playwright/test";

test.describe("transición del sobre", () => {
  test("la carta ocupa la pantalla y deja la página interactiva sin overlay", async ({ page }) => {
    await page.goto("/salon-ejemplo");
    await page.getByRole("button", { name: /Abrir la invitación/ }).tap();

    const overlay = page.getByTestId("envelope-overlay");
    await expect(overlay).toHaveAttribute("data-phase", /expanding|fading/);
    // La carta termina cubriendo todo el viewport.
    const viewport = page.viewportSize()!;
    await expect
      .poll(async () => {
        const box = await page.getByTestId("envelope-letter").boundingBox();
        return box !== null && box.width >= viewport.width && box.height >= viewport.height;
      })
      .toBe(true);

    // Al terminar el overlay se desmonta: no queda nada que intercepte toques.
    await expect(overlay).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Salón Ejemplo (PLACEHOLDER)" })).toBeVisible();
    const cta = page.getByRole("link", { name: "Consultar disponibilidad" });
    await cta.scrollIntoViewIfNeeded();
    const box = (await cta.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.textContent ?? null,
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    expect(hit).toContain("Consultar disponibilidad");
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  });
});

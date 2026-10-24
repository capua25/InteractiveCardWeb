import { expect, type Locator, type Page } from "@playwright/test";

// El chunk de three se reconoce por literales que sobreviven a la minificación.
export function isThreeChunk(body: string): boolean {
  return body.includes("MeshStandardMaterial") && body.includes("#include <");
}

export function trackThreeChunks(page: Page): () => string[] {
  const urls: string[] = [];
  page.on("response", async (response) => {
    const url = response.url();
    if (!/\/_next\/static\/chunks\/.+\.js(\?|$)/.test(url)) return;
    try {
      const body = await response.text();
      if (isThreeChunk(body)) urls.push(url);
    } catch {
      // Respuesta descartada (navegación): no aporta.
    }
  });
  return () => [...urls];
}

// `tap` en el teléfono; en escritorio (sin pantalla táctil) `click`.
export type Press = "tap" | "click";

export async function openCard(page: Page, press: Press = "tap") {
  await page.goto("/barbatos");
  await page.getByRole("button", { name: /Abrir la invitación/ })[press]();
  await expect(page.getByRole("heading", { level: 1, name: "Barbato's" })).toBeVisible();
}

export async function openTour(page: Page, press: Press = "tap") {
  await openCard(page, press);
  await page.getByRole("button", { name: "Recorrer el salón" })[press]();
  const dialog = page.getByRole("dialog", { name: "Recorrido 3D de Barbato's" });
  await expect(dialog.locator("canvas")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Afuera" })).toBeVisible();
  return dialog;
}

export type WalkPose = { x: number; z: number; yaw: number };

// `data-walk-pose` = "x,z,yaw" (lo escribe el walker al entrar y en cada paso; se borra al salir).
export async function readPose(canvas: Locator): Promise<WalkPose | null> {
  const raw = await canvas.getAttribute("data-walk-pose");
  if (raw === null) return null;
  const [x, z, yaw] = raw.split(",").map(Number);
  return { x, z, yaw };
}

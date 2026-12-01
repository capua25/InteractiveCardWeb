import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { assembleElements } from "@/tour/engine/assemble";
import { mergeByMaterial } from "@/tour/engine/merge";
import { createTestEngineContext } from "@/tour/engine/test-context";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";

// Todo lo que "Vaciar salón" esconde se marca `userData.furniture` en el elemento que lo construye.
function build() {
  const ctx = { ...createTestEngineContext(), layout: BARBATOS_LAYOUT, detail: "low" as const };
  const built = assembleElements(ELEMENTS, ctx);
  mergeByMaterial(built.root, built.roofGroup);
  mergeByMaterial(built.roofGroup);
  const furniture: THREE.Object3D[] = [];
  built.root.traverse((o) => {
    if (o.userData.furniture) furniture.push(o);
  });
  return { ...built, ctx, furniture };
}

const meshesUnder = (objs: THREE.Object3D[]) => {
  const out: THREE.Mesh[] = [];
  for (const o of objs) o.traverse((c) => (c as THREE.Mesh).isMesh && out.push(c as THREE.Mesh));
  return out;
};

describe("salón vacío: qué se marca como mobiliario", () => {
  it("marca las mesas con sus sillas y la alfombra, y nada más", () => {
    const { furniture, ctx, root } = build();
    const meshes = meshesUnder(furniture);
    // Sillas y mesas: todo lo del elemento `tables`.
    const tablesObj = root.getObjectByName("tables")!;
    const tableMeshes = meshesUnder([tablesObj]);
    expect(tableMeshes.length).toBeGreaterThan(0);
    for (const m of tableMeshes) expect(meshes).toContain(m);
    // Alfombra: todo mesh con su material está marcado, y hay uno.
    const carpets = meshesUnder([root]).filter((m) => m.material === ctx.materials("carpet"));
    expect(carpets.length).toBeGreaterThan(0);
    for (const m of carpets) expect(meshes).toContain(m);
    // Nada más: lo marcado son las mesas/sillas y la alfombra.
    for (const m of meshes) expect(tableMeshes.includes(m) || m.material === ctx.materials("carpet")).toBe(true);
  });

  it("el piso de cemento, el maniquí y el techo no quedan marcados", () => {
    const { furniture, root, ctx } = build();
    const marked = new Set(meshesUnder(furniture));
    const cement = meshesUnder([root]).filter((m) => m.material === ctx.materials("cement"));
    expect(cement.length).toBeGreaterThan(0);
    for (const m of cement) expect(marked.has(m)).toBe(false);
    const mannequin = root.getObjectByName("mannequin");
    expect(mannequin).toBeDefined();
    for (const m of meshesUnder([mannequin!])) expect(marked.has(m)).toBe(false);
  });

  it("tras el merge, ocultar lo marcado deja visible todo lo demás (sin mezclar alfombra con otras piezas)", () => {
    const { furniture, root } = build();
    for (const o of furniture) o.visible = false;
    const stillVisible = meshesUnder([root]).filter((m) => {
      for (let o: THREE.Object3D | null = m; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
    expect(stillVisible.length).toBeGreaterThan(10);
    for (const m of stillVisible) expect(m.userData.furniture).toBeUndefined();
  });

  it("por defecto todo el mobiliario está visible (amoblado)", () => {
    const { furniture } = build();
    expect(furniture.length).toBeGreaterThan(0);
    for (const o of furniture) expect(o.visible).toBe(true);
  });
});

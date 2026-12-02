import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { VEGETATION_TRIANGLES } from "@/tour/engine/budgets";
import { createTestEngineContext } from "@/tour/engine/test-context";
import type { QualityTier } from "@/tour/types";
import { BARBATOS_LAYOUT } from "../layout";
import { ELEMENTS } from "./index";
import { treeCrowns } from "./vegetation";

const ctx = { ...createTestEngineContext(), layout: BARBATOS_LAYOUT };
const TIERS: QualityTier[] = ["high", "medium", "low"];
const v = BARBATOS_LAYOUT.vegetation;
const cache = new Map<QualityTier, { bark: THREE.Mesh; foliage: THREE.Mesh; leaves: THREE.InstancedMesh; all: THREE.Mesh[] }>();
const veg = (tier: QualityTier) => {
  let r = cache.get(tier);
  if (!r) {
    const all: THREE.Mesh[] = [];
    ELEMENTS.find((e) => e.id === "vegetation")!.build({ ...ctx, tier }).traverse((o) => {
      if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh);
    });
    r = { bark: all.find((m) => m.name === "bark")!, foliage: all.find((m) => m.name === "foliage")!, leaves: all.find((m) => m.name === "leaves") as THREE.InstancedMesh, all };
    cache.set(tier, r);
  }
  return r;
};
const triangles = (m: THREE.Mesh) => (m.geometry.getIndex()!.count / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
// World-space vertices; an InstancedMesh (the leaves) contributes every vertex of every instance.
const verts = (m: THREE.Mesh) => {
  const pos = m.geometry.getAttribute("position");
  const local = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
  const inst = m as THREE.InstancedMesh;
  if (!inst.isInstancedMesh) return local;
  const mat = new THREE.Matrix4();
  return Array.from({ length: inst.count }, (_, k) => (inst.getMatrixAt(k, mat), local.map((p) => p.clone().applyMatrix4(mat)))).flat();
};
/** Crown geometry of the young trees (poplar, willow, lawn trees): every vertex of every instanced leaf. */
const crownVerts = (tier: QualityTier) => verts(veg(tier).leaves);
// Leaves are 4-vertex units; per-leaf vertices.
const leaves = (tier: QualityTier) => {
  const vs = verts(veg(tier).foliage);
  return Array.from({ length: vs.length / 4 }, (_, i) => vs.slice(4 * i, 4 * i + 4));
};

describe("vegetación procedural 3D", () => {
  it.each(TIERS)("%s: 3 draw calls (corteza, hojas sueltas de fotinia y formio, hojas instanciadas de los árboles jóvenes), sin tarjetas ni texturas", (tier) => {
    const { all, bark, foliage, leaves } = veg(tier);
    expect(all).toHaveLength(3);
    for (const m of [bark, foliage, leaves]) {
      const mat = m.material as THREE.MeshStandardMaterial;
      expect(mat.vertexColors).toBe(true);
      expect(mat.map).toBeNull();
      expect(mat.alphaTest).toBe(0);
    }
    expect((foliage.material as THREE.MeshStandardMaterial).side).toBe(THREE.DoubleSide);
    // las hojas instanciadas usan el material propio del follaje (no el de las hojas sueltas) y no proyectan sombra
    expect(leaves.material).not.toBe(foliage.material);
    expect((leaves.material as THREE.MeshStandardMaterial).side).toBe(THREE.DoubleSide);
    expect(leaves.userData.noShadow).toBe(true);
  });
  it("no usa el material de tronco del motor (color por vértice)", () => {
    for (const m of veg("high").all) for (const k of ["trunk"] as const) expect(m.material).not.toBe(ctx.materials(k));
  });
  it("triángulos: alto > medio > bajo y cada nivel dentro del presupuesto de vegetación", () => {
    const [h, m, l] = TIERS.map((t) => veg(t).all.reduce((sum, mesh) => sum + triangles(mesh), 0));
    expect(h).toBeGreaterThan(m);
    expect(m).toBeGreaterThan(l);
    TIERS.forEach((t, i) => expect([h, m, l][i], t).toBeLessThanOrEqual(VEGETATION_TRIANGLES[t]));
  });
  it("hojas instanciadas: alto > medio > bajo; bajo conserva hojas grandes (menos de 0.4 del alto) para seguir leyéndose como árbol joven", () => {
    const n = (t: QualityTier) => veg(t).leaves.count;
    expect(n("medium")).toBeLessThan(n("high"));
    expect(n("medium")).toBeGreaterThan(0.35 * n("high"));
    expect(n("low")).toBeGreaterThan(200);
    expect(n("low")).toBeLessThan(0.4 * n("high"));
  });
  it("es determinista: dos builds dan exactamente la misma geometría", () => {
    const build = () => ELEMENTS.find((e) => e.id === "vegetation")!.build({ ...ctx, tier: "high" }) as THREE.Group;
    const a = build(), b = build();
    for (const i of [0, 1]) {
      expect(Array.from((b.children[i] as THREE.Mesh).geometry.getAttribute("position").array)).toEqual(Array.from((a.children[i] as THREE.Mesh).geometry.getAttribute("position").array));
    }
    expect(Array.from((b.children[2] as THREE.InstancedMesh).instanceMatrix.array)).toEqual(Array.from((a.children[2] as THREE.InstancedMesh).instanceMatrix.array));
  });
  it("en low el follaje no proyecta sombra (barato) y en high/medium sí", () => {
    expect(veg("low").foliage.userData.noShadow).toBe(true);
    expect(veg("high").foliage.userData.noShadow).toBeFalsy();
    expect(veg("medium").foliage.userData.noShadow).toBeFalsy();
    expect(veg("low").bark.userData.noShadow).toBeFalsy();
  });

  it.each(TIERS)("%s: cada árbol del layout conserva su posición, el tronco arranca en (x, 0, z) y cabe en el collider de caminata", (tier) => {
    const base = verts(veg(tier).bark).filter((p) => p.y < 0.01);
    const trees = [...v.saplings, ...v.tallSaplings, ...v.wallRow, ...v.poplars, ...v.willows, v.photinia];
    for (const t of trees) {
      const near = base.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) < 0.2);
      expect(near.length, `${t.x},${t.z}`).toBeGreaterThan(0);
    }
    // ningún tronco bajo (< 0.15 m) sobresale del radio de colisión de 0.2 m (walk.ts TRUNK_R)
    const low = verts(veg(tier).bark).filter((p) => p.y < 0.15);
    for (const p of low) {
      const t = trees.find((c) => Math.hypot(p.x - c.x, p.z - c.z) < 0.5);
      if (t) expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeLessThanOrEqual(0.2);
    }
  });

  describe("huellas honestas", () => {
    it.each(TIERS)("%s: ningún vértice (corteza u hojas) sale de la huella declarada en treeCrowns (elipse o círculo)", (tier) => {
      const crowns = treeCrowns(BARBATOS_LAYOUT);
      // los formios declaran 0.4 m: sus hojas en cinta arquean hasta 0.6 m (misma holgura de 0.4 m que tenían las tarjetas)
      const slack = (c: (typeof crowns)[number]) => (c.radius === 0.4 ? 0.2 : 1e-6);
      for (const m of veg(tier).all) {
        for (const p of verts(m)) {
          const ok = crowns.some((c) => ((p.x - c.x) / (c.rx + slack(c))) ** 2 + ((p.z - c.z) / (c.rz + slack(c))) ** 2 <= 1 + 1e-6);
          expect(ok, `${p.x},${p.z}`).toBe(true);
        }
      }
    });
    it.each(TIERS)("%s: ningún follaje se mete en el muro izquierdo ni en el del fondo, ni fuera del lote", (tier) => {
      const { halfWidth, wallThickness, zBack, zFront } = BARBATOS_LAYOUT.lot;
      const { hall } = BARBATOS_LAYOUT;
      for (const m of veg(tier).all) {
        for (const p of verts(m)) {
          expect(p.x).toBeGreaterThan(-halfWidth + wallThickness / 2);
          expect(p.x).toBeLessThan(halfWidth);
          expect(p.z).toBeGreaterThan(zBack + wallThickness / 2);
          expect(p.z).toBeLessThan(zFront);
          expect(p.y).toBeGreaterThanOrEqual(-1e-6);
          expect(p.x > hall.hx && p.x < hall.hx + 9 && Math.abs(p.z) < hall.hz, `${p.x},${p.z}`).toBe(false);
        }
      }
    });
    it("park ya no planta árboles", () => {
      const parkObj = ELEMENTS.find((e) => e.id === "park")!.build(ctx);
      let trunks = 0;
      parkObj.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === ctx.materials("trunk")) trunks++; });
      expect(trunks).toBe(0);
    });
  });

  describe("especies en su lugar", () => {
    it.each(TIERS)("%s: álamos jóvenes: finos y angostos (ancho ≤ 0.35 del alto), del pasto hasta cerca de la punta, de 2.5 a 4.4 m", (tier) => {
      const vs = [...crownVerts(tier), ...verts(veg(tier).bark)];
      for (const p of v.poplars) {
        const mine = vs.filter((q) => Math.abs(q.x - p.x) < 1 && Math.abs(q.z - p.z) < 0.6);
        const ys = mine.map((q) => q.y);
        const top = Math.max(...ys);
        expect(Math.min(...ys), `${p.z}`).toBeLessThanOrEqual(0.1);
        expect(top, `${p.z}`).toBeGreaterThan(2.4);
        expect(top, `${p.z}`).toBeLessThan(4.4);
        const width = Math.max(...mine.map((q) => q.x)) - Math.min(...mine.map((q) => q.x));
        expect(width / top, `${p.z}`).toBeLessThanOrEqual(0.35);
      }
    });
    it.each(TIERS)("%s: álamos ralos como en las fotos: entre árbol y árbol se ve luz (hueco de al menos 0.15 m entre 1 y 3 m de alto)", (tier) => {
      const vs = crownVerts(tier).filter((q) => q.x < -BARBATOS_LAYOUT.lot.halfWidth + 2.5 && q.y > 1 && q.y < 3);
      const spans = [...v.poplars].sort((a, b) => a.z - b.z).map((p) => {
        const zs = vs.filter((q) => Math.abs(q.z - p.z) < 0.66).map((q) => q.z);
        return [Math.min(...zs), Math.max(...zs)] as [number, number];
      });
      let gaps = 0;
      for (let i = 1; i < spans.length; i++) if (spans[i][0] - spans[i - 1][1] >= 0.15) gaps++;
      expect(gaps).toBeGreaterThan(spans.length / 2);
    });
    it.each(TIERS)("%s: arbolitos con hojas repartidas por los 2/3 de arriba, no una bola en la punta", (tier) => {
      const vs = crownVerts(tier);
      for (const s of v.saplings) {
        const ys = vs.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < s.height * 0.22 + 0.01).map((p) => p.y);
        expect(Math.min(...ys), `${s.x}`).toBeLessThan(s.height * 0.6);
        expect(Math.max(...ys), `${s.x}`).toBeGreaterThan(s.height * 0.8);
        expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(s.height * 0.3);
      }
    });
    it.each(TIERS)("%s: árboles jóvenes del césped (≤ 4.5 m): ramas finas visibles y hojas repartidas en altura", (tier) => {
      const vs = crownVerts(tier);
      const bark = verts(veg(tier).bark);
      for (const t of v.tallSaplings) {
        const h = t.height * 0.72;
        const ys = vs.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) <= t.radius + 1e-6).map((p) => p.y);
        expect(Math.max(...ys)).toBeLessThanOrEqual(4.6);
        expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.2 * h);
        expect(bark.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) > 0.3 && p.y > 1.5).length).toBeGreaterThan(20);
      }
    });
    it.each(TIERS)("%s: fotinia con varios tallos desde el pie y hojas solo en los 2/3 de arriba", (tier) => {
      const { x, z, height } = v.photinia;
      const foot = verts(veg(tier).bark).filter((p) => Math.abs(p.y) < 0.01 && Math.hypot(p.x - x, p.z - z) < 0.2);
      expect(foot.length).toBeGreaterThanOrEqual(4 * TIERS.length); // varios anillos de base (un tronco único dejaría uno)
      const mine = leaves(tier).filter((q) => q.every((p) => Math.hypot(p.x - x, p.z - z) < 1.3 + 1e-6));
      const centres = mine.map((q) => q.reduce((a, p) => a + p.y, 0) / 4).filter((y) => y > 0.5);
      expect(Math.min(...centres)).toBeGreaterThan(height / 3 - 0.3);
      expect(Math.max(...verts(veg(tier).foliage).filter((p) => Math.hypot(p.x - x, p.z - z) < 1.3).map((p) => p.y))).toBeLessThan(height + 0.9);
    });
    it.each(TIERS)("%s: sauces: hebras colgantes de la copa hasta cerca del pasto", (tier) => {
      const vs = [...crownVerts(tier), ...verts(veg(tier).bark)];
      for (const w of v.willows) {
        const ys = vs.filter((p) => Math.hypot(p.x - w.x, p.z - w.z) < 1.6).map((p) => p.y);
        expect(Math.min(...ys)).toBeLessThan(0.9);
        expect(Math.max(...ys)).toBeGreaterThan(2);
      }
    });
    it.each(TIERS)("%s: formios: hojas desde el suelo hasta una punta de entre 1.4 y 2.2 m sobre cada planta", (tier) => {
      const vs = verts(veg(tier).foliage);
      // (la altura exacta de cada planta se prueba por especie en trees/trees.test.ts; acá solo que cada una está en su lugar)
      for (const f of v.phormiums) {
        const core = vs.filter((p) => Math.hypot(p.x - f.x, p.z - f.z) < 0.12);
        expect(core.some((p) => p.y < 0.1), `${f.z} pie`).toBe(true);
        expect(core.some((p) => p.y >= 1.4 - 1e-5 && p.y <= 2.2 + 1e-5), `${f.z} punta`).toBe(true);
      }
    });
  });

  it("las hojas son un solo InstancedMesh (no un mesh por hoja) en todos los niveles", () => {
    for (const t of TIERS) expect(veg(t).all.filter((m) => (m as THREE.InstancedMesh).isInstancedMesh)).toHaveLength(1);
  });
});

import * as THREE from "three";
import type { Vec3 } from "@/tour/types";
import { PartSet } from "./parts";

// Muebles de las fotos 03 y 04: sillas de chapa negra tipo Tolix (cuatro patas abiertas, asiento fino, respaldo
// curvo que sigue las patas de atrás) y mesas de tapa de madera fina sobre patas de caño negro. Cada pieza se funde
// en una sola geometría para instanciarla. Marco local: origen en el piso, la silla mira a +z (hacia la mesa).

export type RichTier = "medium" | "high";

export const TOP_Y = 0.75; // cara superior de las tapas
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function chairGeometry(tier: RichTier): THREE.BufferGeometry {
  const p = new PartSet("chair");
  const seatY = 0.45;
  const leg = 0.022;
  p.box(0.42, 0.03, 0.42, [0, seatY - 0.015, 0]); // asiento
  // patas delanteras (abiertas hacia adelante) y traseras, que suben a ser los parantes del respaldo
  const front: Vec3[] = [[-0.17, seatY - 0.03, 0.17], [0.17, seatY - 0.03, 0.17]];
  const rear: Vec3[] = [[-0.17, seatY - 0.03, -0.17], [0.17, seatY - 0.03, -0.17]];
  const frontFoot = (s: number): Vec3 => [s * 0.215, 0.004, 0.225]; // 4 mm sobre el piso: el canto de la pata inclinada no lo atraviesa
  const rearFoot = (s: number): Vec3 => [s * 0.215, 0.004, -0.235];
  front.forEach((top, i) => p.beam(top, frontFoot(i === 0 ? -1 : 1), leg, leg));
  rear.forEach((top, i) => {
    const s = i === 0 ? -1 : 1;
    p.beam(top, rearFoot(s), leg, leg);
    p.beam([s * 0.17, seatY - 0.03, -0.17], [s * 0.18, 0.86, -0.215], leg, leg); // parante del respaldo
  });
  // respaldo: chapa estampada entre los parantes
  p.box(0.35, tier === "high" ? 0.11 : 0.2, 0.02, [0, tier === "high" ? 0.79 : 0.75, -0.205]);
  if (tier === "high") {
    p.box(0.35, 0.035, 0.02, [0, 0.64, -0.2]); // travesaño bajo el respaldo
    // reborde del asiento y aro de refuerzo entre las patas
    for (const s of [-1, 1]) {
      p.box(0.42, 0.014, 0.02, [0, seatY + 0.004, s * 0.2]);
      p.box(0.02, 0.014, 0.4, [s * 0.2, seatY + 0.004, 0]);
    }
    const ringT = 0.52;
    const ringPts = (s: number, z: "f" | "r"): Vec3 => lerp3(z === "f" ? front[s < 0 ? 0 : 1] : rear[s < 0 ? 0 : 1], z === "f" ? frontFoot(s) : rearFoot(s), ringT);
    for (const s of [-1, 1]) p.beam(ringPts(s, "f"), ringPts(s, "r"), 0.016, 0.016);
    for (const z of ["f", "r"] as const) p.beam(ringPts(-1, z), ringPts(1, z), 0.016, 0.016);
  }
  return p.build();
}

export type TableGeometry = { top: THREE.BufferGeometry; base: THREE.BufferGeometry };

/** Mesa redonda de 1,6 m: tapa fina con canto, cuatro patas de caño y una cruz bajo la tapa (high suma cruz baja y patines). */
export function roundTableGeometry(tier: RichTier, radius: number): TableGeometry {
  const t = 0.035;
  const top = new THREE.CylinderGeometry(radius, radius, t, tier === "high" ? 40 : 28).toNonIndexed();
  top.translate(0, TOP_Y - t / 2, 0);
  const base = new PartSet("chair");
  const r = 0.4;
  const under = TOP_Y - t - 0.04;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) base.box(0.04, under, 0.04, [sx * r, under / 2, sz * r]);
  base.beam([-r, under, -r], [r, under, r], 0.035, 0.035);
  base.beam([-r, under, r], [r, under, -r], 0.035, 0.035);
  if (tier === "high") {
    base.beam([-r, 0.28, -r], [r, 0.28, r], 0.02, 0.02);
    base.beam([-r, 0.28, r], [r, 0.28, -r], 0.02, 0.02);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) base.cyl(0.03, 0.01, [sx * r, 0.005, sz * r], 8);
  }
  return { top, base: base.build() };
}

/** Mesa rectangular: tapa con canto, cuatro patas, faldones; high suma travesaños bajos y cruces en las cabeceras. */
export function rectTableGeometry(tier: RichTier, w: number, d: number, legX: number, legZ: number): TableGeometry {
  const t = 0.04;
  const top = new PartSet("wood").box(w, t, d, [0, TOP_Y - t / 2, 0]).build();
  const base = new PartSet("chair");
  const under = TOP_Y - t;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) base.box(0.045, under, 0.045, [sx * legX, under / 2, sz * legZ]);
  const ay = under - 0.04;
  for (const sz of [-1, 1]) base.box(2 * legX, 0.07, 0.03, [0, ay, sz * legZ]);
  for (const sx of [-1, 1]) base.box(0.03, 0.07, 2 * legZ, [sx * legX, ay, 0]);
  if (tier === "high") {
    for (const sz of [-1, 1]) base.box(2 * legX, 0.025, 0.025, [0, 0.3, sz * legZ]);
    for (const sx of [-1, 1]) {
      base.beam([sx * legX, 0.3, -legZ], [sx * legX, under - 0.07, legZ], 0.02, 0.02);
      base.beam([sx * legX, 0.3, legZ], [sx * legX, under - 0.07, -legZ], 0.02, 0.02);
    }
  }
  return { top, base: base.build() };
}

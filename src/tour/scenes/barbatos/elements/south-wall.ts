import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { flutedStrips } from "./fluted";

const mid = (a: { z0: number; z1: number }) => (a.z0 + a.z1) / 2;
const len = (a: { z0: number; z1: number }) => a.z1 - a.z0;

// Lo que se ve en el hastial sur (−x) por dentro: marcos y vidrios de los huecos que corta gables.ts, puerta de madera
// de la cocina (abierta, girada hacia adentro de la cocina), paño acanalado, y el split de aire acondicionado en lo alto.
// Las únicas puertas del hastial son el hueco del pasillo (detrás de la columna) y la puerta de la cocina.
// Detrás de los huecos está el interior del anexo (kitchen.ts): cocina, pasillo y vestíbulo.
export const southWall: SceneElement<BarbatosLayout> = {
  id: "south-wall",
  build({ layout: l, primitives: P, tier }) {
    const { hx, wallThickness: T } = l.hall;
    const so = l.south;
    const wallMid = -hx + T / 2;
    const g = new THREE.Group();

    // puerta de la cocina: jambas y dintel de acero; la hoja de madera, con su ventanita esmerilada, está abierta 90°
    // hacia la cocina, pegada a la jamba +z (walk.ts: KITCHEN_DOOR_LEAF)
    const k = so.kitchenDoor;
    const kw = len(k);
    const ft = 0.05;
    const fd = T + 0.06;
    g.add(P.box(fd, k.height, ft, "metal", [wallMid, k.height / 2, k.z0 + ft / 2]));
    g.add(P.box(fd, k.height, ft, "metal", [wallMid, k.height / 2, k.z1 - ft / 2]));
    g.add(P.box(fd, ft, kw, "metal", [wallMid, k.height - ft / 2, mid(k)]));
    const leafLen = kw - 2 * ft - 0.07;
    const leafX = -hx - leafLen / 2 + 0.03; // desde la cara exterior del hastial hacia adentro de la cocina
    const leafZ = k.z1 - ft - 0.04; // bisagra en la jamba +z (junto al tabique): el paso queda del lado de la barra
    const leafH = k.height - ft;
    if (tier === "low") {
      g.add(P.box(leafLen, leafH, 0.05, "wood", [leafX, leafH / 2, leafZ]));
      g.add(P.box(0.28, 0.28, 0.06, "frostedGlass", [leafX - 0.1, 1.45, leafZ]));
    } else {
      // hoja de madera con bastidor: campo hundido, largueros, travesaños (alto, medio y zócalo), ventanita esmerilada con
      // su marco, manija de palanca con roseta de los dos lados y tres bisagras sobre la jamba
      const hinge = leafX + leafLen / 2; // borde de la bisagra (contra el hastial)
      const free = leafX - leafLen / 2; // borde libre
      const stileW = 0.09;
      const part = (name: string, x0: number, x1: number, y0: number, y1: number, thick: number, key: "wood" | "metal" | "frostedGlass" = "wood") => {
        const m = P.box(x1 - x0, y1 - y0, thick, key, [(x0 + x1) / 2, (y0 + y1) / 2, leafZ]);
        m.name = name;
        g.add(m);
      };
      part("leaf-field", free, hinge, 0, leafH, 0.032);
      part("leaf-stile", hinge - stileW, hinge, 0, leafH, 0.05);
      part("leaf-stile", free, free + stileW, 0, leafH, 0.05);
      part("leaf-rail", free, hinge, leafH - 0.09, leafH, 0.05);
      part("leaf-rail", free, hinge, 1.08, 1.18, 0.05);
      part("leaf-rail", free, hinge, 0, 0.2, 0.05);
      // ventanita: vidrio esmerilado y marco fino de madera
      const wx = leafX - 0.1;
      part("leaf-glass", wx - 0.14, wx + 0.14, 1.31, 1.59, 0.04, "frostedGlass");
      for (const [x0, x1, y0, y1] of [[wx - 0.17, wx + 0.17, 1.59, 1.62], [wx - 0.17, wx + 0.17, 1.28, 1.31], [wx - 0.17, wx - 0.14, 1.28, 1.62], [wx + 0.14, wx + 0.17, 1.28, 1.62]] as const) part("leaf-window-frame", x0, x1, y0, y1, 0.056);
      for (const side of [-1, 1]) {
        const zf = leafZ + side * 0.03;
        const hx0 = free + stileW / 2;
        const plate = P.box(0.04, 0.16, 0.008, "metal", [hx0, 1.0, zf]);
        plate.name = "door-handle";
        const lever = P.box(0.13, 0.022, 0.016, "metal", [hx0 + 0.04, 0.96, leafZ + side * 0.04]);
        lever.name = "door-handle";
        g.add(plate, lever);
      }
      for (const hy of [0.25, leafH / 2, leafH - 0.25]) {
        const b = P.cyl(0.013, 0.1, "metal", [hinge - 0.01, hy, leafZ + 0.03], 6);
        b.name = "door-hinge";
        g.add(b);
      }
      // guarnición del lado del salón: cuatro tablas de acero de 5 cm que salen 2 cm de la cara interior del hastial
      const cx = so.innerX + 0.01;
      g.add(P.box(0.02, k.height + 0.05, 0.05, "metal", [cx, (k.height + 0.05) / 2, k.z0 - 0.025]));
      g.add(P.box(0.02, k.height + 0.05, 0.05, "metal", [cx, (k.height + 0.05) / 2, k.z1 + 0.025]));
      g.add(P.box(0.02, 0.05, kw + 0.1, "metal", [cx, k.height + 0.025, mid(k)]));
      if (tier === "high") g.add(P.box(0.03, 0.02, kw, "metal", [wallMid, 0.01, mid(k)])); // umbral
    }

    // pasaplatos a la cocina: marco negro, vidrio esmerilado, dos mainels (banda alta + dos hojas); es uno solo, detrás de la barra
    for (const w of so.passWindows) {
      g.add(P.frame("x", mid(w), wallMid, w.sill, len(w), w.height, T, { cols: 1, rows: 3, glassKey: "frostedGlass", tier }));
    }

    // ventana de 6 paños (lado +z; se ve el vestíbulo detrás)
    const pw = so.paneWindow;
    g.add(P.frame("x", mid(pw), wallMid, pw.sill, len(pw), pw.height, T, { cols: 3, rows: 3, tier }));

    // paño acanalado negro pegado a la cara interior
    const fl = so.flutedWall;
    g.add(P.box(0.06, fl.height, len(fl), "fluted", [so.innerX + 0.03, fl.height / 2, mid(fl)]));
    if (tier === "high") g.add(flutedStrips(P, "x", so.innerX + 0.06, 1, fl.z0 + 0.03, fl.z1 - 0.03, 0.04, fl.height - 0.04));

    // split interior sobre el hastial
    const a = so.ac;
    g.add(P.box(a.d, a.h, a.w, "acWhite", [a.x, a.y, a.z]));
    if (tier !== "low") {
      // rejilla de salida (franja oscura abajo del frente), conducto negro que baja hasta una caja de paso sobre el
      // entrepiso (foto 07) y el caño negro horizontal del muro, detrás de la barra, con su caja de paso (fotos 06-08)
      const ep = so.entrepiso;
      g.add(P.box(0.006, 0.04, a.w - 0.12, "metal", [a.x + a.d / 2 + 0.003, a.y - a.h / 2 + 0.05, a.z], { noShadow: true }));
      const junctionY = ep.level + 0.55;
      const dropTop = a.y - a.h / 2;
      g.add(P.box(0.035, dropTop - junctionY, 0.035, "metal", [so.innerX + 0.02, (dropTop + junctionY) / 2, a.z - a.w / 2 + 0.15], { noShadow: true }));
      g.add(P.box(0.06, 0.1, 0.1, "metal", [so.innerX + 0.03, junctionY, a.z - a.w / 2 + 0.15], { noShadow: true }));
      const conduitZ0 = so.bar.z0 + 0.1;
      const conduitZ1 = so.passWindows[0].z0 - 0.12; // corre desde el fondo hasta el pasaplatos
      g.add(P.box(0.03, 0.03, conduitZ1 - conduitZ0, "metal", [so.innerX + 0.015, 1.45, (conduitZ0 + conduitZ1) / 2], { noShadow: true }));
      g.add(P.box(0.05, 0.09, 0.09, "metal", [so.innerX + 0.025, 1.45, conduitZ0], { noShadow: true }));
    }
    return g;
  },
};

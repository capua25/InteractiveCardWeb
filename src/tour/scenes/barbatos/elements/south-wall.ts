import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

const mid = (a: { z0: number; z1: number }) => (a.z0 + a.z1) / 2;
const len = (a: { z0: number; z1: number }) => a.z1 - a.z0;

// Lo que se ve en el hastial sur (−x) por dentro: marcos y vidrios de los huecos que corta gables.ts, puerta de madera
// de la cocina, paño acanalado, y el split de aire acondicionado en lo alto. Los huecos de pasillo y ventana de 6 paños
// llevan un fondo oscuro pegado a la cara exterior del hastial (detrás está el anexo macizo, aún sin recorrer).
export const southWall: SceneElement<BarbatosLayout> = {
  id: "south-wall",
  build({ layout: l, primitives: P }) {
    const { hx, wallThickness: T } = l.hall;
    const so = l.south;
    const wallMid = -hx + T / 2;
    const backX = -hx + 0.02; // fondo: pegado a la cara exterior del hastial (x = −hx + 0 … el anexo empieza en −hx)
    const g = new THREE.Group();

    // pasillo a sanitarios: hueco abierto con fondo oscuro
    const c = so.corridor;
    g.add(P.box(0.02, c.height, len(c), "hearth", [backX, c.height / 2, mid(c)]));

    // puerta de la cocina: jambas y dintel de acero, hoja de madera y ventanita esmerilada
    const k = so.kitchenDoor;
    const kw = len(k);
    const ft = 0.05;
    const fd = T + 0.06;
    g.add(P.box(fd, k.height, ft, "metal", [wallMid, k.height / 2, k.z0 + ft / 2]));
    g.add(P.box(fd, k.height, ft, "metal", [wallMid, k.height / 2, k.z1 - ft / 2]));
    g.add(P.box(fd, ft, kw, "metal", [wallMid, k.height - ft / 2, mid(k)]));
    g.add(P.box(0.05, k.height - ft, kw - 2 * ft, "wood", [wallMid, (k.height - ft) / 2, mid(k)]));
    g.add(P.box(0.06, 0.28, 0.28, "frostedGlass", [wallMid, 1.45, mid(k)]));

    // pasaplatos a la cocina: marco negro, vidrio esmerilado, dos mainels (banda alta + dos hojas)
    for (const w of so.passWindows) {
      g.add(P.frame("x", mid(w), wallMid, w.sill, len(w), w.height, T, { cols: 1, rows: 3, glassKey: "frostedGlass" }));
    }

    // ventana de 6 paños (lado +z) con fondo oscuro; puerta vidriada esmerilada
    const pw = so.paneWindow;
    g.add(P.frame("x", mid(pw), wallMid, pw.sill, len(pw), pw.height, T, { cols: 3, rows: 3 }));
    g.add(P.box(0.02, pw.height, len(pw), "woodDark", [backX, pw.sill + pw.height / 2, mid(pw)]));
    const gd = so.glazedDoor;
    g.add(P.frame("x", mid(gd), wallMid, 0, len(gd), gd.height, T, { door: true, glassKey: "frostedGlass" }));

    // paño acanalado negro pegado a la cara interior
    const fl = so.flutedWall;
    g.add(P.box(0.06, fl.height, len(fl), "fluted", [so.innerX + 0.03, fl.height / 2, mid(fl)]));

    // split interior sobre el hastial
    const a = so.ac;
    g.add(P.box(a.d, a.h, a.w, "acWhite", [a.x, a.y, a.z]));
    return g;
  },
};

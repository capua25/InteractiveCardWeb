import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout, Box3D } from "../layout";
import { sconce } from "./sconce";
import { wallPanel } from "./wall-panel";

const mid = (a: number, b: number) => (a + b) / 2;

// Interior del anexo (fotos 03, 09 y 10): cocina con mármol blanco, heladeras y mesadas de acero, alcoba de la parrilla
// con dintel de hormigón, mesa larga de madera, pasillo gris verdoso a sanitarios con puerta blanca cerrada, y el
// vestíbulo que se ve por la ventana de 6 paños. El cielorraso y los LED están en kitchen-ceiling.ts (grupo del techo).
export const kitchen: SceneElement<BarbatosLayout> = {
  id: "kitchen",
  build({ layout: l, primitives: P, materials }) {
    const k = l.kitchen;
    const so = l.south;
    const a = l.annex;
    const r = k.room;
    const g = new THREE.Group();
    // `at` es el centro del cuerpo; las cajas del layout dan la huella
    const sized = (b: Box3D, key: Parameters<typeof P.box>[3], y0 = b.y0, y1 = b.y1, inset = 0) =>
      P.box(b.x1 - b.x0 - 2 * inset, y1 - y0, b.z1 - b.z0 - 2 * inset, key, [mid(b.x0, b.x1), mid(y0, y1), mid(b.z0, b.z1)]);

    // piso de cemento de todo el anexo, de cara interior a cara interior de los muros
    const fx0 = k.walls.west.x1, fx1 = k.walls.eastRear.x1;
    const fz0 = a.zBack + (k.walls.rear.z1 - k.walls.rear.z0), fz1 = k.walls.front.z0;
    g.add(P.box(fx1 - fx0, 0.04, fz1 - fz0, "cement", [mid(fx0, fx1), 0.02, mid(fz0, fz1)]));

    // revestimientos: mármol en el lado oeste (con el hueco de la ventana), pintura blanca en el fondo y en el lado
    // del hastial (con la puerta y los pasaplatos), siempre cara interior de la cocina
    const liner = k.liner;
    const kw = k.window;
    g.add(wallPanel(P, "marble", "x", k.walls.west.x1, liner, [fz0, r.z1], k.ceilingY, [{ u0: kw.z0, u1: kw.z1, y0: kw.y0, y1: kw.y1 }]));
    const rw = a.rearWindow;
    g.add(wallPanel(P, "acWhite", "z", k.walls.rear.z1, liner, [k.walls.rear.x0 + (k.walls.west.x1 - k.walls.west.x0), k.walls.eastRear.x0], k.ceilingY, [{ u0: rw.x - rw.width / 2, u1: rw.x + rw.width / 2, y0: rw.sill, y1: rw.sill + rw.height }]));
    const eastIn = k.walls.eastRear.x0 - liner;
    const gableZ = k.walls.eastRear.z1; // desde acá el muro este es el hastial (−hz)
    g.add(wallPanel(P, "acWhite", "x", eastIn, liner, [fz0, gableZ], k.ceilingY));
    g.add(
      wallPanel(P, "acWhite", "x", eastIn, k.walls.eastRear.x1 - eastIn, [gableZ, r.z1], k.ceilingY, [
        { u0: so.kitchenDoor.z0, u1: so.kitchenDoor.z1, y0: 0, y1: so.kitchenDoor.height },
        ...so.passWindows.map((w) => ({ u0: w.z0, u1: w.z1, y0: w.sill, y1: w.sill + w.height })),
      ]),
    );

    // tabiques pintados de gris verdoso (cocina / pasillo / vestíbulo / sanitarios)
    for (const p of Object.values(k.partitions)) g.add(sized(p, "greenWall"));

    // pasillo: puerta blanca cerrada al fondo con manija, dos apliques y el tablero eléctrico, en el muro −z (foto 03)
    const c = k.corridor;
    g.add(sized(k.corridorDoor, "acWhite"));
    g.add(P.box(0.2, k.ceilingY - k.corridorDoor.y1, c.z1 - c.z0, "greenWall", [c.doorX - 0.1, mid(k.corridorDoor.y1, k.ceilingY), mid(c.z0, c.z1)]));
    g.add(P.box(0.04, 0.03, 0.12, "metal", [c.doorX + 0.02, 1.0, k.corridorDoor.z1 - 0.12], { noShadow: true }));
    for (const x of [c.x1 - 2.0, c.x1 - 4.0]) g.add(sconce(P, [x, 1.95, c.z0], "+z"));
    g.add(P.box(0.3, 0.4, 0.04, "acWhite", [c.x1 - 0.9, 1.5, c.z0 + 0.02]));

    // vestíbulo (detrás de la ventana de 6 paños): aplique y una mesa alta redonda
    const v = k.vestibule;
    g.add(sconce(P, [v.x0, 2.0, v.z0 + 0.9], "+x"));
    g.add(P.cyl(0.03, 1.0, "metal", [v.x0 + 0.7, 0.54, v.z0 + 1.3]));
    g.add(P.cyl(0.26, 0.04, "wood", [v.x0 + 0.7, 1.06, v.z0 + 1.3]));

    // alcoba de la parrilla (fondo): base blanca, boca oscura con parrilla, dintel de hormigón y campana
    const al = k.fixtures.alcove;
    const dz = al.z1 - al.z0;
    g.add(sized(al, "acWhite"));
    const jamb = 0.15;
    for (const x of [al.x0 + jamb / 2, al.x1 - jamb / 2]) g.add(P.box(jamb, 1.0, dz, "acWhite", [x, al.y1 + 0.5, mid(al.z0, al.z1)]));
    g.add(P.box(al.x1 - al.x0 - 2 * jamb, 1.0, 0.03, "hearth", [mid(al.x0, al.x1), al.y1 + 0.5, al.z0 + 0.015], { noShadow: true }));
    g.add(P.box(al.x1 - al.x0 - 2 * jamb, 0.04, dz - 0.1, "metal", [mid(al.x0, al.x1), al.y1 + 0.2, mid(al.z0, al.z1) + 0.04]));
    g.add(P.box(al.x1 - al.x0, 0.3, dz, "cement", [mid(al.x0, al.x1), al.y1 + 1.15, mid(al.z0, al.z1)]));
    g.add(P.box(al.x1 - al.x0, k.ceilingY - (al.y1 + 1.3), dz, "acWhite", [mid(al.x0, al.x1), mid(al.y1 + 1.3, k.ceilingY), mid(al.z0, al.z1)]));

    // heladeras bajo mesada contra el mármol: cuerpo de acero, tapa y tres puertas marcadas
    const fr = k.fixtures.fridgeCounter;
    g.add(sized(fr, "steel"));
    for (const t of [1 / 3, 2 / 3]) g.add(P.box(0.014, fr.y1 - 0.2, 0.022, "metal", [fr.x1 + 0.005, mid(0.1, fr.y1 - 0.1), fr.z0 + t * (fr.z1 - fr.z0)], { noShadow: true }));
    for (const t of [1 / 6, 1 / 2, 5 / 6]) g.add(P.box(0.03, 0.2, 0.03, "metal", [fr.x1 + 0.015, fr.y1 - 0.25, fr.z0 + t * (fr.z1 - fr.z0)], { noShadow: true }));

    // extractor redondo y ventanita corrediza (el marco está en annex.ts) sobre el mármol
    const f = k.fan;
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(f.radius, f.radius, 0.05, 24), materials("metal"));
    fan.rotation.z = Math.PI / 2;
    fan.position.set(f.x + 0.025, f.y, f.z);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(f.radius + 0.035, f.radius + 0.035, 0.02, 24), materials("steel"));
    ring.rotation.z = Math.PI / 2;
    ring.position.set(f.x + 0.01, f.y, f.z);
    g.add(ring, fan);

    // mesa larga de madera en el medio: tapa, cuatro patas y travesaños
    const t = k.fixtures.table;
    const tw = t.x1 - t.x0, tl = t.z1 - t.z0, tcx = mid(t.x0, t.x1), tcz = mid(t.z0, t.z1);
    g.add(P.box(tw, 0.06, tl, "wood", [tcx, t.y1 - 0.03, tcz]));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(P.box(0.1, t.y1 - 0.06, 0.1, "wood", [tcx + sx * (tw / 2 - 0.1), (t.y1 - 0.06) / 2, tcz + sz * (tl / 2 - 0.12)]));
    for (const sx of [-1, 1]) g.add(P.box(0.05, 0.07, tl - 0.4, "wood", [tcx + sx * (tw / 2 - 0.1), 0.3, tcz]));
    for (const sz of [-1, 1]) g.add(P.box(tw - 0.2, 0.07, 0.05, "wood", [tcx, 0.3, tcz + sz * (tl / 2 - 0.12)]));
    g.add(P.box(tw - 0.2, 0.07, 0.05, "wood", [tcx, 0.3, tcz]));

    // parrilla/plancha de acero sobre ruedas junto al fondo
    const gc = k.fixtures.grillCart;
    g.add(sized(gc, "steel"));
    g.add(P.box(gc.x1 - gc.x0 - 0.1, 0.06, gc.z1 - gc.z0 - 0.1, "metal", [mid(gc.x0, gc.x1), gc.y1 + 0.03, mid(gc.z0, gc.z1)]));

    // mesada pasaplatos bajo las ventanas del hastial: acero, dos piletas con grifo y dos estantes de pared
    const pc = k.fixtures.passCounter;
    g.add(sized(pc, "steel"));
    g.add(P.box(pc.x1 - pc.x0 + 0.02, 0.03, pc.z1 - pc.z0 + 0.02, "steel", [mid(pc.x0, pc.x1), pc.y1 + 0.015, mid(pc.z0, pc.z1)]));
    const pw = so.passWindows[0];
    for (const z of [mid(pw.z0, pw.z1), mid(pw.z0, pw.z1) - 3.6]) { // una pileta bajo el pasaplatos y otra 3,6 m hacia el fondo
      g.add(P.box(0.45, 0.02, 0.55, "hearth", [mid(pc.x0, pc.x1) - 0.03, pc.y1 + 0.04, z], { noShadow: true }));
      g.add(P.cyl(0.015, 0.34, "steel", [pc.x1 - 0.07, pc.y1 + 0.2, z]));
      g.add(P.box(0.18, 0.025, 0.025, "steel", [pc.x1 - 0.16, pc.y1 + 0.36, z]));
    }
    for (const y of [1.5, 1.9]) g.add(P.box(0.3, 0.03, 3.4, "steel", [pc.x1 - 0.15, y, pc.z0 + 2.1]));

    // estantería de acero con cajas y dispensador de agua junto a la puerta
    const sh = k.fixtures.shelving;
    const sx1 = sh.x0 + 0.9; // la estantería ocupa los primeros 0,9 m; el resto es el dispensador
    for (const x of [sh.x0 + 0.02, sx1 - 0.02]) for (const z of [sh.z0 + 0.02, sh.z1 - 0.02]) g.add(P.box(0.04, sh.y1, 0.04, "metal", [x, sh.y1 / 2, z]));
    for (const y of [0.3, 0.75, 1.2, 1.65]) g.add(P.box(sx1 - sh.x0, 0.03, sh.z1 - sh.z0, "steel", [mid(sh.x0, sx1), y, mid(sh.z0, sh.z1)]));
    for (const [y, dx] of [[0.46, 0.25], [0.91, 0.55], [1.36, 0.3]] as const) g.add(P.box(0.32, 0.26, 0.34, "wood", [sh.x0 + dx, y, mid(sh.z0, sh.z1)]));
    g.add(P.box(0.32, 1.0, 0.32, "acWhite", [sh.x1 - 0.2, 0.5, sh.z1 - 0.2]));
    g.add(P.cyl(0.13, 0.4, "frostedGlass", [sh.x1 - 0.2, 1.2, sh.z1 - 0.2]));

    // tacho negro
    g.add(sized(k.fixtures.bin, "chair"));

    // hoja abierta de la puerta de la cocina: ver south-wall.ts (acá solo el vano ya está recubierto)
    return g;
  },
};

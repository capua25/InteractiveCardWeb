import * as THREE from "three";
import { UNIT, type MaterialFactory, type MaterialKey } from "@/tour/engine/materials";
import { scaleBoxUV } from "@/tour/engine/primitives";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { chairGeometry, rectTableGeometry, roundTableGeometry } from "./furniture";

const TOP_Y = 0.75; // low: centro de la tapa de bloque (furniture.ts: la de medium/high es fina y su cara superior queda a 0,75)
const ROUND_RADIUS = 0.8;
const ROUND_SEATS = 6;
const ROUND_CHAIR_RADIUS = 1.15;
const RECT = { w: 2.0, d: 0.9, legX: 0.9, legZ: 0.35, chairDx: [-0.65, 0, 0.65], chairDz: 0.75 };

// Pieza repetida: geometría + material compartidos, una matriz por instancia.
type Piece = { name: string; geo: THREE.BufferGeometry; key: MaterialKey; matrices: THREE.Matrix4[] };

function boxPiece(name: string, w: number, h: number, d: number, key: MaterialKey): Piece {
  const geo = new THREE.BoxGeometry(w, h, d);
  scaleBoxUV(geo, w, h, d, UNIT[key] ?? 1);
  return { name, geo, key, matrices: [] };
}

function toInstanced(p: Piece, materials: MaterialFactory): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(p.geo, materials(p.key), p.matrices.length);
  mesh.name = p.name;
  p.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// Mesas redondas (6 sillas en ronda) y rectangulares (3 sillas por lado), todo instanciado. En low son bloques
// (asiento y respaldo cúbicos, pedestal); en medium y high son las sillas y mesas de las fotos 03 y 04 (patas, respaldo,
// tapa fina con canto, faldones y travesaños), una sola geometría fundida por pieza.
export const tables: SceneElement<BarbatosLayout> = {
  id: "tables",
  build({ layout: l, materials, tier }) {
    const rich = tier !== "low";
    const seat = boxPiece("chairs", 0.42, 0.45, 0.42, "chair");
    const back = boxPiece("chair-backs", 0.42, 0.5, 0.06, "chair");
    const roundTop = { name: "round-tops", geo: new THREE.CylinderGeometry(ROUND_RADIUS, ROUND_RADIUS, 0.05, 24), key: "wood", matrices: [] } as Piece;
    const pedestal = { name: "round-bases", geo: new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8), key: "wood", matrices: [] } as Piece;
    const rectTop = boxPiece("rect-tops", RECT.w, 0.05, RECT.d, "wood");
    const leg = boxPiece("rect-bases", 0.06, 0.72, 0.06, "wood");
    if (rich) {
      const round = roundTableGeometry(tier, ROUND_RADIUS);
      const rect = rectTableGeometry(tier, RECT.w, RECT.d, RECT.legX, RECT.legZ);
      seat.geo = chairGeometry(tier);
      roundTop.geo = round.top;
      pedestal.geo = round.base;
      pedestal.key = "chair";
      rectTop.geo = rect.top;
      leg.geo = rect.base;
      leg.key = "chair";
    }

    const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
    // Silla en (x, z) mirando hacia (faceX, faceZ): posición · rotación · offset local de cada pieza.
    const chair = (x: number, z: number, faceX: number, faceZ: number) => {
      const base = new THREE.Matrix4().makeRotationY(Math.atan2(faceX - x, faceZ - z)).setPosition(x, 0, z);
      if (rich) {
        seat.matrices.push(base);
        return;
      }
      seat.matrices.push(base.clone().multiply(at(0, 0.225, 0)));
      back.matrices.push(base.clone().multiply(at(0, 0.7, -0.19)));
    };

    for (const t of l.tables) {
      if (t.kind === "round") {
        roundTop.matrices.push(rich ? at(t.x, 0, t.z) : at(t.x, TOP_Y, t.z));
        pedestal.matrices.push(rich ? at(t.x, 0, t.z) : at(t.x, 0.37, t.z));
        for (let k = 0; k < ROUND_SEATS; k++) {
          const a = (k / ROUND_SEATS) * Math.PI * 2;
          chair(t.x + Math.cos(a) * ROUND_CHAIR_RADIUS, t.z + Math.sin(a) * ROUND_CHAIR_RADIUS, t.x, t.z);
        }
      } else {
        if (rich) {
          rectTop.matrices.push(at(t.x, 0, t.z));
          leg.matrices.push(at(t.x, 0, t.z));
        } else {
          rectTop.matrices.push(at(t.x, TOP_Y, t.z));
          for (const lx of [-RECT.legX, RECT.legX]) for (const lz of [-RECT.legZ, RECT.legZ]) leg.matrices.push(at(t.x + lx, 0.37, t.z + lz));
        }
        for (const dx of RECT.chairDx) {
          chair(t.x + dx, t.z + RECT.chairDz, t.x + dx, t.z);
          chair(t.x + dx, t.z - RECT.chairDz, t.x + dx, t.z);
        }
      }
    }

    const g = new THREE.Group();
    g.userData.furniture = true; // lo esconde "Vaciar"
    for (const p of [seat, back, roundTop, pedestal, rectTop, leg]) if (p.matrices.length) g.add(toInstanced(p, materials));
    return g;
  },
};

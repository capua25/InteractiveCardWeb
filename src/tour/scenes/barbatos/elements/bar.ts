import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

// Barra del hastial sur: cuerpo negro acanalado con tapa negra, y cinco péndulos cónicos negros con foco emisivo
// colgados del cielorraso del entrepiso. Es fija: "Vaciar" no la esconde.
export const bar: SceneElement<BarbatosLayout> = {
  id: "bar",
  build({ layout: l, primitives: P, materials }) {
    const b = l.south.bar;
    const pd = l.south.pendants;
    const ep = l.south.entrepiso;
    const depth = b.x1 - b.x0;
    const length = b.z1 - b.z0;
    const cz = (b.z0 + b.z1) / 2;
    const g = new THREE.Group();

    g.add(P.box(depth, b.height, length, "fluted", [(b.x0 + b.x1) / 2, b.height / 2, cz]));
    // la tapa vuela hacia el salón (+x)
    g.add(P.box(depth + b.topOverhang, b.topThickness, length, "metal", [(b.x0 + b.x1 + b.topOverhang) / 2, b.height + b.topThickness / 2, cz]));

    // péndulos: geometrías compartidas (el merge por material las junta)
    const shade = new THREE.ConeGeometry(pd.shadeRadius, pd.shadeHeight, 12);
    const bulb = new THREE.SphereGeometry(0.04, 8, 6);
    const ceilingY = ep.level - ep.beam + 0.1; // cara baja de las correas
    const shadeTop = pd.y + pd.shadeHeight / 2;
    const cableLen = ceilingY - shadeTop;
    for (const z of pd.zs) {
      const lamp = new THREE.Mesh(shade, materials("metal"));
      lamp.position.set(pd.x, pd.y, z);
      const glow = new THREE.Mesh(bulb, materials("bulb"));
      glow.position.set(pd.x, pd.y - pd.shadeHeight / 2 - 0.03, z);
      glow.userData.noShadow = true;
      g.add(lamp, glow, P.box(0.012, cableLen, 0.012, "metal", [pd.x, shadeTop + cableLen / 2, z], { noShadow: true }));
    }
    return g;
  },
};

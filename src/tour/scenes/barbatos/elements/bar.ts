import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { flutedStrips } from "./fluted";

// Barra del hastial sur: cuerpo negro acanalado con tapa negra, y cinco péndulos cónicos negros con foco emisivo
// colgados del cielorraso del entrepiso. Es fija: "Vaciar" no la esconde. En medium y high la tapa lleva canto
// biselado y la barra un zócalo hundido; las pantallas son de chapa con espesor, reborde y cuello (de revolución), con
// portalámparas dorado, cable y roseta (fotos 06 y 07).

// Pantalla cónica baja de chapa (foto 07): perfil cerrado que sube por fuera, cruza la tapa del cuello y baja por dentro.
function shadeGeometry(R: number, H: number, segments: number): THREE.LatheGeometry {
  const t = 0.006;
  const pts = [
    [R, -H / 2], [0.04, H / 2 - 0.025], [0.032, H / 2], [0.02, H / 2], [0.03, H / 2 - 0.025], [R - t, -H / 2 + 0.003], [R - t, -H / 2], [R, -H / 2],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, segments);
}
export const bar: SceneElement<BarbatosLayout> = {
  id: "bar",
  build({ layout: l, primitives: P, materials, tier }) {
    const b = l.south.bar;
    const pd = l.south.pendants;
    const ep = l.south.entrepiso;
    const depth = b.x1 - b.x0;
    const length = b.z1 - b.z0;
    const cz = (b.z0 + b.z1) / 2;
    const g = new THREE.Group();

    if (tier === "low") {
      g.add(P.box(depth, b.height, length, "fluted", [(b.x0 + b.x1) / 2, b.height / 2, cz]));
    } else {
      // zócalo hundido: el cuerpo acanalado apoya sobre una base negra 6 cm más adentro (foto 08)
      const toe = 0.09;
      g.add(P.box(depth, b.height - toe, length, "fluted", [(b.x0 + b.x1) / 2, toe + (b.height - toe) / 2, cz]));
      const base = P.box(depth - 0.06, toe, length - 0.04, "metal", [(b.x0 + b.x1) / 2 - 0.03, toe / 2, cz]);
      base.name = "bar-toe";
      g.add(base);
    }
    // high: los listones del frente son geometría (negro brillante) sobre el cuerpo acanalado de textura
    if (tier === "high") g.add(flutedStrips(P, "x", b.x1, 1, b.z0 + 0.03, b.z1 - 0.03, 0.04, b.height - 0.04));
    // la tapa vuela hacia el salón (+x)
    g.add(P.box(depth + b.topOverhang, b.topThickness, length, "metal", [(b.x0 + b.x1 + b.topOverhang) / 2, b.height + b.topThickness / 2, cz]));
    if (tier !== "low") {
      // canto de la tapa: dos vigas a 45° (ceja biselada) en el borde del salón y en los dos extremos, más el listón de remate
      const topY = b.height + b.topThickness;
      const xEdge = b.x1 + b.topOverhang;
      const bevel = P.box(0.02, 0.02, length - 0.04, "metal", [xEdge, topY - 0.01, cz]);
      bevel.rotation.z = Math.PI / 4;
      bevel.name = "bar-bevel";
      g.add(bevel);
      g.add(P.box(0.012, 0.03, length, "metal", [xEdge + 0.002, topY - 0.015 - 0.02, cz], { noShadow: true }));
    }

    // péndulos: geometrías compartidas (el merge por material las junta)
    const shade = tier === "low" ? new THREE.ConeGeometry(pd.shadeRadius, pd.shadeHeight, 12) : shadeGeometry(pd.shadeRadius, pd.shadeHeight, tier === "high" ? 24 : 10);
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
      if (tier !== "low") {
        // casquillo dorado sobre la pantalla y roseta en el cielorraso del entrepiso (fotos 06 y 07)
        const socket = P.cyl(0.025, 0.07, "brass", [pd.x, shadeTop + 0.03, z], 8);
        socket.name = "pendant-socket";
        g.add(socket);
        g.add(P.cyl(0.033, 0.015, "brass", [pd.x, shadeTop + 0.075, z], 8)); // tuerca del portalámparas
        g.add(P.cyl(0.05, 0.015, "metal", [pd.x, ceilingY - 0.0075, z], 10)); // roseta
        g.add(P.cyl(0.03, 0.012, "metal", [pd.x, ceilingY - 0.021, z], 8)); // base de la roseta
      }
      g.add(lamp, glow, P.box(0.012, cableLen, 0.012, "metal", [pd.x, shadeTop + cableLen / 2, z], { noShadow: true }));
    }
    return g;
  },
};

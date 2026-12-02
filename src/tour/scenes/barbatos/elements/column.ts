import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { flutedStrips } from "./fluted";

// Columna acanalada negra, exenta, delante del hueco del pasillo de sanitarios (fotos 04, 06 y 07): ya no sostiene el
// entrepiso (que llega solo hasta el final de la barra), se para sola y lo tapa de frente. En medium y high lleva
// tapa y pie de chapa; en high, además, los listones en relieve en sus tres caras visibles.
export const column: SceneElement<BarbatosLayout> = {
  id: "column",
  build({ layout: l, primitives: P, tier }) {
    const col = l.south.column;
    const g = new THREE.Group();
    const w = col.x1 - col.x0;
    const d = col.z1 - col.z0;
    const cx = (col.x0 + col.x1) / 2;
    const cz = (col.z0 + col.z1) / 2;
    g.add(P.box(w, col.height, d, "fluted", [cx, col.height / 2, cz]));
    if (tier !== "low") {
      g.add(P.box(w + 0.04, 0.025, d + 0.04, "metal", [cx, col.height + 0.0125, cz])); // tapa
      g.add(P.box(w + 0.03, 0.05, d + 0.03, "metal", [cx, 0.025, cz])); // pie
    }
    if (tier === "high") {
      // listones en relieve en las tres caras visibles de la columna (frente y dos costados)
      const top = col.height - 0.04;
      g.add(flutedStrips(P, "x", col.x1, 1, col.z0 + 0.03, col.z1 - 0.03, 0.04, top));
      g.add(flutedStrips(P, "z", col.z0, -1, col.x0 + 0.03, col.x1 - 0.03, 0.04, top));
      g.add(flutedStrips(P, "z", col.z1, 1, col.x0 + 0.03, col.x1 - 0.03, 0.04, top));
    }
    return g;
  },
};

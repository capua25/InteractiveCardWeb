import type { SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";
import { roofSheet } from "./roof-sheet";

// Techo de la galería: arranca contra el anexo (x = -hx), vuela 0.3 a la derecha, levemente inclinado.
// En medium y high es chapa acanalada, como el del salón.
export const galleryRoof: SceneElement<BarbatosLayout> = {
  id: "gallery-roof",
  group: "roof",
  build({ layout: l, primitives: P, materials, tier }) {
    const { hx } = l.hall;
    const { zInner, zRoofOuter, postHeight } = l.gallery;
    const zIn = zInner + 0.05; // se mete 5 cm bajo el alero del salón
    const sheet = roofSheet(P, materials, tier, 2 * hx + 0.3, zIn - zRoofOuter, 0.14);
    sheet.position.set(0.15, postHeight + 0.05, (zIn + zRoofOuter) / 2);
    sheet.rotation.x = -0.05;
    return sheet;
  },
};

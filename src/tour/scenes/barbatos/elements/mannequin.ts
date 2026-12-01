import * as THREE from "three";
import type { SceneElement } from "@/tour/types";
import type { MaterialKey } from "@/tour/engine/materials";
import type { BarbatosLayout } from "../layout";

// Maniquí de escala (1.75 m, mira hacia +z, el lado del salón desde el que se entra): figura estilizada con
// proporciones de adulto hechas con cápsulas y elipsoides (siluetas redondeadas), cinco materiales planos sin
// textura (camisa, piel, pelo, pantalón, zapatos) y unos 1.5k triángulos. Todos los meshes son mergeables.
const HEIGHT = 1.75;
const CAP = 3;
const RADIAL = 8;
const ARM_TILT = 0.06; // los brazos cuelgan apenas separados del cuerpo (rad)
const SHOULDER_X = 0.17;
const LEG_X = 0.09;

export const mannequin: SceneElement<BarbatosLayout> = {
  id: "mannequin",
  build({ layout, materials }) {
    const { x, z } = layout.mannequin;
    const g = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(layout.mannequin.height / HEIGHT); // la altura sale del layout; escala todo el cuerpo
    body.position.set(x, 0, z);
    g.add(body);

    const mesh = (
      name: string,
      geo: THREE.BufferGeometry,
      key: MaterialKey,
      at: [number, number, number],
      opts: { scale?: [number, number, number]; rotX?: number; rotZ?: number } = {},
    ) => {
      const m = new THREE.Mesh(geo, materials(key));
      m.name = name;
      m.position.set(...at);
      if (opts.scale) m.scale.set(...opts.scale);
      if (opts.rotX) m.rotation.x = opts.rotX;
      if (opts.rotZ) m.rotation.z = opts.rotZ;
      return m;
    };
    // cápsula vertical: `length` es el tramo recto, el alto total es length + 2·r
    const capsule = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, CAP, RADIAL);
    const sphere = () => new THREE.SphereGeometry(1, 12, 8);

    // cabeza (elipsoide), pelo (casquete algo más grande y corrido hacia atrás) y cuello
    body.add(mesh("head", sphere(), "mannequinSkin", [0, 1.635, 0], { scale: [0.095, 0.115, 0.1] }));
    body.add(
      mesh("hair", new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), "mannequinHair", [0, 1.633, -0.012], {
        scale: [0.102, 0.117, 0.108],
      }),
    );
    body.add(mesh("neck", capsule(0.045, 0.05), "mannequinSkin", [0, 1.5, 0]));

    // hombros (cápsula horizontal), pecho que se afina hacia la cintura y cadera
    body.add(mesh("shoulders", capsule(0.055, 2 * SHOULDER_X), "mannequin", [0, 1.4, 0], { rotZ: Math.PI / 2, scale: [1, 1, 0.9] }));
    body.add(mesh("chest", capsule(0.14, 0.2), "mannequin", [0, 1.2, 0], { scale: [1, 1, 0.66] }));
    body.add(mesh("waist", capsule(0.12, 0.1), "mannequin", [0, 1.02, 0], { scale: [1, 1, 0.7] }));
    body.add(mesh("hips", capsule(0.135, 0.04), "mannequinPants", [0, 0.9, 0], { scale: [1, 1, 0.72] }));

    for (const [side, sign] of [["l", -1], ["r", 1]] as const) {
      // brazo: pivote en el hombro, cuelga hacia -y y se separa un poco hacia afuera
      const arm = new THREE.Group();
      arm.position.set(sign * SHOULDER_X, 1.4, 0);
      arm.rotation.z = sign * ARM_TILT;
      arm.add(mesh(`upper-arm-${side}`, capsule(0.045, 0.2), "mannequin", [0, -0.145, 0]));
      arm.add(mesh(`forearm-${side}`, capsule(0.036, 0.2), "mannequinSkin", [0, -0.41, 0]));
      arm.add(mesh(`hand-${side}`, sphere(), "mannequinSkin", [0, -0.62, 0.005], { scale: [0.03, 0.05, 0.04] }));
      body.add(arm);

      // pierna: muslo (pantalón), pantorrilla (pantalón) y pie (zapato, cápsula acostada hacia +z)
      body.add(mesh(`thigh-${side}`, capsule(0.075, 0.26), "mannequinPants", [sign * LEG_X, 0.7, 0]));
      body.add(mesh(`shin-${side}`, capsule(0.058, 0.3), "mannequinPants", [sign * LEG_X, 0.29, 0]));
      body.add(mesh(`foot-${side}`, capsule(0.045, 0.14), "mannequinShoes", [sign * LEG_X, 0.045, 0.05], { rotX: Math.PI / 2 }));
    }
    return g;
  },
};

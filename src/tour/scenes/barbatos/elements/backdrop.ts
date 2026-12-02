import * as THREE from "three";
import { addTube, MeshBuffers } from "@/tour/engine/procedural-trees/builder";
import { createVolumeMaterials } from "@/tour/engine/procedural-trees/foliage-material";
import { createTreeMaterials } from "@/tour/engine/procedural-trees/materials";
import { addClump } from "@/tour/engine/procedural-trees/volume";
import { rng } from "@/tour/engine/textures";
import type { QualityTier, SceneElement } from "@/tour/types";
import type { BarbatosLayout } from "../layout";

// The neighbours' mature trees: in the photos a continuous backdrop of dark green masses, 8 to 15 m tall, behind the
// perimeter wall (back and both sides). They are only ever seen from afar, so this is where the volumetric clump
// technique fits: a few lumpy noise-displaced masses per tree, dark and varied greens, irregular heights, no leaves,
// no shadows. Everything stays outside the wall, so walk colliders (which come from the layout) are untouched.

const SEED = 41;
const GREENS = ["#3b5f2c", "#456b31", "#4f7a37", "#5b8640", "#3a5a2c", "#2f4d28", "#66903f", "#547a38", "#6a9444", "#4a7233", "#718f45"].map((c) => new THREE.Color(c));
const TRUNK = new THREE.Color("#4b4036");

type Detail = { clumps: number; sub: 0 | 1; sides: number };
const DETAIL: Record<QualityTier, Detail> = {
  high: { clumps: 8, sub: 1, sides: 5 },
  medium: { clumps: 6, sub: 1, sides: 4 },
  low: { clumps: 3, sub: 0, sides: 4 },
};

const SPACING = { back: 5.2, side: 6 };
const OFFSET = { min: 20, jitter: 10 }; // distance of a trunk from the wall (m): the neighbours' trees stand well beyond it; canopy radius up to ~7 m

export const backdrop: SceneElement<BarbatosLayout> = {
  id: "backdrop",
  build({ layout: l, tier }) {
    const d = DETAIL[tier];
    const R = rng(SEED);
    const { halfWidth, zBack, zFront } = l.lot;
    const spots: { x: number; z: number }[] = [];
    for (let x = -halfWidth - 26; x <= halfWidth + 26; x += SPACING.back) spots.push({ x: x + (R() - 0.5) * 2.4, z: zBack - OFFSET.min - R() * OFFSET.jitter });
    for (let z = zBack - 4; z <= zFront + 2; z += SPACING.side) {
      spots.push({ x: -halfWidth - OFFSET.min - R() * OFFSET.jitter, z: z + (R() - 0.5) * 2.4 });
      spots.push({ x: halfWidth + OFFSET.min + R() * OFFSET.jitter, z: z + (R() - 0.5) * 2.4 });
    }

    const canopy = new MeshBuffers(), trunks = new MeshBuffers();
    for (const s of spots) {
      const h = 6.5 + 5.5 * R() + (R() < 0.12 ? 3 * R() : 0); // mostly 6.5 to 12 m, the odd taller one
      const rx = 3.4 + 2.2 * R(), ry = 0.5 * h; // wide, deep canopies that overlap their neighbours: a continuous mass, trunks hidden
      const centre = new THREE.Vector3(s.x, h - ry, s.z);
      const crownRadii = new THREE.Vector3(rx, ry, rx);
      addTube(trunks, [new THREE.Vector3(s.x, 0, s.z), new THREE.Vector3(s.x + 0.2 * (R() - 0.5), centre.y * 0.5, s.z), centre], [0.34, 0.24, 0.14], d.sides, TRUNK);
      for (let c = 0; c < d.clumps; c++) {
        const u = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();
        const k = 0.55 * (0.5 + 0.5 * R());
        const at = centre.clone().add(new THREE.Vector3(u.x * rx * k, u.y * ry * k, u.z * rx * k));
        const size = 0.5 * (0.8 + 0.4 * R());
        addClump(canopy, {
          centre: at, radii: new THREE.Vector3(rx * size, ry * size, rx * size), crown: centre, crownRadii, sub: d.sub, lump: 0.35,
          seed: Math.floor(R() * 1e6), color: GREENS[Math.floor(R() * GREENS.length)].clone().multiplyScalar(0.85 + 0.5 * R()),
        });
      }
    }

    // tube rings at the base and the lowest lumps of a canopy dip a hair below the grass
    trunks.mapFrom(0, (p) => { p.y = Math.max(p.y, 0); });
    canopy.mapFrom(0, (p) => { p.y = Math.max(p.y, 0); });
    const g = new THREE.Group();
    const mats = { ...createVolumeMaterials(false), ...createTreeMaterials() };
    const canopyMesh = new THREE.Mesh(canopy.geometry(), mats.clumps);
    canopyMesh.name = "backdrop-canopy";
    const trunkMesh = new THREE.Mesh(trunks.geometry(), mats.bark);
    trunkMesh.name = "backdrop-trunks";
    for (const m of [canopyMesh, trunkMesh]) m.userData.noShadow = true; // far away: no shadow casting or receiving
    g.add(trunkMesh, canopyMesh);
    return g;
  },
};

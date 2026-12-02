import * as THREE from "three";
import type { TreeKit } from "@/tour/engine/procedural-trees/builder";
import { addClump, clumpSurface, crownShade, type ClumpSpec } from "@/tour/engine/procedural-trees/volume";
import { pick, unit, V3 } from "./common";

/** How the small leaves of a species sit on a clump surface. */
export type LeafStyle = {
  length: [number, number]; // m
  aspect: [number, number]; // width / length
  palette: readonly THREE.Color[];
  down: number; // 0 = leaves follow the surface normal, 1 = strongly hanging
};

/**
 * Adds one volumetric foliage mass to the kit and `leaves` small leaf instances on its surface. Leaves are placed
 * on the displaced surface (slightly outside it), oriented outward and down with a random tilt, and skip the dark
 * interior and the underside, where nobody would see them. Everything is drawn from `R`: deterministic.
 */
export function clump(kit: TreeKit, R: () => number, spec: ClumpSpec, leaves: number, style: LeafStyle): void {
  addClump(kit.clumps, spec);
  kit.sprays.push(spec.centre.clone()); // clump anchors sit on a branch skeleton (tests rely on it)
  for (let i = 0; i < leaves; i++) {
    let hit = clumpSurface(spec, unit(R));
    for (let t = 0; t < 6 && crownShade(hit.p, hit.n, spec.crown, spec.crownRadii) < 0.5; t++) hit = clumpSurface(spec, unit(R));
    const { p, n } = hit;
    // leaves lie along the surface like roof tiles: the axis is the downhill tangent (plus a little outward and a
    // random tilt), the face normal stays near the surface normal. Seen edge-on they would read as needles.
    const down = V3(0, -1, 0);
    const tangent = down.clone().addScaledVector(n, -down.dot(n));
    if (tangent.lengthSq() < 1e-4) tangent.copy(unit(R)).addScaledVector(n, -0);
    tangent.normalize().multiplyScalar(0.4 + 0.6 * style.down).addScaledVector(unit(R), 0.7);
    const fringe = R() < 0.3; // a share of the leaves stands off the surface to break the silhouette
    const axis = tangent.addScaledVector(n, fringe ? 1.1 : 0.45).normalize();
    const face = n.clone().addScaledVector(unit(R), 0.35);
    const length = style.length[0] + (style.length[1] - style.length[0]) * R() ** 0.6;
    const width = length * (style.aspect[0] + (style.aspect[1] - style.aspect[0]) * R());
    const color = pick(R, style.palette).multiplyScalar(crownShade(p, n, spec.crown, spec.crownRadii) * (0.9 + 0.2 * R()));
    kit.leaves.add(p.addScaledVector(n, fringe ? 0.035 : 0.01), axis, face, length, width, color);
  }
}

import * as THREE from "three";
import { TIER_SETTINGS } from "@/tour/engine/quality";
import { treeSource, type TreeGeometry } from "@/tour/engine/tree-assets";
import { mergeTreeInstances, type TreeInstance } from "@/tour/engine/tree-batch";
import { createTreeStandMaterials } from "@/tour/engine/tree-materials";
import type { QualityTier } from "@/tour/types";
import type { Planted } from "./plan";

const WHITE = new THREE.Color(1, 1, 1);
const BIRCH = new Set(["poplar", "broadleaf"]); // the others use the oak bark texture

/**
 * Plants `trees` into `group` once their GLBs have loaded: one mesh per material (birch bark, oak bark, leaves), so a
 * whole stand costs 2 or 3 draw calls however many trees it has. The group exists, empty, from the start (the scene
 * builds synchronously); `group.userData.whenLoaded` resolves when the trees are in (or could not be loaded: the scene
 * just stays without them) and tells the viewer to draw again. `shadows` false = this stand neither casts nor receives
 * shadows; `leafShadows` false = only the bark casts (low-detail stands).
 */
export function plantStand(group: THREE.Group, trees: readonly Planted[], tier: QualityTier, o: { shadows: boolean; leafShadows: boolean }): void {
  const source = treeSource();
  const ids = [...new Set(trees.map((t) => t.variant))];
  const loaded = Promise.all([Promise.all(ids.map(async (id) => [id, await source.geometry(id)] as const)), source.textures()]).then(([pairs, textures]) => {
    const geometry = new Map<string, TreeGeometry>(pairs);
    const mats = createTreeStandMaterials(textures);
    const lit = TIER_SETTINGS[tier].shadows && o.shadows;
    const bark = (kind: "birch" | "oak") => {
      const items: TreeInstance[] = trees
        .filter((t) => BIRCH.has(t.species) === (kind === "birch"))
        .map((t) => ({ geometry: geometry.get(t.variant)!.branches, x: t.x, z: t.z, height: t.height, squeeze: t.squeeze, yaw: t.yaw, tint: WHITE }));
      const merged = mergeTreeInstances(items);
      return merged && { name: `${kind}-bark`, geometry: merged, material: mats[kind], shadows: lit };
    };
    const leaves = mergeTreeInstances(trees.map((t) => ({ geometry: geometry.get(t.variant)!.leaves, x: t.x, z: t.z, height: t.height, squeeze: t.squeeze, yaw: t.yaw, tint: t.tint })));
    const parts = [bark("birch"), bark("oak"), leaves && { name: "leaves", geometry: leaves, material: mats.leaves, shadows: lit && o.leafShadows }];
    for (const p of parts) {
      if (!p) continue;
      const mesh = new THREE.Mesh(p.geometry, p.material);
      mesh.name = p.name;
      mesh.castShadow = mesh.receiveShadow = p.shadows;
      if (!o.shadows) mesh.userData.noShadow = true;
      group.add(mesh);
    }
  });
  group.userData.whenLoaded = loaded.catch((error) => {
    console.warn("tour trees: could not load, the scene continues without them", error);
  });
}

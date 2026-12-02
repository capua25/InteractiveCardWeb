import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Offline-generated trees (scripts/trees, ez-tree): each variant is a geometry-only GLB with two meshes, `branches`
// and `leaves` (normalised to a height of 1, trunk at the origin), and three shared webp textures. This module only
// fetches and parses them; it is client-only (three/addons loaders, TextureLoader) and is never imported on the server.

export type TreeGeometry = { branches: THREE.BufferGeometry; leaves: THREE.BufferGeometry };
export type TreeTextures = { leaf: THREE.Texture; birch: THREE.Texture; oak: THREE.Texture };

/** Where the scene gets its tree geometry and textures from. Tests inject their own (no network). */
export type TreeSource = {
  geometry(id: string): Promise<TreeGeometry>;
  textures(): Promise<TreeTextures>;
};

/**
 * Leaf normals: pushed away from the crown centre (and biased up) so a crown shades as one volume, not as many flat
 * quads (the underside is darker, the top catches the sky). The leaves are stored without normals; this computes them.
 */
export function applyCrownNormals(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const centre = geometry.boundingBox!.getCenter(new THREE.Vector3());
  const position = geometry.getAttribute("position");
  const normals = new Float32Array(position.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i).sub(centre);
    n.y = n.y * 0.6 + 0.35 * n.length();
    n.normalize().toArray(normals, i * 3);
  }
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
}

/** Picks the `branches` and `leaves` meshes out of a parsed GLB scene. */
export function treeGeometryFrom(scene: THREE.Object3D): TreeGeometry {
  const find = (name: string) => {
    let found: THREE.BufferGeometry | null = null;
    scene.traverse((o) => {
      if (o.name === name && (o as THREE.Mesh).isMesh) found = (o as THREE.Mesh).geometry;
    });
    if (!found) throw new Error(`tree GLB without a "${name}" mesh`);
    return found as THREE.BufferGeometry;
  };
  const leaves = find("leaves");
  if (!leaves.getAttribute("normal")) applyCrownNormals(leaves);
  return { branches: find("branches"), leaves };
}

export function parseTreeGlb(data: ArrayBuffer): Promise<TreeGeometry> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      data,
      "",
      (gltf) => {
        try {
          resolve(treeGeometryFrom(gltf.scene));
        } catch (error) {
          reject(error);
        }
      },
      reject,
    );
  });
}

// One fetch per file for the page's lifetime: the adaptive viewer rebuilds the scene when it steps a tier down. A failed
// fetch is forgotten so that the next build can try again.
const memo = <T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> => {
  let p = cache.get(key);
  if (!p) {
    p = make();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
};

export function createNetworkTreeSource(baseUrl: string): TreeSource {
  const geometries = new Map<string, Promise<TreeGeometry>>();
  const textures = new Map<string, Promise<TreeTextures>>();
  const load = (name: string) => {
    const t = new THREE.TextureLoader().loadAsync(`${baseUrl}/${name}.webp`);
    return t.then((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    });
  };
  return {
    geometry: (id) =>
      memo(geometries, id, async () => {
        const response = await fetch(`${baseUrl}/${id}.glb`);
        if (!response.ok) throw new Error(`${id}.glb: HTTP ${response.status}`);
        return parseTreeGlb(await response.arrayBuffer());
      }),
    textures: () =>
      memo(textures, "all", async () => {
        const [leaf, birch, oak] = await Promise.all([load("leaf-ash"), load("bark-birch"), load("bark-oak")]);
        return { leaf, birch, oak };
      }),
  };
}

export const TREE_ASSETS_URL = "/venues/barbatos/trees";

let source: TreeSource | null = null;

/** The tree source in use: the network one unless a test (or another scene) installed its own. */
export function treeSource(): TreeSource {
  return (source ??= createNetworkTreeSource(TREE_ASSETS_URL));
}

/** Replaces the tree source (tests); returns a function that restores the previous one. */
export function useTreeSource(next: TreeSource): () => void {
  const previous = source;
  source = next;
  return () => {
    source = previous;
  };
}

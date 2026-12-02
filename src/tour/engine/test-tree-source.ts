// Solo para tests: la fuente de árboles del motor leyendo los GLB reales de public/ del disco (sin red) y texturas falsas.
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { parseTreeGlb, type TreeGeometry, type TreeSource } from "./tree-assets";

/** The file as an ArrayBuffer of the test realm (jsdom: a Node Buffer's own ArrayBuffer fails GLTFLoader's instanceof). */
export function readArrayBuffer(file: string): ArrayBuffer {
  const bytes = fs.readFileSync(file);
  const out = new ArrayBuffer(bytes.length);
  new Uint8Array(out).set(bytes);
  return out;
}

export const TREES_DIR = path.resolve(__dirname, "../../../public/venues/barbatos/trees");
const DIR = TREES_DIR;

export function createDiskTreeSource(): TreeSource & { requested: string[] } {
  const cache = new Map<string, Promise<TreeGeometry>>();
  const requested: string[] = [];
  return {
    requested,
    geometry(id) {
      requested.push(id);
      let p = cache.get(id);
      if (!p) {
        p = parseTreeGlb(readArrayBuffer(path.join(DIR, `${id}.glb`)));
        cache.set(id, p);
      }
      return p;
    },
    textures: async () => ({ leaf: new THREE.Texture(), birch: new THREE.Texture(), oak: new THREE.Texture() }),
  };
}

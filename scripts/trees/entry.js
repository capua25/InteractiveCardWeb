// Browser side of the generator (bundled by generate.mjs): ez-tree needs a DOM, so it runs in headless Chromium.
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { Tree } from "@dgreenheck/ez-tree";

const toBase64 = (buffer) => {
  let s = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

window.buildVariant = async (spec) => {
  const tree = new Tree();
  tree.options.copy(JSON.parse(JSON.stringify(spec.options)));
  tree.options.seed = spec.seed;
  tree.generate();

  const branches = tree.branchesMesh.geometry.clone();
  const leaves = tree.leavesMesh.geometry.clone();
  tree.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tree);
  const scale = 1 / (box.max.y - box.min.y);
  for (const g of [branches, leaves]) g.scale(scale, scale, scale);
  // the bark repeat of ez-tree (texture.repeat = x, 1/y) is baked into the uvs: one shared texture, no per-variant matrix
  const { x, y } = spec.options.bark.textureScale;
  const uv = branches.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * x, uv.getY(i) / y);
  leaves.deleteAttribute("normal"); // recomputed at load (engine/tree-assets.ts applyCrownNormals): 12 bytes less per vertex
  // Round to a binary grid (positions 2^-14, normals 2^-8, uvs 2^-10): visually lossless, and the zeroed mantissa bits
  // make the file compress about twice as well. The tree is 1 high, so 2^-14 is 0.3 mm on a 5 m tree.
  const snap = { position: 16384, normal: 256, uv: 1024 };
  for (const g of [branches, leaves]) {
    for (const [name, steps] of Object.entries(snap)) {
      const a = g.getAttribute(name);
      if (!a) continue;
      for (let i = 0; i < a.array.length; i++) a.array[i] = Math.round(a.array[i] * steps) / steps;
    }
  }

  const group = new THREE.Group();
  const b = new THREE.Mesh(branches, new THREE.MeshStandardMaterial({ name: "bark" }));
  b.name = "branches";
  const l = new THREE.Mesh(leaves, new THREE.MeshStandardMaterial({ name: "leaves" }));
  l.name = "leaves";
  group.add(b, l);
  const glb = await new GLTFExporter().parseAsync(group, { binary: true });

  const bounds = new THREE.Box3().setFromObject(group);
  // horizontal radius of the crown as the farthest vertex from the trunk axis (the trunk stands at x = z = 0)
  let radius = 0;
  for (const g of [branches, leaves]) {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
  }
  return {
    glb: toBase64(glb),
    bytes: glb.byteLength,
    triangles: { branches: branches.index.count / 3, leaves: leaves.index.count / 3 },
    vertices: { branches: branches.getAttribute("position").count, leaves: leaves.getAttribute("position").count },
    bounds: { min: bounds.min.toArray(), max: bounds.max.toArray(), radius },
  };
};

/** Resizes an image (data URL) to `size` px squared and encodes it as webp. Returns base64. */
window.encodeTexture = async (dataUrl, size, quality) => {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, size, size);
  const blob = await new Promise((r) => c.toBlob(r, "image/webp", quality));
  return toBase64(await blob.arrayBuffer());
};
window.__ready = true;

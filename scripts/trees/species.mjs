// ez-tree option sets and the variant list for the venue trees (the approved prototype options of the session).
// Units are ez-tree units; every variant is rescaled to a height of 1 when exported, the scene scales it to metres.
// Each species comes in tiers: `full` (high), `light` (medium) and `lite` (low; also the neighbours' tree line).

const clone = (o) => JSON.parse(JSON.stringify(o));
const derive = (base, patch) => {
  const o = clone(base);
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === "object" && !Array.isArray(v)) o[k] = { ...o[k], ...v };
    else o[k] = v;
  }
  return o;
};
const withBranch = (base, branch, leaves = {}) => ({ ...clone(base), branch: { ...clone(base.branch), ...branch }, leaves: { ...clone(base.leaves), ...leaves } });

// ---- Lombardy-like poplar: dense columnar crown, 4.3 to 4.9 m in the scene.
export const POPLAR = {
  type: "deciduous",
  bark: { type: "birch", tint: 0xd8d2c4, flatShading: false, textured: true, textureScale: { x: 1, y: 1 } },
  branch: {
    levels: 2,
    angle: { 1: 14, 2: 28, 3: 0 },
    children: { 0: 34, 1: 5, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.02 },
    gnarliness: { 0: 0.03, 1: 0.05, 2: 0.08, 3: 0 },
    length: { 0: 30, 1: 7, 2: 3.5, 3: 1 },
    radius: { 0: 0.6, 1: 0.5, 2: 0.6, 3: 0.7 },
    sections: { 0: 8, 1: 4, 2: 2, 3: 2 },
    segments: { 0: 6, 1: 3, 2: 3, 3: 3 },
    start: { 1: 0.03, 2: 0.1, 3: 0 },
    taper: { 0: 0.8, 1: 0.7, 2: 0.7, 3: 0.7 },
    twist: { 0: 0, 1: 0, 2: 0, 3: 0 },
  },
  leaves: { type: "ash", billboard: "double", angle: 25, count: 6, start: 0, size: 3, sizeVariance: 0.4, tint: 0xffffff, alphaTest: 0.5 },
};
export const POPLAR_LIGHT = withBranch(POPLAR, { children: { 0: 22, 1: 3, 2: 0 }, sections: { 0: 6, 1: 3, 2: 2, 3: 2 } }, { count: 4, size: 4.2 });
export const POPLAR_LITE = withBranch(POPLAR, { children: { 0: 12, 1: 2, 2: 0 }, sections: { 0: 4, 1: 2, 2: 2, 3: 2 }, segments: { 0: 4, 1: 3, 2: 3, 3: 3 } }, { count: 3, size: 6.5 });

// ---- Young broadleaf (lawn trees, wall saplings, photinia): light crown on a grey, slender trunk.
export const BROADLEAF = {
  type: "deciduous",
  bark: { type: "birch", tint: 0xc9c5bc, flatShading: false, textured: true, textureScale: { x: 1, y: 3 } },
  branch: {
    levels: 2,
    angle: { 1: 38, 2: 45, 3: 0 },
    children: { 0: 10, 1: 4, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.012 },
    gnarliness: { 0: 0.05, 1: 0.1, 2: 0.08, 3: 0 },
    length: { 0: 24, 1: 10, 2: 4.5, 3: 1 },
    radius: { 0: 0.55, 1: 0.5, 2: 0.7, 3: 0.7 },
    sections: { 0: 8, 1: 5, 2: 3, 3: 2 },
    segments: { 0: 6, 1: 4, 2: 3, 3: 3 },
    start: { 1: 0.5, 2: 0.3, 3: 0 },
    taper: { 0: 0.7, 1: 0.7, 2: 0.7, 3: 0.7 },
    twist: { 0: 0.2, 1: 0, 2: 0, 3: 0 },
  },
  leaves: { type: "ash", billboard: "double", angle: 45, count: 10, start: 0.1, size: 3.6, sizeVariance: 0.5, tint: 0xffffff, alphaTest: 0.5 },
};
export const BROADLEAF_LIGHT = withBranch(BROADLEAF, { children: { 0: 7, 1: 3, 2: 0 } }, { count: 6, size: 4.2 });
export const BROADLEAF_LITE = withBranch(BROADLEAF, { children: { 0: 5, 1: 2, 2: 0 }, sections: { 0: 5, 1: 3, 2: 2, 3: 2 } }, { count: 4, size: 5.4 });

// ---- Young weeping willow: short trunk, drooping whips (negative force), small narrow leaves.
export const WILLOW = {
  type: "deciduous",
  bark: { type: "oak", tint: 0xd8d2c4, flatShading: false, textured: true, textureScale: { x: 0.5, y: 5 } },
  branch: {
    levels: 3,
    angle: { 1: 40, 2: 35, 3: 25 },
    children: { 0: 8, 1: 4, 2: 3 },
    force: { direction: { x: 0, y: -1, z: 0 }, strength: 0.028 },
    gnarliness: { 0: 0.03, 1: 0.08, 2: 0.05, 3: 0.02 },
    length: { 0: 13, 1: 9, 2: 8, 3: 6 },
    radius: { 0: 0.9, 1: 0.35, 2: 0.2, 3: 0.12 },
    sections: { 0: 4, 1: 6, 2: 6, 3: 4 },
    segments: { 0: 5, 1: 3, 2: 3, 3: 3 },
    start: { 1: 0.72, 2: 0.15, 3: 0.1 },
    taper: { 0: 0.7, 1: 0.7, 2: 0.7, 3: 0.7 },
    twist: { 0: 0, 1: 0, 2: 0, 3: 0 },
  },
  leaves: { type: "ash", billboard: "double", angle: 20, count: 7, start: 0.05, size: 2.6, sizeVariance: 0.4, tint: 0xffffff, alphaTest: 0.5 },
};
export const WILLOW_LIGHT = withBranch(WILLOW, { children: { 0: 7, 1: 3, 2: 3 }, sections: { 0: 3, 1: 4, 2: 4, 3: 3 } }, { count: 5, size: 3.2 });
export const WILLOW_LITE = withBranch(WILLOW, { levels: 2, children: { 0: 7, 1: 4, 2: 0 }, sections: { 0: 3, 1: 4, 2: 3, 3: 2 } }, { count: 6, size: 4.2 });

// ---- Neighbours' trees behind the perimeter wall: seen from afar, so only a rounded, cheap crown.
export const NEIGHBOUR = {
  type: "deciduous",
  bark: { type: "oak", tint: 0xc8c2b8, flatShading: false, textured: true, textureScale: { x: 0.5, y: 5 } },
  branch: {
    levels: 2,
    angle: { 1: 62, 2: 50, 3: 0 },
    children: { 0: 10, 1: 3, 2: 0 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.012 },
    gnarliness: { 0: 0.05, 1: 0.1, 2: 0.08, 3: 0 },
    length: { 0: 15, 1: 12, 2: 5, 3: 1 },
    radius: { 0: 0.9, 1: 0.5, 2: 0.7, 3: 0.7 },
    sections: { 0: 3, 1: 3, 2: 2, 3: 2 },
    segments: { 0: 4, 1: 3, 2: 3, 3: 3 },
    start: { 1: 0.12, 2: 0.3, 3: 0 },
    taper: { 0: 0.7, 1: 0.7, 2: 0.7, 3: 0.7 },
    twist: { 0: 0.2, 1: 0, 2: 0, 3: 0 },
  },
  leaves: { type: "ash", billboard: "double", angle: 45, count: 5, start: 0.1, size: 7.5, sizeVariance: 0.5, tint: 0xffffff, alphaTest: 0.5 },
};
export const NEIGHBOUR_LITE = withBranch(NEIGHBOUR, { children: { 0: 8, 1: 2, 2: 0 }, sections: { 0: 3, 1: 2, 2: 2, 3: 2 }, segments: { 0: 3, 1: 3, 2: 3, 3: 3 } }, { count: 3, size: 10 });

/**
 * The variants to build: `id` is the GLB file name; `tier` the quality it serves; `seed` makes the shape.
 * Tiers: full = high, light = medium, lite = low (neighbours: light = high and medium, lite = low).
 */
export const VARIANTS = [];
const add = (species, tier, options, seeds) => seeds.forEach((seed, i) => VARIANTS.push({ id: `${species}-${tier}-${i + 1}`, species, tier, seed, options }));
add("poplar", "full", POPLAR, [101, 202, 303]);
add("poplar", "light", POPLAR_LIGHT, [101, 202, 303]);
add("poplar", "lite", POPLAR_LITE, [101, 202, 303]);
add("broadleaf", "full", BROADLEAF, [777, 888, 999]);
add("broadleaf", "light", BROADLEAF_LIGHT, [777, 888, 999]);
add("broadleaf", "lite", BROADLEAF_LITE, [777, 888, 999]);
add("willow", "full", WILLOW, [31, 47]);
add("willow", "light", WILLOW_LIGHT, [31, 47]);
add("willow", "lite", WILLOW_LITE, [31, 47]);
add("neighbour", "light", NEIGHBOUR, [5, 9]);
add("neighbour", "lite", NEIGHBOUR_LITE, [5, 9]);

export const TEXTURES = {
  // name -> source file under @dgreenheck/ez-tree/src/lib/assets, and the size of the exported webp
  "leaf-ash": { file: "leaves/ash_color.png", size: 512, quality: 0.85 },
  "bark-birch": { file: "bark/birch_color_1k.jpg", size: 512, quality: 0.8 },
  "bark-oak": { file: "bark/oak_color_1k.jpg", size: 512, quality: 0.8 },
};

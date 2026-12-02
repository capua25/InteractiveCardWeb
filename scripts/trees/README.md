# Venue trees (ez-tree, offline)

The park and neighbour trees of the Barbato's tour are procedural trees from
[`@dgreenheck/ez-tree`](https://github.com/dgreenheck/ez-tree) (MIT), generated **offline** into static assets. The
package is a devDependency only: it embeds ~4 MB of textures and loads them through `TextureLoader` at import time (it
needs `document`), so it never ships in the app bundle nor runs on the server.

## Regenerate

```bash
npm run trees:generate            # writes the assets
npm run trees:generate -- --stats # prints triangles / bytes per variant, writes nothing
```

It bundles `entry.js` with esbuild, opens it in headless Chromium (Playwright; set `CHROMIUM_PATH` to use another
binary), builds every variant listed in `species.mjs`, exports each one with `GLTFExporter` and writes:

- `public/venues/barbatos/trees/<species>-<tier>-<n>.glb`: geometry only (`branches` and `leaves` meshes), normalised
  to a height of 1 with the trunk at the origin. Positions, normals and uvs are snapped to a binary grid (compresses
  about twice as well); leaf normals are left out and rebuilt at load (`applyCrownNormals`, engine/tree-assets.ts); the
  bark repeat is baked into the uvs.
- `public/venues/barbatos/trees/{leaf-ash,bark-birch,bark-oak}.webp`: the only three textures used, resized to 512 px.
- `src/tour/scenes/barbatos/elements/trees/tree-manifest.json`: triangles, bytes and crown radius (per metre of height)
  of each variant. The scene reads it to fit every crown inside the footprint the layout reserves for it, and the
  tests read it to check those footprints. Commit it with the assets.

Tiers: `full` serves the high quality level, `light` medium and `lite` low (neighbours: `light` on high and medium).

## Change a species

Edit the option sets in `species.mjs` (ez-tree options, see its `TreeOptions`), run the generator, look at the tour
(`npm run dev`, `/barbatos?quality=high|medium|low`) and commit the regenerated files together with the script. Each
variant must stay under 65 535 vertices per part (ez-tree uses 16-bit indices); the generator refuses to write one that
does not. Where the trees stand and how tall they are comes from the scene layout (`elements/trees/plan.ts`).

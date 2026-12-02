// Offline generator of the venue trees: ez-tree (MIT, devDependency) runs in headless Chromium (it needs a DOM) and each
// variant is exported with GLTFExporter as geometry-only GLB, plus the three textures actually used as small webp files.
// Usage: npm run trees:generate [-- --stats]   (--stats prints the table without writing files)
// Output: public/venues/barbatos/trees/{<variant>.glb, leaf-ash.webp, bark-birch.webp, bark-oak.webp} and the measured
// facts of each variant (triangles, bytes, crown radius per unit of height) in src/tour/scenes/barbatos/elements/trees/tree-manifest.json
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEXTURES, VARIANTS } from "./species.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const outDir = path.join(root, "public/venues/barbatos/trees");
const manifestFile = path.join(root, "src/tour/scenes/barbatos/elements/trees/tree-manifest.json");
const assets = path.join(root, "node_modules/@dgreenheck/ez-tree/src/lib/assets");
const statsOnly = process.argv.includes("--stats");

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "trees-gen-"));
await build({
  entryPoints: [path.join(here, "entry.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: path.join(scratch, "bundle.js"),
  absWorkingDir: root,
  logLevel: "error",
});
fs.writeFileSync(path.join(scratch, "index.html"), '<!doctype html><html><body><script type="module" src="bundle.js"></script></body></html>');
// Only the two generated files are served (an explicit map, never a path built from the request), on loopback only.
const FILES = {
  "/": { file: path.join(scratch, "index.html"), type: "text/html" },
  "/index.html": { file: path.join(scratch, "index.html"), type: "text/html" },
  "/bundle.js": { file: path.join(scratch, "bundle.js"), type: "text/javascript" },
};
const server = http
  .createServer((req, res) => {
    const entry = FILES[new URL(req.url ?? "/", "http://localhost").pathname];
    if (!entry) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": entry.type });
    fs.createReadStream(entry.file).pipe(res);
  })
  .listen(0, "127.0.0.1");

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("pageerror", e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });

  const manifest = { generator: "scripts/trees/generate.mjs", library: "@dgreenheck/ez-tree (MIT)", variants: {}, textures: {} };
  if (!statsOnly) fs.mkdirSync(outDir, { recursive: true });
  for (const v of VARIANTS) {
    const r = await page.evaluate((spec) => window.buildVariant(spec), v);
    const tri = r.triangles.branches + r.triangles.leaves;
    if (Math.max(r.vertices.branches, r.vertices.leaves) >= 65535) throw new Error(`${v.id}: more than 65 535 vertices`);
    manifest.variants[v.id] = {
      species: v.species, tier: v.tier, seed: v.seed, bytes: r.bytes, triangles: tri, branchTriangles: r.triangles.branches, leafTriangles: r.triangles.leaves,
      radius: Math.ceil(r.bounds.radius * 1e4) / 1e4, // rounded up: the scene fits crowns to footprints with it top: +r.bounds.max[1].toFixed(4), bottom: +r.bounds.min[1].toFixed(4),
    };
    console.log(`${v.id.padEnd(18)} tri ${String(tri).padStart(6)} (bark ${r.triangles.branches}, leaves ${r.triangles.leaves})  ${(r.bytes / 1024).toFixed(0)} kB  radius/height ${r.bounds.radius.toFixed(3)}`);
    if (!statsOnly) fs.writeFileSync(path.join(outDir, `${v.id}.glb`), Buffer.from(r.glb, "base64"));
  }
  for (const [name, t] of Object.entries(TEXTURES)) {
    const src = fs.readFileSync(path.join(assets, t.file));
    const mime = t.file.endsWith(".png") ? "image/png" : "image/jpeg";
    const b64 = await page.evaluate(([url, size, q]) => window.encodeTexture(url, size, q), [`data:${mime};base64,${src.toString("base64")}`, t.size, t.quality]);
    const bytes = Buffer.from(b64, "base64");
    manifest.textures[name] = { bytes: bytes.length, size: t.size };
    console.log(`${name.padEnd(18)} ${t.size}px webp ${(bytes.length / 1024).toFixed(0)} kB`);
    if (!statsOnly) fs.writeFileSync(path.join(outDir, `${name}.webp`), bytes);
  }
  if (!statsOnly) fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + "\n");
} finally {
  await browser.close();
  server.close();
  fs.rmSync(scratch, { recursive: true, force: true });
}

import * as THREE from "three";
import type { QualityTier } from "../types";
import { makeFoliageTextures } from "./foliage-textures";

export function rng(seed: number): () => number {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise(
  g: CanvasRenderingContext2D,
  s: number,
  n: number,
  r: number,
  colors: string[],
  alpha: number,
): void {
  const R = rng(n);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha;
    g.fillStyle = colors[(R() * colors.length) | 0];
    g.fillRect(R() * s, R() * s, r, r);
  }
  g.globalAlpha = 1;
}

export function canvasTex(
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d") as CanvasRenderingContext2D, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAnisotropy;
  return t;
}

// Lado (px) de la textura de la piedra por nivel: el doble de resolución en high, con las mismas piedras (el dibujo
// escala con el tile), para que el relieve (bump) y el borde de cada piedra se lean de cerca.
export const STONE_TEXTURE_SIZE: Record<QualityTier, number> = { high: 512, medium: 256, low: 256 };

export const TEXTURE_KEYS = [
  "stone", "ceiling", "wood", "roof", "gravel",
  "plaster", "wallLow", "cement", "grass", "carpet", "block", "fluted", "marble", "panel",
  "leaves", "photiniaLeaves", "willow", "lavender", "flax",
] as const;
export type TextureKey = (typeof TEXTURE_KEYS)[number];
export type Textures = Record<TextureKey, THREE.Texture>;

// Todas las texturas del recorrido, generadas una vez por montaje. El follaje (tarjetas con alphaTest) se dibuja a
// 512 px en desktop y 256 px en celulares.
export function makeTextures(maxAnisotropy: number, detail: QualityTier = "high"): Textures {
  const tex = (size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) =>
    canvasTex(size, draw, maxAnisotropy);

  const stone = tex(STONE_TEXTURE_SIZE[detail], (g, s) => {
    const R = rng(7);
    const k = s / 256; // las medidas están dadas para el tile de 256 px
    g.fillStyle = "#5a6168";
    g.fillRect(0, 0, s, s);
    let y = 0;
    while (y < s) {
      const rh = (22 + R() * 20) * k;
      let x = -R() * 30 * k;
      while (x < s) {
        const rw = (28 + R() * 34) * k;
        g.fillStyle = `hsl(${205 + R() * 15},${8 + R() * 4}%,${62 + R() * 16}%)`;
        if (R() < 0.08) g.fillStyle = "#9c9a94"; // piedra más clara, sin tinte cálido (bajo el sol dorado viraba a ladrillo)
        g.beginPath();
        g.roundRect(x + 2 * k, y + 2 * k, rw - 4 * k, rh - 4 * k, (6 + R() * 6) * k);
        g.fill();
        x += rw;
      }
      y += rh;
    }
    noise(g, s, 3000 * k * k, 2 * k, ["#000", "#fff"], 0.08);
  });

  const ceiling = tex(256, (g, s) => {
    const R = rng(3);
    const ph = s / 8;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(${26 + R() * 8},${42 + R() * 10}%,${36 + R() * 12}%)`;
      g.fillRect(0, i * ph, s, ph);
      g.strokeStyle = "rgba(60,30,10,.25)";
      g.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        const yy = i * ph + R() * ph;
        g.moveTo(0, yy);
        g.bezierCurveTo(s * 0.3, yy + R() * 6 - 3, s * 0.6, yy + R() * 6 - 3, s, yy);
        g.stroke();
      }
      g.fillStyle = "rgba(30,15,5,.6)";
      g.fillRect(0, i * ph, s, 2);
    }
  });

  const roof = tex(128, (g, s) => {
    for (let x = 0; x < s; x++) {
      const v = 175 + 80 * (0.5 + 0.5 * Math.sin((x / s) * Math.PI * 2 * 8));
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.fillRect(x, 0, 1, s);
    }
    noise(g, s, 600, 2, ["#000", "#888"], 0.1);
  });

  const gravel = tex(256, (g, s) => {
    g.fillStyle = "#a0b8dc";
    g.fillRect(0, 0, s, s);
    const R = rng(11);
    for (let i = 0; i < 4000; i++) {
      const v = (150 + R() * 75) | 0;
      g.fillStyle = `rgb(${v - 25},${v - 5},${v + 25})`;
      g.beginPath();
      g.arc(R() * s, R() * s, 0.8 + R() * 2, 0, 7);
      g.fill();
    }
  });

  const plaster = tex(256, (g, s) => {
    g.fillStyle = "#ec9680";
    g.fillRect(0, 0, s, s);
    noise(g, s, 6000, 2, ["#f4a48c", "#d27c68"], 0.12);
  });
  const wallLow = tex(256, (g, s) => {
    g.fillStyle = "#a8a296";
    g.fillRect(0, 0, s, s);
    noise(g, s, 5000, 2, ["#b4aea2", "#9a9488"], 0.12);
    // juntas de mortero gris: hiladas de 16 px, bloques de 32 px alternados
    g.fillStyle = "#7f7b74";
    for (let row = 0; row < s / 16; row++) {
      g.fillRect(0, row * 16, s, 1);
      const off = row % 2 ? 16 : 0;
      for (let x = off; x < s; x += 32) g.fillRect(x, row * 16, 1, 16);
    }
  });
  const cement = tex(256, (g, s) => {
    g.fillStyle = "#cdc9c0";
    g.fillRect(0, 0, s, s);
    noise(g, s, 6000, 2, ["#fff", "#8f8a80"], 0.1);
    noise(g, s, 40, 30, ["#bdb8ad"], 0.15);
  });
  const grass = tex(256, (g, s) => {
    g.fillStyle = "#6eaa6e";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? "rgba(0,0,0,.03)" : "rgba(255,255,255,.03)";
      g.fillRect(0, i * 64, s, 64);
    }
    const R = rng(21);
    g.globalAlpha = 0.25;
    g.fillStyle = "#a0b078";
    for (let i = 0; i < 40; i++) {
      const cx = R() * s, cy = R() * s;
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
        g.beginPath();
        g.arc(cx + dx, cy + dy, 18, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    noise(g, s, 9000, 2, ["#78b478", "#5c9658"], 0.5);
  });
  const carpet = tex(128, (g, s) => {
    g.fillStyle = "#962020";
    g.fillRect(0, 0, s, s);
    noise(g, s, 3000, 1, ["#b83030", "#5e1010"], 0.25);
  });

  // Bloque de hormigón gris del interior: tile de 0,8 × 0,8 m (UNIT.block) = 2 bloques de 0,4 × 0,2 m por hilada
  // y 4 hiladas, trabadas medio bloque. 256 px → 128 px por bloque, junta de 3 px. Los bloques se pintan con
  // envoltura horizontal para que el tile cierre sin costura.
  const block = tex(256, (g, s) => {
    const R = rng(31);
    g.fillStyle = "#7c8176"; // mortero
    g.fillRect(0, 0, s, s);
    const bw = s / 2, bh = s / 4, joint = 3;
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let k = -1; k < 2; k++) {
        const x = off + k * bw;
        const l = 56 + R() * 6;
        g.fillStyle = `hsl(${92 + R() * 8},${6 + R() * 3}%,${l}%)`;
        g.fillRect(x + joint / 2, row * bh + joint / 2, bw - joint, bh - joint);
      }
    }
    noise(g, s, 5000, 2, ["#000", "#fff"], 0.07);
  });

  // Listones verticales negros (paneles y frente de la barra): 8 estrías por tile de 0,56 m = 7 cm cada una.
  const fluted = tex(128, (g, s) => {
    const period = s / 8;
    g.fillStyle = "#0b0b0c";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "#26272a";
      g.fillRect(i * period + 3, 0, period - 7, s);
      g.fillStyle = "#3a3b3f"; // brillo del borde del listón
      g.fillRect(i * period + 3, 0, 2, s);
    }
  });

  // Mármol blanco con vetas grises suaves (revestimiento de la cocina, foto 10): tile de 2,8 m (UNIT.marble). Las vetas
  // se dibujan con desplazamientos de ±s para que el tile cierre sin costura.
  const marble = tex(256, (g, s) => {
    const R = rng(41);
    g.fillStyle = "#f4f4f2";
    g.fillRect(0, 0, s, s);
    noise(g, s, 1500, 3, ["#e9eaea", "#fbfbfa"], 0.3);
    // vetas largas en diagonal (como el porcelanato de la foto): trazos suaves, cada tanto una rama fina
    const vein = (width: number, alpha: number, steps: number, heading: number) => {
      let x = R() * s, y = R() * s;
      let a = heading + (R() - 0.5) * 0.5;
      const pts: [number, number][] = [[x, y]];
      for (let i = 0; i < steps; i++) {
        a += (R() - 0.5) * 0.5;
        const step = 18 + R() * 22;
        x += Math.cos(a) * step;
        y += Math.sin(a) * step;
        pts.push([x, y]);
      }
      g.strokeStyle = `rgba(140,142,145,${alpha})`;
      g.lineWidth = width;
      g.lineCap = "round";
      g.lineJoin = "round";
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
        g.beginPath();
        g.moveTo(pts[0][0] + dx, pts[0][1] + dy);
        for (const [px, py] of pts.slice(1)) g.lineTo(px + dx, py + dy);
        g.stroke();
      }
    };
    g.filter = "blur(0.8px)";
    for (let i = 0; i < 4; i++) vein(2.2 + R() * 1.4, 0.5 + R() * 0.2, 12, 0.9);
    for (let i = 0; i < 5; i++) vein(1 + R() * 0.6, 0.3 + R() * 0.15, 9, 0.9 + (R() - 0.5) * 1.2);
    g.filter = "none";
  });

  // Cielorraso de paneles blancos (cocina y pasillo): tablas verticales de 0,3 m en el tile de 2,4 m (UNIT.panel).
  const panel = tex(256, (g, s) => {
    g.fillStyle = "#efeee9";
    g.fillRect(0, 0, s, s);
    noise(g, s, 2500, 2, ["#fff", "#d8d6cf"], 0.12);
    const pw = s / 8;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "rgba(150,148,140,.32)";
      g.fillRect(i * pw, 0, 2, s);
      g.fillStyle = "rgba(255,255,255,.5)";
      g.fillRect(i * pw + 2, 0, 1, s);
    }
  });

  return {
    stone, ceiling, wood: ceiling, roof, gravel, plaster, wallLow, cement, grass, carpet, block, fluted, marble, panel,
    ...makeFoliageTextures(detail, maxAnisotropy),
  };
}

// Texturas compartidas entre montajes, por nivel de detalle y anisotropía: reabrir el recorrido (o el doble montaje
// de StrictMode en dev) no vuelve a dibujar ~15 canvas. Los objetos (y sus píxeles en memoria) quedan en el cache;
// cuando el último visor que las usa las suelta se libera su copia en la GPU de ese renderer (que se está yendo). Un
// renderer nuevo las vuelve a subir solo, porque three re-sube una textura liberada al usarla de nuevo.
const shared = new Map<string, { textures: Textures; users: number }>();

export function acquireTextures(maxAnisotropy: number, detail: QualityTier = "high"): Textures {
  const key = `${detail}|${maxAnisotropy}`;
  let entry = shared.get(key);
  if (!entry) {
    entry = { textures: makeTextures(maxAnisotropy, detail), users: 0 };
    shared.set(key, entry);
  }
  entry.users++;
  return entry.textures;
}

/** Suelta texturas de `acquireTextures` (libera la GPU al quedar sin usuarios); las que no vienen del cache se liberan ya. */
export function releaseTextures(textures: Textures): void {
  const entry = [...shared.values()].find((e) => e.textures === textures);
  if (entry && --entry.users > 0) return;
  if (entry) entry.users = 0;
  for (const t of new Set(Object.values(textures))) t.dispose();
}

/** Solo para tests: vacía el cache compartido. */
export function clearSharedTextures(): void {
  shared.clear();
}

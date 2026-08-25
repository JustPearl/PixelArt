import type { DitherMode } from "./types";
import { packRGB, unpackRGB } from "./types";

/** Median-cut color quantization. Returns packed 0xRRGGBB palette. */
export function quantizePalette(src: HTMLCanvasElement, n: number): number[] {
  const ctx = src.getContext("2d", { willReadFrequently: true })!;
  const { data, width, height } = ctx.getImageData(0, 0, src.width, src.height);
  const total = width * height;
  const maxSamples = 42000;
  const stride = Math.max(1, Math.floor(total / maxSamples));
  const samples: number[] = [];
  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    samples.push(packRGB(data[o], data[o + 1], data[o + 2]));
  }
  if (samples.length === 0) return [packRGB(128, 128, 128)];

  let boxes: number[][] = [samples];
  while (boxes.length < n) {
    let bi = -1;
    let bestRange = 0;
    let bestCh = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length < 2) continue;
      for (let ch = 0; ch < 3; ch++) {
        const shift = 16 - ch * 8;
        let min = 255;
        let max = 0;
        for (let j = 0; j < box.length; j++) {
          const v = (box[j] >> shift) & 255;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        const range = max - min;
        if (range > bestRange) {
          bestRange = range;
          bi = i;
          bestCh = ch;
        }
      }
    }
    if (bi === -1) break;
    const box = boxes[bi];
    const shift = 16 - bestCh * 8;
    box.sort((a, b) => ((a >> shift) & 255) - ((b >> shift) & 255));
    const half = box.length >> 1;
    boxes.splice(bi, 1, box.slice(0, half), box.slice(half));
  }

  const palette = boxes.map((box) => {
    let r = 0, g = 0, b = 0;
    for (const p of box) {
      r += (p >> 16) & 255;
      g += (p >> 8) & 255;
      b += p & 255;
    }
    const L = box.length;
    return packRGB(Math.round(r / L), Math.round(g / L), Math.round(b / L));
  });
  return palette;
}

/** Sort palette for ergonomic display: hue wheel first, muted/grays at the end. */
export function sortPaletteForDisplay(palette: number[]): number[] {
  const scored = palette.map((p) => {
    const [r, g, b] = unpackRGB(p);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const s = d === 0 ? 0 : d / (255 - Math.abs(2 * l - 255));
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { p, s, h, l };
  });
  const chroma = scored.filter((c) => c.s >= 0.13).sort((a, b) => a.h - b.h || a.l - b.l);
  const muted = scored.filter((c) => c.s < 0.13).sort((a, b) => a.l - b.l);
  return [...chroma, ...muted].map((c) => c.p);
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Map every pixel to its target palette index, with optional dithering. */
export function buildTargets(
  src: HTMLCanvasElement,
  palette: number[],
  dither: DitherMode,
): Uint8Array {
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext("2d", { willReadFrequently: true })!;
  const { data } = ctx.getImageData(0, 0, w, h);
  const n = palette.length;
  const pr = new Int32Array(n);
  const pg = new Int32Array(n);
  const pb = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = unpackRGB(palette[i]);
    pr[i] = r; pg[i] = g; pb[i] = b;
  }
  const nearest = (r: number, g: number, b: number): number => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < n; i++) {
      const dr = r - pr[i];
      const dg = g - pg[i];
      const db = b - pb[i];
      const d = dr * dr * 2 + dg * dg * 3 + db * db * 2.4;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  const targets = new Uint8Array(w * h);

  if (dither === "off") {
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      targets[i] = nearest(data[o], data[o + 1], data[o + 2]);
    }
    return targets;
  }

  if (dither === "ordered") {
    const spread = 30;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const o = i * 4;
        const t = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * spread;
        targets[i] = nearest(
          clamp255(data[o] + t),
          clamp255(data[o + 1] + t),
          clamp255(data[o + 2] + t),
        );
      }
    }
    return targets;
  }

  // classic Floyd–Steinberg error diffusion
  const err = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    err[i * 3] = data[o];
    err[i * 3 + 1] = data[o + 1];
    err[i * 3 + 2] = data[o + 2];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const e = i * 3;
      const r = clamp255(err[e]);
      const g = clamp255(err[e + 1]);
      const b = clamp255(err[e + 2]);
      const idx = nearest(r, g, b);
      targets[i] = idx;
      const er = r - pr[idx];
      const eg = g - pg[idx];
      const eb = b - pb[idx];
      if (x + 1 < w) {
        const j = e + 3;
        err[j] += (er * 7) / 16;
        err[j + 1] += (eg * 7) / 16;
        err[j + 2] += (eb * 7) / 16;
      }
      if (y + 1 < h) {
        if (x > 0) {
          const j = e + w * 3 - 3;
          err[j] += (er * 3) / 16;
          err[j + 1] += (eg * 3) / 16;
          err[j + 2] += (eb * 3) / 16;
        }
        {
          const j = e + w * 3;
          err[j] += (er * 5) / 16;
          err[j + 1] += (eg * 5) / 16;
          err[j + 2] += (eb * 5) / 16;
        }
        if (x + 1 < w) {
          const j = e + w * 3 + 3;
          err[j] += er / 16;
          err[j + 1] += eg / 16;
          err[j + 2] += eb / 16;
        }
      }
    }
  }
  return targets;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** Count of target pixels per palette index. */
export function countTargets(targets: Uint8Array, paletteSize: number): Int32Array {
  const counts = new Int32Array(paletteSize);
  for (let i = 0; i < targets.length; i++) counts[targets[i]]++;
  return counts;
}

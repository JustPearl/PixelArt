export type DitherMode = "off" | "ordered" | "classic";

export interface GameConfig {
  /** art id from the built-in gallery, or "upload" */
  kind: string;
  name: string;
  /** longest grid side in cells, 96..480 */
  size: number;
  /** palette size, 4..64 */
  colors: number;
  dither: DitherMode;
  /** 0..1 — 0 painterly/soft, 1 crisp pixel blocks */
  sharp: number;
  /** dataURL of uploaded image when kind === "upload" */
  uploadDataUrl?: string;
  /** actual grid width in cells (set once prepared; defaults to size) */
  w?: number;
  /** actual grid height in cells */
  h?: number;
}

/** Fully prepared artwork: palette + per-pixel target index */
export interface PreparedArt {
  cfg: GameConfig;
  /** packed 0xRRGGBB entries, sorted for display */
  palette: number[];
  /** target palette index per pixel, length w*h */
  targets: Uint8Array;
  /** grid width in cells */
  w: number;
  /** grid height in cells */
  h: number;
}

export interface SaveData {
  v: number;
  cfg: GameConfig;
  palette: number[];
  targetsB64: string;
  paintB64: string;
  score: number;
  elapsed: number;
  ts: number;
  /** grid dimensions (uploads keep aspect ratio; absent in legacy square saves) */
  gw?: number;
  gh?: number;
}

export function packRGB(r: number, g: number, b: number): number {
  return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}
export function unpackRGB(p: number): [number, number, number] {
  return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
}
export function cssColor(packed: number): string {
  const [r, g, b] = unpackRGB(packed);
  return `rgb(${r},${g},${b})`;
}
export function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

/** Color badge: A…Z for the first 26 colors, then numbers 27…64 */
export function colorLabel(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : String(i + 1);
}

/** Readable ink for text drawn on top of a packed 0xRRGGBB color. */
export function swatchInk(packed: number): string {
  const [r, g, b] = unpackRGB(packed);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150
    ? "rgba(9,16,25,0.66)"
    : "rgba(244,251,253,0.9)";
}

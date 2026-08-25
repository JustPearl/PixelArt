export type DitherMode = "off" | "ordered" | "classic";

export interface GameConfig {
  /** art id from the built-in gallery, or "upload" */
  kind: string;
  name: string;
  /** square grid size (W = H), 96..480 */
  size: number;
  /** palette size, 4..64 */
  colors: number;
  dither: DitherMode;
  /** 0..1 — 0 painterly/soft, 1 crisp pixel blocks */
  sharp: number;
  /** dataURL of uploaded image when kind === "upload" */
  uploadDataUrl?: string;
}

/** Fully prepared artwork: palette + per-pixel target index */
export interface PreparedArt {
  cfg: GameConfig;
  /** packed 0xRRGGBB entries, sorted for display */
  palette: number[];
  /** target palette index per pixel, length size*size */
  targets: Uint8Array;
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

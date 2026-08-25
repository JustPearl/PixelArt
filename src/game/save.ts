import type { SaveData } from "./types";

const KEY = "pl.save.v1";
const SETTINGS_KEY = "pl.settings.v1";

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** RLE-encode paint values (-1..255) as bytes [run, value+1] */
export function encodePaint(paint: Int16Array): string {
  const out: number[] = [];
  let i = 0;
  while (i < paint.length) {
    const v = paint[i];
    let run = 1;
    while (i + run < paint.length && paint[i + run] === v && run < 255) run++;
    out.push(run, v + 1);
    i += run;
  }
  return bytesToB64(Uint8Array.from(out));
}

export function decodePaint(b64: string, len: number): Int16Array {
  const bytes = b64ToBytes(b64);
  const out = new Int16Array(len).fill(-1);
  let p = 0;
  for (let i = 0; i + 1 < bytes.length && p < len; i += 2) {
    const run = bytes[i];
    const v = bytes[i + 1] - 1;
    out.fill(v === -1 ? -1 : v, p, Math.min(p + run, len));
    p += run;
  }
  return out;
}

export function encodeBytes(u8: Uint8Array): string {
  return bytesToB64(u8);
}

export function decodeBytes(b64: string): Uint8Array {
  return b64ToBytes(b64);
}

export function saveToDisk(data: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    if (d.v !== 1 || !d.cfg || !d.palette || !d.targetsB64 || !d.paintB64) return null;
    return d;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export interface SavedSettings {
  size: number;
  colors: number;
  dither: string;
  sharp: number;
}

export function loadSettings(): SavedSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSettings;
  } catch {
    return null;
  }
}

export function saveSettings(s: SavedSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

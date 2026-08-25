import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { sfx, buzz } from "../game/audio";
import { prepareSource } from "../game/art";
import { buildTargets, countTargets, quantizePalette, sortPaletteForDisplay } from "../game/quantize";
import { clearSave, encodeBytes, encodePaint, saveToDisk } from "../game/save";
import type { GameConfig, PreparedArt } from "../game/types";
import { colorLabel, cssColor, fmtInt, swatchInk, unpackRGB } from "../game/types";
import {
  IconBack, IconBrush, IconCheck, IconDownload, IconEraser, IconEye, IconFit,
  IconGrid, IconMinus, IconMove, IconMute, IconPlus, IconReplay, IconSound,
  IconSparkle, IconUndo, IconX,
} from "./icons";

export interface ResumePayload {
  paint: Int16Array;
  score: number;
  elapsed: number;
}

interface Stats {
  time: number;
  score: number;
  maxCombo: number;
  acc: number;
  grade: string;
}

interface Banner {
  id: number;
  text: string;
  kind: "gold" | "coral" | "aqua";
}

interface UICallbacks {
  bump: () => void;
  setSelected: (i: number) => void;
  banner: (text: string, kind: Banner["kind"]) => void;
  setRush: (b: boolean) => void;
  onComplete: (s: Stats) => void;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; ttl: number; size: number; color: string; grav: number;
}

interface UndoStroke {
  cells: { i: number; prev: number }[];
}

const RUSH_AT = 20;

class LoomEngine {
  W: number; H: number; total: number;
  palette: number[];
  /** readable ink per palette color for guide badges, composited over the
   *  dimmed background color — one set for ghost-on, one for ghost-off */
  inkGhost: string[] = [];
  inkNoGhost: string[] = [];
  targets: Uint8Array;
  paint: Int16Array;
  remaining: Int32Array;
  colorCells: number[][];
  errorSet = new Set<number>();

  baseCanvas: HTMLCanvasElement;
  paintCanvas: HTMLCanvasElement;
  paintImg: ImageData;
  errorCanvas: HTMLCanvasElement;
  errorImg: ImageData;

  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cw = 0; ch = 0; dpr = 1;
  view = { s: 4, ox: 0, oy: 0 };
  fitS = 4;

  tool: "brush" | "eraser" | "move" = "brush";
  selected = 0;
  ghost = false;
  grid = false;
  showErrors = true;

  score = 0; combo = 0; maxCombo = 0; comboT = 0;
  correct = 0; wrongOps = 0; rightOps = 0;
  hints = 3;
  elapsedBase = 0; t0 = 0;

  particles: Particle[] = [];
  undoStack: UndoStroke[] = [];
  stroke: UndoStroke | null = null;
  hintQueue: number[] = [];
  hintStroke: UndoStroke | null = null;

  pointers = new Map<number, { x: number; y: number }>();
  pinch: { d0: number; mid0: { x: number; y: number }; view: { s: number; ox: number; oy: number } } | null = null;
  pan: { x: number; y: number; ox: number; oy: number } | null = null;
  lastCell = -1;
  viewTouched = false;
  shakeT = -9999;

  paintDirty = true; viewDirty = true; errorDirty = true;
  lastSave = 0; saveDirty = false;
  lastSfx = 0;
  raf = 0; lastFrame = 0;
  destroyed = false;
  completeFired = false;
  milestones = [false, false, false];
  fwTimer = 0; fwUntil = 0;

  cfg: GameConfig;
  targetsB64: string;
  cb: UICallbacks;
  ro: ResizeObserver | null = null;
  ops = 0;

  constructor(canvas: HTMLCanvasElement, cfg: GameConfig, art: PreparedArt, resume: ResumePayload | null, cb: UICallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.cfg = cfg;
    this.cb = cb;
    this.W = art.w;
    this.H = art.h;
    this.total = this.W * this.H;
    this.palette = art.palette;
    this.targets = art.targets;
    this.paint = resume ? resume.paint.slice() : new Int16Array(this.total).fill(-1);
    this.score = resume?.score ?? 0;
    this.elapsedBase = resume?.elapsed ?? 0;
    this.targetsB64 = encodeBytes(this.targets);
    // guide-badge inks: contrast is judged against the color as it actually
    // appears on canvas — palette tinted over the backdrop at the ghost alpha
    const inkOver = (p: number, a: number): string => {
      const [r, g, b] = unpackRGB(p);
      const lum =
        0.299 * (r * a + 11 * (1 - a)) +
        0.587 * (g * a + 26 * (1 - a)) +
        0.114 * (b * a + 38 * (1 - a));
      return lum > 150 ? "rgba(9,16,25,0.7)" : "rgba(244,251,253,0.92)";
    };
    this.inkGhost = this.palette.map((p) => inkOver(p, 0.55));
    this.inkNoGhost = this.palette.map((p) => inkOver(p, 0.24));

    const n = this.palette.length;
    this.remaining = countTargets(this.targets, n);
    this.colorCells = Array.from({ length: n }, () => [] as number[]);
    for (let i = 0; i < this.total; i++) this.colorCells[this.targets[i]].push(i);

    // restore state from resume
    for (let i = 0; i < this.total; i++) {
      const p = this.paint[i];
      if (p !== -1) {
        this.remaining[p]--;
        if (p === this.targets[i]) this.correct++;
        else this.errorSet.add(i);
      }
    }

    // base canvas (full-color target)
    this.baseCanvas = document.createElement("canvas");
    this.baseCanvas.width = this.W;
    this.baseCanvas.height = this.H;
    const bimg = new ImageData(this.W, this.H);
    for (let i = 0; i < this.total; i++) {
      const [r, g, b] = unpackRGB(this.palette[this.targets[i]]);
      const o = i * 4;
      bimg.data[o] = r; bimg.data[o + 1] = g; bimg.data[o + 2] = b; bimg.data[o + 3] = 255;
    }
    this.baseCanvas.getContext("2d")!.putImageData(bimg, 0, 0);

    // paint layer
    this.paintCanvas = document.createElement("canvas");
    this.paintCanvas.width = this.W;
    this.paintCanvas.height = this.H;
    this.paintImg = new ImageData(this.W, this.H);
    for (let i = 0; i < this.total; i++) {
      const p = this.paint[i];
      if (p !== -1) {
        const [r, g, b] = unpackRGB(this.palette[p]);
        const o = i * 4;
        this.paintImg.data[o] = r; this.paintImg.data[o + 1] = g; this.paintImg.data[o + 2] = b; this.paintImg.data[o + 3] = 255;
      }
    }
    this.paintCanvas.getContext("2d")!.putImageData(this.paintImg, 0, 0);

    // error layer
    this.errorCanvas = document.createElement("canvas");
    this.errorCanvas.width = this.W;
    this.errorCanvas.height = this.H;
    this.errorImg = new ImageData(this.W, this.H);
  }

  elapsed() {
    return this.elapsedBase + (this.t0 ? (performance.now() - this.t0) / 1000 : 0);
  }

  start() {
    this.t0 = performance.now();
    const parent = this.canvas.parentElement!;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(parent);
    this.resize();
    this.fit();
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onCtx);
    window.addEventListener("pagehide", this.onHide);
    document.addEventListener("visibilitychange", this.onVis);
    this.lastFrame = performance.now();
    const loop = (t: number) => {
      if (this.destroyed) return;
      this.tick(t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onCtx);
    window.removeEventListener("pagehide", this.onHide);
    document.removeEventListener("visibilitychange", this.onVis);
  }

  private onCtx = (e: Event) => e.preventDefault();
  private onHide = () => this.saveNow();
  private onVis = () => { if (document.hidden) this.saveNow(); };

  resize() {
    const parent = this.canvas.parentElement!;
    const r = parent.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.canvas.width = Math.round(this.cw * this.dpr);
    this.canvas.height = Math.round(this.ch * this.dpr);
    this.canvas.style.width = `${this.cw}px`;
    this.canvas.style.height = `${this.ch}px`;
    if (!this.viewTouched) this.fit();
    this.viewDirty = true;
  }

  fit() {
    const s = Math.min(this.cw / this.W, this.ch / this.H) * 0.94;
    this.view.s = s;
    this.fitS = s;
    this.view.ox = (this.cw - this.W * s) / 2;
    this.view.oy = (this.ch - this.H * s) / 2;
    this.viewDirty = true;
  }

  zoomAt(f: number, cx: number, cy: number) {
    const v = this.view;
    const s2 = Math.min(Math.max(v.s * f, this.fitS * 0.5), 56);
    const k = s2 / v.s;
    v.ox = cx - (cx - v.ox) * k;
    v.oy = cy - (cy - v.oy) * k;
    v.s = s2;
    this.viewTouched = true;
    this.viewDirty = true;
  }

  zoomBy(f: number) {
    this.zoomAt(f, this.cw / 2, this.ch / 2);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    this.zoomAt(Math.pow(1.0016, -e.deltaY), e.clientX - rect.left, e.clientY - rect.top);
  };

  private pos(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private cellAt(x: number, y: number): number {
    const px = Math.floor((x - this.view.ox) / this.view.s);
    const py = Math.floor((y - this.view.oy) / this.view.s);
    if (px < 0 || py < 0 || px >= this.W || py >= this.H) return -1;
    return py * this.W + px;
  }

  private onDown = (e: PointerEvent) => {
    sfx.unlock();
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.pos(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 2) {
      this.finishStroke();
      this.pan = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = {
        d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        view: { ...this.view },
      };
      return;
    }
    if (this.tool === "move") {
      this.pan = { x: p.x, y: p.y, ox: this.view.ox, oy: this.view.oy };
      this.viewTouched = true;
      return;
    }
    this.stroke = { cells: [] };
    this.lastCell = -1;
    this.paintAt(p.x, p.y);
  };

  private onMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.pos(e);
    this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s2 = Math.min(Math.max(this.pinch.view.s * (d / this.pinch.d0), this.fitS * 0.5), 56);
      const k = s2 / this.pinch.view.s;
      this.view.s = s2;
      this.view.ox = mid.x - (this.pinch.mid0.x - this.pinch.view.ox) * k;
      this.view.oy = mid.y - (this.pinch.mid0.y - this.pinch.view.oy) * k;
      this.viewTouched = true;
      this.viewDirty = true;
      return;
    }
    if (this.pan) {
      this.view.ox = this.pan.ox + (p.x - this.pan.x);
      this.view.oy = this.pan.oy + (p.y - this.pan.y);
      this.viewDirty = true;
      return;
    }
    if (this.stroke) this.paintAt(p.x, p.y);
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pinch && this.pointers.size < 2) {
      this.pinch = null;
      const rest = [...this.pointers.values()][0];
      if (rest && this.tool === "move") {
        this.pan = { x: rest.x, y: rest.y, ox: this.view.ox, oy: this.view.oy };
      }
      return;
    }
    if (this.pointers.size === 0) {
      this.pan = null;
      this.finishStroke();
    }
  };

  private paintAt(x: number, y: number) {
    const c = this.cellAt(x, y);
    if (c === -1 || c === this.lastCell) return;
    // interpolate a line from last cell so fast drags never leave gaps
    if (this.lastCell !== -1) {
      const lx = this.lastCell % this.W, ly = Math.floor(this.lastCell / this.W);
      const cx = c % this.W, cy = Math.floor(c / this.W);
      let x0 = lx, y0 = ly;
      const dx = Math.abs(cx - x0), dy = -Math.abs(cy - y0);
      const sx = x0 < cx ? 1 : -1, sy = y0 < cy ? 1 : -1;
      let err = dx + dy;
      let guard = 0;
      while (guard++ < 2000) {
        this.applyTo(y0 * this.W + x0);
        if (x0 === cx && y0 === cy) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    } else {
      this.applyTo(c);
    }
    this.lastCell = c;
  }

  private applyTo(i: number) {
    const erase = this.tool === "eraser";
    const prev = this.paint[i];
    if (erase) {
      if (prev === -1) return;
      this.ops++;
      this.paint[i] = -1;
      this.remaining[prev]++;
      if (prev === this.targets[i]) this.correct--;
      this.errorSet.delete(i);
      const o = i * 4;
      this.paintImg.data[o + 3] = 0;
      const now = performance.now();
      if (now - this.lastSfx > 50) { sfx.erase(); this.lastSfx = now; }
    } else {
      const c = this.selected;
      if (prev === c) return;
      this.ops++;
      if (prev !== -1) {
        this.remaining[prev]++;
        if (prev === this.targets[i]) this.correct--;
      }
      this.paint[i] = c;
      this.remaining[c]--;
      const [r, g, b] = unpackRGB(this.palette[c]);
      const o = i * 4;
      this.paintImg.data[o] = r; this.paintImg.data[o + 1] = g; this.paintImg.data[o + 2] = b; this.paintImg.data[o + 3] = 255;
      if (c === this.targets[i]) {
        this.correct++;
        this.rightOps++;
        this.errorSet.delete(i);
        this.onCorrect(i, c);
      } else {
        this.errorSet.add(i);
        this.onWrong();
      }
    }
    this.errorDirty = true;
    this.paintDirty = true;
    this.saveDirty = true;
    this.stroke?.cells.push({ i, prev });
    this.syncHud();
  }

  private onCorrect(i: number, c: number) {
    this.combo++;
    this.comboT = performance.now();
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const rush = this.combo >= RUSH_AT;
    this.score += (10 + Math.min(this.combo, 50)) * (rush ? 2 : 1);
    const now = performance.now();
    if (now - this.lastSfx > 45) {
      sfx.paint(this.combo);
      this.lastSfx = now;
    }
    // spark particle at the painted cell
    const px = i % this.W, py = Math.floor(i / this.W);
    const sx = this.view.ox + (px + 0.5) * this.view.s;
    const sy = this.view.oy + (py + 0.5) * this.view.s;
    this.spawnSpark(sx, sy, cssColor(this.palette[c]));
    if (rush && this.combo === RUSH_AT) {
      this.cb.setRush(true);
      this.cb.banner("CHROMA RUSH ×2", "gold");
      sfx.milestone();
    }
    if (this.remaining[c] === 0) this.colorClear(c, i);
    const prog = this.correct / this.total;
    const mi = prog >= 0.75 ? 2 : prog >= 0.5 ? 1 : prog >= 0.25 ? 0 : -1;
    if (mi >= 0 && !this.milestones[mi]) {
      this.milestones[mi] = true;
      this.score += 250;
      sfx.milestone();
      buzz(15);
      this.cb.banner(mi === 0 ? "QUARTER WOVEN · +250" : mi === 1 ? "HALFWAY THERE · +250" : "FINAL STRETCH · +250", "aqua");
    }
    if (this.correct === this.total && !this.completeFired) {
      this.completeFired = true;
      this.fwUntil = now + 2600;
      sfx.complete();
      buzz([30, 40, 60]);
      window.setTimeout(() => this.finish(), 1000);
    }
  }

  private onWrong() {
    this.combo = 0;
    this.cb.setRush(false);
    this.wrongOps++;
    this.shakeT = performance.now();
    sfx.wrong();
    buzz(30);
  }

  private colorClear(c: number, atCell: number) {
    this.score += 500;
    this.hints = Math.min(this.hints + 1, 9);
    sfx.colorClear();
    buzz([18, 25, 18]);
    this.cb.banner("COLOR COMPLETE · +500", "gold");
    const sx = this.view.ox + ((atCell % this.W) + 0.5) * this.view.s;
    const sy = this.view.oy + (Math.floor(atCell / this.W) + 0.5) * this.view.s;
    this.burst(sx, sy, cssColor(this.palette[c]), 26);
    const next = this.pickNext(atCell);
    if (next !== -1) this.cb.setSelected(next);
  }

  pickNext(fromCell: number): number {
    const n = this.palette.length;
    let best = -1;
    let bestScore = Infinity;
    const fx = fromCell % this.W, fy = Math.floor(fromCell / this.W);
    for (let c = 0; c < n; c++) {
      const rem = this.remaining[c];
      if (rem <= 0) continue;
      const cells = this.colorCells[c];
      let dsum = 0;
      let cnt = 0;
      const step = Math.max(1, Math.floor(cells.length / 90));
      for (let j = 0; j < cells.length && cnt < 90; j += step) {
        const ci = cells[j];
        if (this.paint[ci] !== -1 && this.paint[ci] === this.targets[ci]) continue;
        const dx = (ci % this.W) - fx, dy = Math.floor(ci / this.W) - fy;
        dsum += dx * dx + dy * dy;
        cnt++;
      }
      if (cnt === 0) continue;
      const score = dsum / cnt + rem * 2;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  private finishStroke() {
    if (this.stroke && this.stroke.cells.length > 0) {
      this.undoStack.push(this.stroke);
      if (this.undoStack.length > 40) this.undoStack.shift();
    }
    this.stroke = null;
    this.lastCell = -1;
    this.syncHud(true);
  }

  undo() {
    if (this.hintQueue.length) {
      this.hintQueue = [];
      this.hintStroke = null;
    }
    const s = this.undoStack.pop();
    if (!s) {
      this.cb.banner("NOTHING TO UNDO", "coral");
      return;
    }
    for (let k = s.cells.length - 1; k >= 0; k--) {
      const { i, prev } = s.cells[k];
      const cur = this.paint[i];
      if (cur !== -1) {
        this.remaining[cur]++;
        if (cur === this.targets[i]) this.correct--;
      }
      this.paint[i] = prev;
      if (prev !== -1) {
        this.remaining[prev]--;
        if (prev === this.targets[i]) this.correct++;
      }
      const o = i * 4;
      if (prev === -1) {
        this.paintImg.data[o + 3] = 0;
      } else {
        const [r, g, b] = unpackRGB(this.palette[prev]);
        this.paintImg.data[o] = r; this.paintImg.data[o + 1] = g; this.paintImg.data[o + 2] = b; this.paintImg.data[o + 3] = 255;
      }
      this.errorSet.delete(i);
      if (prev !== -1 && prev !== this.targets[i]) this.errorSet.add(i);
    }
    this.completeFired = false;
    this.paintDirty = true;
    this.errorDirty = true;
    this.saveDirty = true;
    sfx.ui();
    this.syncHud(true);
  }

  hint() {
    if (this.hintQueue.length) return;
    if (this.remaining[this.selected] <= 0) {
      const alt = this.pickNext(Math.floor(this.total / 2));
      if (alt === -1) return;
      this.cb.setSelected(alt);
      this.cb.banner("TRY THIS COLOR", "aqua");
      return;
    }
    if (this.hints <= 0) {
      this.cb.banner("NO HINTS — CLEAR A COLOR TO EARN ONE", "coral");
      buzz(25);
      return;
    }
    // BFS: grow a cluster of unpainted target cells of the selected color
    const c = this.selected;
    const cells = this.colorCells[c];
    let seed = -1;
    for (let tries = 0; tries < 40; tries++) {
      const cand = cells[Math.floor(Math.random() * cells.length)];
      if (this.paint[cand] === -1) { seed = cand; break; }
    }
    if (seed === -1) return;
    const seen = new Set<number>([seed]);
    const queue = [seed];
    const out: number[] = [];
    while (queue.length && out.length < 48) {
      const i = queue.shift()!;
      if (this.paint[i] !== -1) continue;
      out.push(i);
      const x = i % this.W, y = Math.floor(i / this.W);
      const nb = [
        x > 0 ? i - 1 : -1, x < this.W - 1 ? i + 1 : -1,
        y > 0 ? i - this.W : -1, y < this.H - 1 ? i + this.W : -1,
      ];
      for (const j of nb) {
        if (j !== -1 && !seen.has(j) && this.targets[j] === c) {
          seen.add(j);
          queue.push(j);
        }
      }
    }
    if (out.length === 0) return;
    this.hints--;
    this.hintQueue = out;
    this.hintStroke = { cells: [] };
    sfx.hint();
    this.syncHud(true);
  }

  private consumeHints() {
    if (!this.hintQueue.length) return;
    const batch = this.hintQueue.splice(0, 3);
    for (const i of batch) {
      const prev = this.paint[i];
      const c = this.selected;
      if (prev === c) continue;
      this.ops++;
      if (prev !== -1) {
        this.remaining[prev]++;
        if (prev === this.targets[i]) this.correct--;
      }
      this.paint[i] = c;
      this.remaining[c]--;
      const [r, g, b] = unpackRGB(this.palette[c]);
      const o = i * 4;
      this.paintImg.data[o] = r; this.paintImg.data[o + 1] = g; this.paintImg.data[o + 2] = b; this.paintImg.data[o + 3] = 255;
      this.correct++;
      this.rightOps++;
      this.errorSet.delete(i);
      this.hintStroke?.cells.push({ i, prev });
      const px = i % this.W, py = Math.floor(i / this.W);
      this.spawnSpark(this.view.ox + (px + 0.5) * this.view.s, this.view.oy + (py + 0.5) * this.view.s, "#ffd97a");
      if (this.remaining[c] === 0) this.colorClear(c, i);
    }
    this.paintDirty = true;
    this.saveDirty = true;
    if (!this.hintQueue.length && this.hintStroke) {
      if (this.hintStroke.cells.length) {
        this.undoStack.push(this.hintStroke);
        if (this.undoStack.length > 40) this.undoStack.shift();
      }
      this.hintStroke = null;
      if (this.correct === this.total && !this.completeFired) {
        this.completeFired = true;
        this.fwUntil = performance.now() + 2600;
        sfx.complete();
        window.setTimeout(() => this.finish(), 1000);
      }
    }
    this.syncHud();
  }

  lastSync = 0;
  lastSig = "";
  syncHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastSync < 110) return;
    this.lastSync = now;
    if (this.combo > 0 && now - this.comboT > 3500) {
      this.combo = 0;
      this.cb.setRush(false);
      force = true;
    }
    const sig = `${this.score}|${this.combo}|${this.correct}|${this.errorSet.size}|${this.hints}|${this.remaining[this.selected]}|${this.undoStack.length}`;
    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;
    this.cb.bump();
  }

  saveNow() {
    if (this.ops === 0) return;
    if (!this.saveDirty && this.elapsedBase !== 0 && this.lastSave !== 0) return;
    const cfg = { ...this.cfg, uploadDataUrl: undefined };
    saveToDisk({
      v: 1,
      cfg,
      palette: this.palette,
      targetsB64: this.targetsB64,
      paintB64: encodePaint(this.paint),
      score: this.score,
      elapsed: this.elapsed(),
      ts: Date.now(),
      gw: this.W,
      gh: this.H,
    });
    this.saveDirty = false;
    this.lastSave = performance.now();
  }

  finish() {
    this.saveNow();
    clearSave();
    const totalOps = this.rightOps + this.wrongOps;
    const acc = totalOps ? Math.round((this.rightOps / totalOps) * 100) : 100;
    const grade = acc >= 99 ? "S" : acc >= 95 ? "A" : acc >= 88 ? "B" : "C";
    this.cb.onComplete({ time: this.elapsed(), score: this.score, maxCombo: this.maxCombo, acc, grade });
  }

  exportPNG(): string {
    const ss = Math.max(1, Math.min(12, Math.floor(1600 / Math.max(this.W, this.H))));
    const c = document.createElement("canvas");
    c.width = this.W * ss;
    c.height = this.H * ss;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.baseCanvas, 0, 0, c.width, c.height);
    ctx.drawImage(this.paintCanvas, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  }

  // ---------- particles ----------
  spawnSpark(x: number, y: number, color: string) {
    if (this.particles.length > 240) return;
    const a = Math.random() * Math.PI * 2;
    const sp = 20 + Math.random() * 50;
    this.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
      life: 0, ttl: 0.4 + Math.random() * 0.25,
      size: Math.max(2, this.view.s * 0.28), color, grav: 160,
    });
  }

  burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 60 + Math.random() * 140;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, ttl: 0.6 + Math.random() * 0.5,
        size: 2.5 + Math.random() * 3.5,
        color: Math.random() < 0.3 ? "#ffd97a" : color, grav: 220,
      });
    }
  }

  // ---------- frame loop ----------
  private tick(t: number) {
    const dt = Math.min(0.05, (t - this.lastFrame) / 1000);
    this.lastFrame = t;

    this.consumeHints();
    this.syncHud();

    if (this.saveDirty && t - this.lastSave > 2500) this.saveNow();

    // combo decay
    if (this.combo > 0 && t - this.comboT > 3500) {
      this.combo = 0;
      this.cb.setRush(false);
      this.cb.bump();
    }

    // fireworks after completion
    if (this.completeFired && t < this.fwUntil && t - this.fwTimer > 380) {
      this.fwTimer = t;
      const colors = ["#ffb454", "#3fd9c4", "#ff6b5e", "#ffd97a", "#eef7ff"];
      this.burst(
        this.cw * (0.2 + Math.random() * 0.6),
        this.ch * (0.15 + Math.random() * 0.45),
        colors[Math.floor(Math.random() * colors.length)],
        22,
      );
    }

    // update particles
    if (this.particles.length) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.ttl) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    this.draw(t);
  }

  private draw(t: number) {
    const { ctx, dpr } = this;
    const needScene =
      this.viewDirty ||
      this.paintDirty ||
      this.particles.length > 0 ||
      (this.showErrors && this.errorSet.size > 0);
    if (!needScene) return;

    if (this.paintDirty) {
      this.paintCanvas.getContext("2d")!.putImageData(this.paintImg, 0, 0);
      this.paintDirty = false;
    }
    if (this.errorDirty) {
      const ectx = this.errorCanvas.getContext("2d")!;
      this.errorImg.data.fill(0);
      for (const i of this.errorSet) {
        const o = i * 4;
        this.errorImg.data[o] = 255;
        this.errorImg.data[o + 1] = 70;
        this.errorImg.data[o + 2] = 60;
        this.errorImg.data[o + 3] = 255;
      }
      ectx.putImageData(this.errorImg, 0, 0);
      this.errorDirty = false;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b1a26";
    ctx.fillRect(0, 0, this.cw, this.ch);

    // shake
    let shx = 0, shy = 0;
    const sd = t - this.shakeT;
    if (sd < 280) {
      const k = (1 - sd / 280) * 3;
      shx = Math.sin(sd * 0.09) * k;
      shy = Math.cos(sd * 0.11) * k * 0.6;
    }

    const v = this.view;
    ctx.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * (v.ox + shx), dpr * (v.oy + shy));
    ctx.imageSmoothingEnabled = false;

    // frame around the canvas
    ctx.fillStyle = "rgba(36,70,95,0.55)";
    const pad = 1.5 / v.s;
    ctx.fillRect(-pad, -pad, this.W + pad * 2, this.H + pad * 2);

    ctx.globalAlpha = this.ghost ? 0.55 : 0.24;
    ctx.drawImage(this.baseCanvas, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.paintCanvas, 0, 0);

    if (this.showErrors && this.errorSet.size > 0) {
      const pulse = 0.5 + 0.28 * Math.sin(t * 0.009);
      // red tint layer — visible even when fully zoomed out
      ctx.globalAlpha = pulse * 0.75;
      ctx.drawImage(this.errorCanvas, 0, 0);
      ctx.globalAlpha = 1;

      // crisp per-cell outline + X when cells are big enough to read
      if (v.s >= 5) {
        const gx0 = Math.max(0, Math.floor(-v.ox / v.s));
        const gy0 = Math.max(0, Math.floor(-v.oy / v.s));
        const gx1 = Math.min(this.W - 1, Math.ceil((this.cw - v.ox) / v.s));
        const gy1 = Math.min(this.H - 1, Math.ceil((this.ch - v.oy) / v.s));
        const drawPass = (style: string, lw: number) => {
          ctx.strokeStyle = style;
          ctx.lineWidth = lw / v.s;
          ctx.lineCap = "round";
          ctx.beginPath();
          for (const i of this.errorSet) {
            const x = i % this.W;
            const y = (i / this.W) | 0;
            if (x < gx0 || x > gx1 || y < gy0 || y > gy1) continue;
            ctx.rect(x + 0.07, y + 0.07, 0.86, 0.86);
            ctx.moveTo(x + 0.3, y + 0.3);
            ctx.lineTo(x + 0.7, y + 0.7);
            ctx.moveTo(x + 0.7, y + 0.3);
            ctx.lineTo(x + 0.3, y + 0.7);
          }
          ctx.stroke();
        };
        ctx.globalAlpha = Math.min(1, pulse + 0.25);
        drawPass("rgba(7,16,25,0.6)", 3.4); // dark halo for contrast on any color
        drawPass("rgba(255,92,74,1)", 1.9); // hot red mark
        ctx.globalAlpha = 1;
      }
    }

    // grid
    if (this.grid && v.s >= 4) {
      ctx.strokeStyle = "rgba(7,16,25,0.4)";
      ctx.lineWidth = 1 / v.s;
      ctx.beginPath();
      for (let i = 0; i <= this.W; i++) {
        ctx.moveTo(i, 0); ctx.lineTo(i, this.H);
      }
      for (let i = 0; i <= this.H; i++) {
        ctx.moveTo(0, i); ctx.lineTo(this.W, i);
      }
      ctx.stroke();
    }

    // guide badges: each pixel that still needs work (unpainted, or painted with
    // the WRONG color) shows the letter of the color it actually needs.
    // Fades in as you zoom; the badge vanishes the moment the pixel is correct.
    if (v.s >= 12) {
      ctx.globalAlpha = Math.min(1, (v.s - 12) / 6) * 0.92;
      const fsPx = Math.max(9, Math.round(v.s * 0.42));
      const fs = fsPx / v.s;
      ctx.font = `700 ${fs}px "Silkscreen", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const gx0 = Math.max(0, Math.floor(-v.ox / v.s));
      const gy0 = Math.max(0, Math.floor(-v.oy / v.s));
      const gx1 = Math.min(this.W - 1, Math.ceil((this.cw - v.ox) / v.s));
      const gy1 = Math.min(this.H - 1, Math.ceil((this.ch - v.oy) / v.s));
      const inks = this.ghost ? this.inkGhost : this.inkNoGhost;
      ctx.lineJoin = "round";
      for (let y = gy0; y <= gy1; y++) {
        for (let x = gx0; x <= gx1; x++) {
          const i = y * this.W + x;
          const painted = this.paint[i];
          const wrong = painted !== -1 && painted !== this.targets[i];
          if (painted !== -1 && !wrong) continue; // correctly painted → guide is done
          const c = this.targets[i];
          if (wrong) {
            // outlined number so it reads over whatever wrong color is there
            ctx.lineWidth = fs * 0.32;
            ctx.strokeStyle = "rgba(7,16,25,0.62)";
            ctx.strokeText(colorLabel(c), x + 0.5, y + 0.54);
          }
          ctx.fillStyle = inks[c];
          ctx.fillText(colorLabel(c), x + 0.5, y + 0.54);
        }
      }
      ctx.globalAlpha = 1;
    }

    // particles (screen space)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const p of this.particles) {
      const a = 1 - p.life / p.ttl;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + a * 0.5);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    this.viewDirty = false;
  }
}

/* ================= component ================= */

interface Props {
  cfg: GameConfig;
  prepared: PreparedArt | null;
  resume: ResumePayload | null;
  onExit: () => void;
}

export default function GameScreen({ cfg, prepared, resume, onExit }: Props) {
  const [phase, setPhase] = useState<"loading" | "ready" | "done">("loading");
  const [sel, setSel] = useState(0);
  const [tool, setTool] = useState<"brush" | "eraser" | "move">("brush");
  const [ghost, setGhost] = useState(false);
  const [grid, setGrid] = useState(false);
  const [errOn, setErrOn] = useState(true);
  const [muted, setMuted] = useState(sfx.muted);
  const [rush, setRush] = useState(false);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [clock, setClock] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engRef = useRef<LoomEngine | null>(null);
  const bannerId = useRef(0);
  const swatchRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const banner = useCallback((text: string, kind: Banner["kind"]) => {
    const id = ++bannerId.current;
    setBanners((b) => [...b.slice(-2), { id, text, kind }]);
    window.setTimeout(() => setBanners((b) => b.filter((x) => x.id !== id)), 1750);
  }, []);

  const selectColor = useCallback((i: number) => {
    setSel(i);
    const e = engRef.current;
    if (e) e.selected = i;
    swatchRefs.current[i]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, []);

  // init engine
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      await new Promise((r) => setTimeout(r, 60));
      if (cancelled || !canvasRef.current) return;
      let art = prepared;
      if (!art) {
        let src: HTMLCanvasElement;
        if (cfg.kind === "upload" && cfg.uploadDataUrl) {
          const img = new Image();
          await new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej(new Error("img"));
            img.src = cfg.uploadDataUrl!;
          });
          src = prepareSource({ uploadImage: img }, cfg.size, cfg.sharp);
        } else {
          src = prepareSource({ builtinId: cfg.kind }, cfg.size, cfg.sharp);
        }
        const pal = sortPaletteForDisplay(quantizePalette(src, cfg.colors));
        const targets = buildTargets(src, pal, cfg.dither);
        art = { cfg, palette: pal, targets, w: src.width, h: src.height };
      }
      if (cancelled || !art) return;
      const eng = new LoomEngine(canvasRef.current!, cfg, art, resume, {
        bump,
        setSelected: selectColor,
        banner,
        setRush,
        onComplete: (s) => {
          setStats(s);
          setPhase("done");
        },
      });
      engRef.current = eng;
      // initial selection: most remaining (or nearest cluster on resume)
      let best = 0;
      let bestRem = -1;
      for (let c = 0; c < eng.palette.length; c++) {
        if (eng.remaining[c] > bestRem) {
          bestRem = eng.remaining[c];
          best = c;
        }
      }
      eng.selected = best;
      setSel(best);
      eng.tool = "brush";
      eng.ghost = false;
      eng.grid = false;
      eng.showErrors = true;
      eng.start();
      setPhase("ready");
      bump();
    };
    init().catch(() => {
      banner("COULD NOT LOAD IMAGE", "coral");
    });
    return () => {
      cancelled = true;
      engRef.current?.destroy();
      engRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // clock
  useEffect(() => {
    if (phase !== "ready") return;
    const iv = window.setInterval(() => setClock(engRef.current?.elapsed() ?? 0), 1000);
    return () => clearInterval(iv);
  }, [phase]);

  const eng = engRef.current;
  const palette = eng?.palette ?? [];
  const pct = eng ? Math.round((eng.correct / eng.total) * 100) : 0;

  const setToolSafe = (t: typeof tool) => {
    setTool(t);
    if (engRef.current) engRef.current.tool = t;
    sfx.ui();
  };

  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    sfx.setMuted(m);
    if (!m) {
      sfx.unlock();
      sfx.ui();
    }
  };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60);
    const ss = Math.floor(s % 60);
    return `${m}:${ss.toString().padStart(2, "0")}`;
  };

  const download = () => {
    if (!eng) return;
    const a = document.createElement("a");
    a.href = eng.exportPNG();
    a.download = `pixelloom-${cfg.name.toLowerCase().replace(/\s+/g, "-")}.png`;
    a.click();
    sfx.ui();
  };

  const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${n}`);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* top HUD */}
      <div
        className="flex items-center gap-2 border-b-2 border-ink-700 bg-ink-900/95 px-2 pb-2"
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
      >
        <button onClick={onExit} className="tool-btn sz-9" aria-label="Back to gallery">
          <IconBack className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between">
            <span className="truncate font-display text-[10px] tracking-wider text-foam">{cfg.name.toUpperCase()}</span>
            <span className="font-display text-[10px] text-aqua">{pct}%</span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-sm border border-ink-600 bg-ink-950">
            <div
              className="h-full rounded-sm transition-[width] duration-300"
              style={{
                width: `${pct}%`,
                background: "linear-gradient(90deg, var(--color-aqua-deep), var(--color-aqua))",
              }}
            />
          </div>
        </div>
        <div className="text-right leading-none">
          <div className="font-display text-sm text-gold">{fmtInt(eng?.score ?? 0)}</div>
          <div className="mt-0.5 text-[9px] font-bold uppercase tracking-widest text-foam-mute">score</div>
        </div>
        <button onClick={toggleMute} className="tool-btn sz-9" aria-label="Toggle sound">
          {muted ? <IconMute className="h-5 w-5" /> : <IconSound className="h-5 w-5" />}
        </button>
      </div>

      {/* canvas area */}
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden bg-ink-900">
        <canvas ref={canvasRef} className="canvas-touch absolute inset-0" />
        {rush && <div className="rush-vignette" />}

        {/* banners */}
        <div className="pointer-events-none absolute left-1/2 top-3 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {banners.map((b) => (
            <div
              key={b.id}
              className={`anim-banner px-cut-sm px-3 py-1.5 font-display text-[11px] tracking-wider text-ink-950 ${
                b.kind === "gold" ? "bg-gold" : b.kind === "aqua" ? "bg-aqua" : "bg-coral"
              }`}
            >
              {b.text}
            </div>
          ))}
        </div>

        {/* combo chip */}
        {phase === "ready" && (eng?.combo ?? 0) >= 4 && (
          <div className="pointer-events-none absolute left-1/2 top-12 z-20 -translate-x-1/2">
            <div
              key={eng!.combo}
              className={`anim-combo px-cut-sm flex items-center gap-1 px-2.5 py-1 font-display text-xs ${
                eng!.combo >= RUSH_AT ? "bg-gold text-ink-950" : "bg-ink-800/95 text-amber"
              } border-2 border-ink-950`}
            >
              <IconSparkle className="h-3.5 w-3.5" />×{eng!.combo}
            </div>
          </div>
        )}

        {/* error chip */}
        {phase === "ready" && (eng?.errorSet.size ?? 0) > 0 && (
          <button
            onClick={() => setToolSafe("eraser")}
            className="anim-alert-ring absolute left-2 top-2 z-20 flex items-center gap-1.5 rounded-md border-2 border-ink-950 bg-coral px-2 py-1 font-display text-[10px] text-ink-950"
          >
            <IconEraser className="h-3.5 w-3.5" /> {eng!.errorSet.size} OFF
          </button>
        )}

        {/* view toggles */}
        {phase === "ready" && (
          <div className="absolute right-2 top-2 z-20 flex flex-col gap-1.5">
            <button
              onClick={() => { setGhost(!ghost); if (eng) { eng.ghost = !ghost; eng.viewDirty = true; } sfx.ui(); }}
              className={`tool-btn sz-8 ${ghost ? "on-aqua" : ""}`}
              aria-label="Toggle reference overlay"
            >
              <IconEye className="h-4 w-4" />
            </button>
            <button
              onClick={() => { setGrid(!grid); if (eng) { eng.grid = !grid; eng.viewDirty = true; } sfx.ui(); }}
              className={`tool-btn sz-8 ${grid ? "on-aqua" : ""}`}
              aria-label="Toggle grid"
            >
              <IconGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => { setErrOn(!errOn); if (eng) { eng.showErrors = !errOn; eng.viewDirty = true; } sfx.ui(); }}
              className={`tool-btn sz-8 ${errOn ? "on" : ""}`}
              aria-label="Toggle mismatch markers"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* zoom cluster */}
        {phase === "ready" && (
          <div className="absolute bottom-3 right-2 z-20 flex flex-col gap-1.5">
            <button onClick={() => { eng?.zoomBy(1.45); sfx.ui(); }} className="tool-btn sz-9" aria-label="Zoom in">
              <IconPlus className="h-4.5 w-4.5" />
            </button>
            <button onClick={() => { eng?.zoomBy(1 / 1.45); sfx.ui(); }} className="tool-btn sz-9" aria-label="Zoom out">
              <IconMinus className="h-4.5 w-4.5" />
            </button>
            <button onClick={() => { eng?.fit(); if (eng) eng.viewTouched = false; sfx.ui(); }} className="tool-btn sz-9" aria-label="Fit to screen">
              <IconFit className="h-4.5 w-4.5" />
            </button>
          </div>
        )}

        {/* timer chip */}
        {phase === "ready" && (
          <div className="pointer-events-none absolute bottom-3 left-2 z-20 rounded-md border border-ink-600 bg-ink-900/85 px-2 py-1 font-display text-[10px] text-foam-dim">
            {fmtTime(clock)}
          </div>
        )}

        {/* loading overlay */}
        {phase === "loading" && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-ink-900">
            <div className="flex gap-2">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className="ldot h-3.5 w-3.5 rounded-sm"
                  style={{ background: ["#ffb454", "#3fd9c4", "#ff6b5e", "#ffd97a"][i], animationDelay: `${i * 0.13}s` }}
                />
              ))}
            </div>
            <p className="font-display text-[11px] tracking-widest text-foam-dim">WEAVING PALETTE…</p>
          </div>
        )}

        {/* completion overlay */}
        {phase === "done" && stats && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-6">
            <div className="anim-pop w-full max-w-xs rounded-lg border-2 border-gold bg-ink-850 p-5 text-center shadow-[0_6px_0_rgba(7,16,25,0.9)]">
              <div className="mx-auto mb-2 grid h-14 w-14 grid-cols-2 grid-rows-2 overflow-hidden rounded-md border-2 border-ink-950">
                <span className="bg-amber" /><span className="bg-aqua" />
                <span className="bg-coral" /><span className="bg-gold" />
              </div>
              <h2 className="font-display text-lg text-gold">MASTERPIECE!</h2>
              <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.2em] text-foam-mute">{cfg.name} fully woven</p>
              <div className="my-4 grid grid-cols-2 gap-2 text-left">
                <StatBox k="TIME" v={fmtTime(stats.time)} />
                <StatBox k="SCORE" v={fmtInt(stats.score)} />
                <StatBox k="BEST COMBO" v={`×${stats.maxCombo}`} />
                <StatBox k="ACCURACY" v={`${stats.acc}%`} />
              </div>
              <div className="mb-4 flex items-center justify-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-foam-mute">grade</span>
                <span className={`px-cut-sm flex h-10 w-10 items-center justify-center border-2 border-ink-950 font-display text-xl ${stats.grade === "S" ? "bg-gold text-ink-950" : "bg-ink-700 text-foam"}`}>
                  {stats.grade}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <button onClick={download} className="pix-btn bg-aqua py-3 text-xs text-ink-950">
                  <IconDownload className="h-4 w-4" /> SAVE ARTWORK
                </button>
                <button onClick={onExit} className="pix-btn bg-amber py-3 text-xs text-ink-950">
                  <IconReplay className="h-4 w-4" /> WEAVE ANOTHER
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* palette dock */}
      <div className="border-t-2 border-ink-700 bg-ink-900/95" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex gap-1.5 overflow-x-auto px-2 py-2 no-scrollbar">
          {palette.map((p, i) => {
            const rem = eng ? eng.remaining[i] : 0;
            const done = rem <= 0 && phase !== "loading";
            const isSel = i === sel;
            return (
              <button
                key={i}
                ref={(el) => { swatchRefs.current[i] = el; }}
                onClick={() => { selectColor(i); sfx.pick(); if (tool === "move") setToolSafe("brush"); }}
                className={`relative flex h-[52px] w-[46px] shrink-0 flex-col items-center justify-end rounded-md border-2 pb-0.5 transition-all duration-100 ${
                  isSel
                    ? "-translate-y-1 border-foam shadow-[0_0_0_2px_rgba(238,247,255,0.35),0_4px_0_rgba(7,16,25,0.9)]"
                    : "border-ink-950 shadow-[0_3px_0_rgba(7,16,25,0.9)]"
                }`}
                style={{ background: cssColor(p), opacity: done && !isSel ? 0.45 : 1 }}
                aria-label={`Color ${colorLabel(i)}`}
              >
                {isSel && (
                  <span className="absolute -top-2 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-l-2 border-t-2 border-foam bg-ink-900" />
                )}
                {/* letter/number badge, matching the on-canvas labels */}
                <span
                  className="absolute left-0.5 top-0.5 font-display text-[9px] leading-none"
                  style={{
                    color: swatchInk(p),
                    textShadow: `0 1px 0 ${swatchInk(p) === "rgba(9,16,25,0.66)" ? "rgba(244,251,253,0.5)" : "rgba(9,16,25,0.45)"}`,
                  }}
                >
                  {colorLabel(i)}
                </span>
                {done ? (
                  <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-ink-950/80 text-aqua">
                    <IconCheck className="h-3 w-3" />
                  </span>
                ) : (
                  <span className="rounded-sm bg-ink-950/75 px-1 font-display text-[8px] leading-3 text-foam">
                    {compact(rem)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* tools row */}
        <div className="flex items-center justify-center gap-2 px-3 pb-2">
          <button onClick={() => setToolSafe("brush")} className={`tool-btn ${tool === "brush" ? "on" : ""}`} aria-label="Brush">
            <IconBrush className="h-5 w-5" />
          </button>
          <button onClick={() => setToolSafe("eraser")} className={`tool-btn ${tool === "eraser" ? "on" : ""}`} aria-label="Eraser">
            <IconEraser className="h-5 w-5" />
          </button>
          <button onClick={() => setToolSafe("move")} className={`tool-btn ${tool === "move" ? "on-aqua" : ""}`} aria-label="Pan">
            <IconMove className="h-5 w-5" />
          </button>
          <div className="mx-1 h-8 w-0.5 rounded bg-ink-700" />
          <button
            onClick={() => { eng?.undo(); }}
            className="tool-btn"
            aria-label="Undo"
            style={{ opacity: (eng?.undoStack.length ?? 0) > 0 ? 1 : 0.4 }}
          >
            <IconUndo className="h-5 w-5" />
          </button>
          <button
            onClick={() => { eng?.hint(); }}
            className="tool-btn relative"
            style={{ borderColor: "rgba(255,217,122,0.55)" }}
            aria-label="Hint"
          >
            <IconSparkle className="h-5 w-5 text-gold" />
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-sm bg-gold px-0.5 font-display text-[9px] text-ink-950">
              {eng?.hints ?? 3}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBox({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md border-2 border-ink-600 bg-ink-900 px-2.5 py-1.5">
      <div className="text-[8px] font-black uppercase tracking-widest text-foam-mute">{k}</div>
      <div className="font-display text-[13px] text-foam">{v}</div>
    </div>
  );
}

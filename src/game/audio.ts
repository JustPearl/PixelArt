/** Tiny WebAudio synth for tactile game feedback. Lazily unlocked on first gesture. */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem("pl.muted") === "1";
    } catch {
      this.muted = false;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem("pl.muted", m ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = "square",
    vol = 1,
    delay = 0,
    slideTo?: number,
  ) {
    if (this.muted || !this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** paint blip — pitch climbs with combo for that "rising ladder" feel */
  paint(combo: number) {
    const f = 430 + Math.min(combo, 48) * 14;
    this.tone(f, 0.07, "square", 0.7);
    this.tone(f * 2, 0.05, "sine", 0.25);
  }
  erase() {
    this.tone(220, 0.08, "triangle", 0.6, 0, 140);
  }
  wrong() {
    this.tone(150, 0.16, "sawtooth", 0.5, 0, 90);
    this.tone(110, 0.2, "square", 0.35, 0.02, 70);
  }
  colorClear() {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => this.tone(f, 0.14, "square", 0.55, i * 0.07));
  }
  milestone() {
    [392, 523, 659].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.6, i * 0.09));
  }
  hint() {
    [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.09, "sine", 0.4, i * 0.05));
  }
  complete() {
    const mel = [523, 659, 784, 1047, 784, 1047, 1319];
    mel.forEach((f, i) => this.tone(f, 0.22, "square", 0.5, i * 0.13));
    mel.forEach((f, i) => this.tone(f / 2, 0.26, "triangle", 0.3, i * 0.13));
  }
  ui() {
    this.tone(660, 0.05, "square", 0.3);
  }
  pick() {
    this.tone(520, 0.045, "square", 0.28);
  }
}

export const sfx = new Sfx();

export function buzz(ms: number | number[]) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    /* ignore */
  }
}

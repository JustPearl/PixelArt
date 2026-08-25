import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUILTIN_ARTS, prepareSource, sourceDims } from "../game/art";
import { buildTargets, quantizePalette, sortPaletteForDisplay } from "../game/quantize";
import { decodeBytes, decodePaint, loadSettings, saveSettings } from "../game/save";
import { sfx } from "../game/audio";
import type { DitherMode, GameConfig, SaveData } from "../game/types";
import { cssColor, fmtInt } from "../game/types";
import {
  IconCheck, IconPlay, IconTrash, IconUpload, IconWand,
} from "./icons";

const PREVIEW_RES = 160;

function ArtThumb({ id, size = 84 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const art = prepareSource({ builtinId: id }, size, 1);
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(art, 0, 0);
  }, [id, size]);
  return <canvas ref={ref} width={size} height={size} className="h-full w-full" />;
}

interface Props {
  resume: SaveData | null;
  onStart: (cfg: GameConfig) => void;
  onResume: () => void;
  onDiscardResume: () => void;
}

export default function SetupScreen({ resume, onStart, onResume, onDiscardResume }: Props) {
  const saved = useMemo(loadSettings, []);
  const [kind, setKind] = useState("dusk-fox");
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  const [uploadName, setUploadName] = useState("My photo");
  const uploadImgRef = useRef<HTMLImageElement | null>(null);
  const [size, setSize] = useState(saved?.size ?? 224);
  const [colors, setColors] = useState(saved?.colors ?? 24);
  const [dither, setDither] = useState<DitherMode>((saved?.dither as DitherMode) ?? "off");
  const [sharp, setSharp] = useState(saved?.sharp ?? 85);

  const previewRef = useRef<HTMLCanvasElement>(null);
  const [swatches, setSwatches] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // actual grid dimensions at the chosen size — uploads keep their aspect ratio
  const gridDims = useMemo(() => {
    const img = kind === "upload" ? uploadImgRef.current : null;
    const d = sourceDims(img ? { uploadImage: img } : { builtinId: kind }, size);
    return d;
  }, [kind, uploadUrl, size]);

  const resumePct = useMemo(() => {
    if (!resume) return 0;
    try {
      const w = resume.gw ?? resume.cfg.size;
      const h = resume.gh ?? resume.cfg.size;
      const len = w * h;
      const paint = decodePaint(resume.paintB64, len);
      const targets = decodeBytes(resume.targetsB64);
      let ok = 0;
      for (let i = 0; i < len; i++) if (paint[i] !== -1 && paint[i] === targets[i]) ok++;
      return Math.round((ok / len) * 100);
    } catch {
      return 0;
    }
  }, [resume]);

  // live preview of palette + dither + sharpness
  useEffect(() => {
    let alive = true;
    setGenerating(true);
    const t = setTimeout(() => {
      try {
        const src = prepareSource(
          kind === "upload" && uploadImgRef.current
            ? { uploadImage: uploadImgRef.current }
            : { builtinId: kind },
          PREVIEW_RES,
          sharp / 100,
        );
        const pal = sortPaletteForDisplay(quantizePalette(src, colors));
        const targets = buildTargets(src, pal, dither);
        const pw = src.width;
        const ph = src.height;
        const img = new ImageData(pw, ph);
        for (let i = 0; i < targets.length; i++) {
          const p = pal[targets[i]];
          const o = i * 4;
          img.data[o] = (p >> 16) & 255;
          img.data[o + 1] = (p >> 8) & 255;
          img.data[o + 2] = p & 255;
          img.data[o + 3] = 255;
        }
        if (!alive) return;
        const pc = document.createElement("canvas");
        pc.width = pw;
        pc.height = ph;
        pc.getContext("2d")!.putImageData(img, 0, 0);
        const c = previewRef.current;
        if (c) {
          const ctx = c.getContext("2d")!;
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, c.width, c.height);
          // contain-fit at true aspect ratio with a little padding
          const pad = 10;
          const sc = Math.min((c.width - pad * 2) / pw, (c.height - pad * 2) / ph);
          const dw = pw * sc;
          const dh = ph * sc;
          ctx.drawImage(pc, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
        }
        setSwatches(pal.map(cssColor));
      } finally {
        if (alive) setGenerating(false);
      }
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [kind, uploadUrl, colors, dither, sharp]);

  const onFile = useCallback((f: File | null) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // keep memory sane: cap at 1400px side
        const cap = 1400;
        let url = reader.result as string;
        if (Math.max(img.naturalWidth, img.naturalHeight) > cap) {
          const sc = cap / Math.max(img.naturalWidth, img.naturalHeight);
          const c = document.createElement("canvas");
          c.width = Math.round(img.naturalWidth * sc);
          c.height = Math.round(img.naturalHeight * sc);
          c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          url = c.toDataURL("image/png");
        }
        uploadImgRef.current = img;
        setUploadUrl(url);
        setUploadName(f.name.replace(/\.[^.]+$/, "").slice(0, 18) || "My photo");
        setKind("upload");
        sfx.unlock();
        sfx.ui();
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(f);
  }, []);

  const start = () => {
    sfx.unlock();
    sfx.ui();
    saveSettings({ size, colors, dither, sharp });
    onStart({
      kind,
      name: kind === "upload" ? uploadName : BUILTIN_ARTS.find((a) => a.id === kind)?.name ?? "Art",
      size,
      colors,
      dither,
      sharp: sharp / 100,
      uploadDataUrl: kind === "upload" ? (uploadUrl ?? undefined) : undefined,
    });
  };

  const dithOpts: { v: DitherMode; label: string }[] = [
    { v: "off", label: "FLAT" },
    { v: "ordered", label: "DOTS" },
    { v: "classic", label: "BLEND" },
  ];

  return (
    <div className="h-full overflow-y-auto no-scrollbar">
      <div className="mx-auto max-w-md px-4 pb-28 pt-6" style={{ paddingTop: "max(1.5rem, env(safe-area-inset-top))" }}>
        {/* header */}
        <header className="anim-fade-up mb-5 flex items-center gap-3">
          <div className="px-cut-sm grid h-12 w-12 grid-cols-2 grid-rows-2 overflow-hidden border-2 border-ink-950 shadow-[0_3px_0_rgba(7,16,25,0.9)]">
            <span className="bg-amber" style={{ animation: "logoBounce 2.2s ease-in-out infinite" }} />
            <span className="bg-aqua" style={{ animation: "logoBounce 2.2s ease-in-out 0.3s infinite" }} />
            <span className="bg-coral" style={{ animation: "logoBounce 2.2s ease-in-out 0.6s infinite" }} />
            <span className="bg-foam" style={{ animation: "logoBounce 2.2s ease-in-out 0.9s infinite" }} />
          </div>
          <div>
            <h1 className="font-display text-[1.45rem] leading-none tracking-wide text-foam">
              PIXEL<span className="text-amber">LOOM</span>
            </h1>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.22em] text-foam-mute">
              weave dots · unwind
            </p>
          </div>
        </header>

        {/* resume card */}
        {resume && (
          <div className="anim-fade-up mb-5 overflow-hidden rounded-lg border-2 border-aqua-deep bg-ink-800 shadow-[0_4px_0_rgba(7,16,25,0.9)]">
            <div className="flex items-center gap-3 p-3">
              <div className="px-cut-sm h-14 w-14 shrink-0 overflow-hidden bg-ink-900">
                <ResumeThumb save={resume} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[11px] text-aqua">CONTINUE WEAVING</p>
                <p className="truncate text-sm font-extrabold text-foam">{resume.cfg.name}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-sm border border-ink-600 bg-ink-950">
                  <div className="h-full bg-aqua" style={{ width: `${resumePct}%` }} />
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <button onClick={onResume} className="pix-btn bg-aqua px-3 py-2 text-[11px] text-ink-950">
                  <IconPlay className="h-3.5 w-3.5" /> {resumePct}%
                </button>
                <button
                  onClick={onDiscardResume}
                  aria-label="Discard saved progress"
                  className="flex items-center gap-1 text-[10px] font-bold text-foam-mute active:text-coral"
                >
                  <IconTrash className="h-3 w-3" /> discard
                </button>
              </div>
            </div>
          </div>
        )}

        {/* gallery */}
        <section className="anim-fade-up mb-5" style={{ animationDelay: "0.06s" }}>
          <h2 className="font-display mb-2 text-[11px] tracking-wider text-foam-dim">
            <span className="text-coral">01</span> PICK A PICTURE
          </h2>
          <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 no-scrollbar">
            {BUILTIN_ARTS.map((a) => {
              const sel = kind === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => { setKind(a.id); sfx.unlock(); sfx.pick(); }}
                  className={`relative shrink-0 snap-start overflow-hidden rounded-md border-2 transition-all duration-150 ${
                    sel
                      ? "-translate-y-0.5 border-amber shadow-[0_0_0_3px_rgba(255,180,84,0.25),0_5px_0_rgba(7,16,25,0.9)]"
                      : "border-ink-600 shadow-[0_3px_0_rgba(7,16,25,0.85)] active:translate-y-0.5"
                  }`}
                >
                  <div className="h-[84px] w-[84px] bg-ink-900">
                    <ArtThumb id={a.id} />
                  </div>
                  <div className={`px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-wider ${sel ? "bg-amber text-ink-950" : "bg-ink-800 text-foam-dim"}`}>
                    {a.name}
                  </div>
                  {sel && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-sm bg-amber text-ink-950 anim-pop">
                      <IconCheck className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
            {/* upload tile */}
            <button
              onClick={() => fileRef.current?.click()}
              className={`relative flex w-[84px] shrink-0 snap-start flex-col items-center justify-center gap-1.5 overflow-hidden rounded-md border-2 border-dashed transition-all duration-150 ${
                kind === "upload"
                  ? "-translate-y-0.5 border-amber shadow-[0_0_0_3px_rgba(255,180,84,0.25),0_5px_0_rgba(7,16,25,0.9)]"
                  : "border-ink-500 shadow-[0_3px_0_rgba(7,16,25,0.85)] active:translate-y-0.5"
              }`}
            >
              {uploadUrl ? (
                <>
                  <img src={uploadUrl} alt="upload" className="h-[62px] w-full object-cover" />
                  <div className={`w-full px-1 py-1 text-[9px] font-extrabold uppercase tracking-wider ${kind === "upload" ? "bg-amber text-ink-950" : "bg-ink-800 text-foam-dim"}`}>
                    {uploadName.slice(0, 10)}
                  </div>
                </>
              ) : (
                <>
                  <IconUpload className="h-6 w-6 text-aqua" />
                  <span className="px-1 text-center text-[9px] font-extrabold uppercase tracking-wider text-foam-dim">
                    your photo
                  </span>
                </>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </section>

        {/* settings */}
        <section className="anim-fade-up mb-5 rounded-lg border-2 border-ink-600 bg-ink-850 p-4 shadow-[0_4px_0_rgba(7,16,25,0.9)]" style={{ animationDelay: "0.12s" }}>
          <h2 className="font-display mb-3 text-[11px] tracking-wider text-foam-dim">
            <span className="text-coral">02</span> TUNE THE WEAVE
          </h2>

          <div className="relative mb-3 flex justify-center">
            <canvas ref={previewRef} width={264} height={264} className="aspect-square w-[264px] max-w-full rounded-md border-2 border-ink-600 bg-ink-950 shadow-[inset_0_0_24px_rgba(7,16,25,0.8)]" />
            {generating && (
              <div className="absolute inset-0 flex items-center justify-center rounded-md bg-ink-950/60">
                <div className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="ldot h-2.5 w-2.5 rounded-sm bg-amber" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="mb-4 flex flex-wrap justify-center gap-1">
            {swatches.map((c, i) => (
              <span key={i} className="h-3 w-3 rounded-[2px] border border-ink-950/60" style={{ background: c }} />
            ))}
          </div>

          {/* resolution */}
          <SettingRow
            label="GRID SIZE"
            value={`${gridDims.w} × ${gridDims.h}`}
            hint={`${fmtInt(gridDims.w * gridDims.h)} dots${gridDims.w !== gridDims.h ? " · keeps photo ratio" : ""}`}
          >
            <input
              type="range" min={96} max={480} step={16} value={size}
              onChange={(e) => setSize(+e.target.value)}
              className="slider" style={{ "--thumb": "var(--color-aqua)" } as React.CSSProperties}
            />
            <div className="-mt-1 flex justify-between text-[9px] font-bold text-foam-mute">
              <span>96 · chill</span><span>480 · epic</span>
            </div>
          </SettingRow>

          {/* colors */}
          <SettingRow label="PALETTE" value={`${colors} colors`} hint={colors <= 8 ? "bold & easy" : colors <= 32 ? "balanced" : "rich detail"}>
            <input
              type="range" min={4} max={64} step={1} value={colors}
              onChange={(e) => setColors(+e.target.value)}
              className="slider"
            />
            <div className="-mt-1 flex justify-between text-[9px] font-bold text-foam-mute">
              <span>4</span><span>64</span>
            </div>
          </SettingRow>

          {/* dither */}
          <div className="mb-4">
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-foam-dim">DITHERING</span>
              <span className="text-[10px] font-bold text-foam-mute">
                {dither === "off" ? "solid regions" : dither === "ordered" ? "speckled texture" : "soft gradients"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {dithOpts.map((o) => (
                <button
                  key={o.v}
                  onClick={() => { setDither(o.v); sfx.unlock(); sfx.pick(); }}
                  className={`rounded-md border-2 px-2 py-2 font-display text-[10px] transition-all ${
                    dither === o.v
                      ? "border-ink-950 bg-coral text-ink-950 shadow-[0_3px_0_rgba(7,16,25,0.9)]"
                      : "border-ink-600 bg-ink-800 text-foam-dim shadow-[0_3px_0_rgba(7,16,25,0.6)] active:translate-y-0.5"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* sharpness */}
          <SettingRow label="SHARPNESS" value={`${sharp}%`} hint={sharp < 35 ? "dreamy & soft" : sharp < 70 ? "gently crisp" : "pure pixel blocks"}>
            <input
              type="range" min={0} max={100} step={5} value={sharp}
              onChange={(e) => setSharp(+e.target.value)}
              className="slider" style={{ "--thumb": "var(--color-coral)" } as React.CSSProperties}
            />
            <div className="-mt-1 flex justify-between text-[9px] font-bold text-foam-mute">
              <span>soft</span><span>crisp</span>
            </div>
          </SettingRow>
        </section>

        <button
          onClick={start}
          className="pix-btn anim-fade-up w-full bg-amber py-4 text-sm text-ink-950"
          style={{ animationDelay: "0.18s" }}
        >
          <IconWand className="h-5 w-5" /> START WEAVING
        </button>
        <p className="anim-fade-up mt-3 text-center text-[10px] font-bold text-foam-mute" style={{ animationDelay: "0.22s" }}>
          paint every dot with its true color · progress auto-saves
        </p>
      </div>
    </div>
  );
}

function SettingRow({ label, value, hint, children }: { label: string; value: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-foam-dim">{label}</span>
        <span className="font-display text-[11px] text-foam">{value}</span>
      </div>
      {children}
      <div className="mt-0.5 text-right text-[9px] font-bold text-aqua/80">{hint}</div>
    </div>
  );
}

function ResumeThumb({ save }: { save: SaveData }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    try {
      const w = save.gw ?? save.cfg.size;
      const h = save.gh ?? save.cfg.size;
      const paint = decodePaint(save.paintB64, w * h);
      const targets = decodeBytes(save.targetsB64);
      const img = new ImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const p = save.palette[paint[i] !== -1 ? paint[i] : targets[i]];
        const o = i * 4;
        img.data[o] = (p >> 16) & 255;
        img.data[o + 1] = (p >> 8) & 255;
        img.data[o + 2] = p & 255;
        img.data[o + 3] = 255;
      }
      const tmp = document.createElement("canvas");
      tmp.width = w;
      tmp.height = h;
      tmp.getContext("2d")!.putImageData(img, 0, 0);
      const ctx = c.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      const sc = Math.min(c.width / w, c.height / h);
      const dw = w * sc;
      const dh = h * sc;
      ctx.drawImage(tmp, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    } catch {
      /* ignore */
    }
  }, [save]);
  return <canvas ref={ref} width={112} height={112} className="h-full w-full" />;
}

import { useMemo, useState } from "react";
import SetupScreen from "./components/SetupScreen";
import GameScreen, { type ResumePayload } from "./components/GameScreen";
import { clearSave, decodeBytes, decodePaint, loadSave } from "./game/save";
import type { GameConfig, PreparedArt, SaveData } from "./game/types";

type Screen =
  | { mode: "setup" }
  | { mode: "game"; cfg: GameConfig; prepared: PreparedArt | null; resume: ResumePayload | null };

interface Mote {
  left: string;
  size: number;
  color: string;
  dur: string;
  delay: string;
}

const MOTE_COLORS = ["#ffb454", "#3fd9c4", "#ff6b5e", "#ffd97a", "#eef7ff"];

export default function App() {
  const [screen, setScreen] = useState<Screen>({ mode: "setup" });
  const [resume, setResume] = useState<SaveData | null>(() => loadSave());
  const [gameKey, setGameKey] = useState(0);

  const motes = useMemo<Mote[]>(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${(i * 7.3 + 4) % 100}%`,
        size: 3 + ((i * 5) % 7),
        color: MOTE_COLORS[i % MOTE_COLORS.length],
        dur: `${16 + ((i * 3.7) % 18)}s`,
        delay: `${-((i * 2.9) % 20)}s`,
      })),
    [],
  );

  const startNew = (cfg: GameConfig) => {
    setGameKey((k) => k + 1);
    setScreen({ mode: "game", cfg, prepared: null, resume: null });
  };

  const startResume = () => {
    if (!resume) return;
    try {
      const w = resume.cfg.w ?? resume.cfg.size;
      const h = resume.cfg.h ?? resume.cfg.size;
      const prepared: PreparedArt = {
        cfg: resume.cfg,
        palette: resume.palette,
        targets: decodeBytes(resume.targetsB64),
        w,
        h,
      };
      const payload: ResumePayload = {
        paint: decodePaint(resume.paintB64, w * h),
        score: resume.score,
        elapsed: resume.elapsed,
      };
      setGameKey((k) => k + 1);
      setScreen({ mode: "game", cfg: resume.cfg, prepared, resume: payload });
    } catch {
      clearSave();
      setResume(null);
    }
  };

  const exitToSetup = () => {
    setResume(loadSave());
    setScreen({ mode: "setup" });
  };

  return (
    <div className="ambient scanlines relative h-full overflow-hidden font-body text-foam">
      {/* layered ambient background */}
      <div className="pixel-grid-bg pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {motes.map((m, i) => (
          <span
            key={i}
            className="drift-px"
            style={{
              left: m.left,
              top: "100%",
              width: m.size,
              height: m.size,
              background: m.color,
              animationDuration: m.dur,
              animationDelay: m.delay,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 h-full">
        {screen.mode === "setup" ? (
          <SetupScreen
            resume={resume}
            onStart={startNew}
            onResume={startResume}
            onDiscardResume={() => {
              clearSave();
              setResume(null);
            }}
          />
        ) : (
          <GameScreen
            key={gameKey}
            cfg={screen.cfg}
            prepared={screen.prepared}
            resume={screen.resume}
            onExit={exitToSetup}
          />
        )}
      </div>
    </div>
  );
}

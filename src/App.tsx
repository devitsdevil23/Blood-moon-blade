import { useEffect, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { TitleEmblem } from './components/PixelIcons';
import { TouchHud } from './components/TouchHud';
import { GameEngine, type HudSnapshot } from './game/engine';
import { createDefaultSave, deserializeSave, SAVE_KEY, type SaveData } from './game/rules';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  hp: 120,
  maxHp: 120,
  ghostHp: 120,
  chakra: 100,
  maxChakra: 100,
  wave: 1,
  arena: 'torii',
  enemiesRemaining: 0,
  score: 0,
  bestScore: 0,
  bestWave: 1,
  souls: 0,
  comboCount: 0,
  comboTimer: 0,
  styleRank: 'D',
  stylePoints: 0,
  targetLocked: false,
  muted: false,
  introProgress: 0,
  bannerText: null,
  bannerId: 0,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 0,
  bossPhase: 1,
  chargeRatio: 0,
  parryReady: true,
  counterWindow: false,
  clonesActive: 0,
  cooldowns: { fire: 0, lightning: 0, wind: 0, clone: 0 },
  dashCooldown: 0,
  parryCooldown: 0,
  lockScreen: { x: -999, y: -999, visible: false, isBoss: false },
  popups: [],
  waveClearReward: null,
  runStats: { wave: 1, score: 0, kills: 0, maxCombo: 0, parries: 0, soulsEarned: 0 },
  isSoftwareGl: false,
};

export default function App() {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [save, setSave] = useState<SaveData>(() => {
    try {
      return deserializeSave(localStorage.getItem(SAVE_KEY));
    } catch {
      return createDefaultSave();
    }
  });
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [glError, setGlError] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState(false);
  const [ignorePortrait, setIgnorePortrait] = useState(false);

  useEffect(() => {
    const checkOrient = () => {
      setIsPortrait(window.innerHeight > window.innerWidth * 1.08);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    return () => window.removeEventListener('resize', checkOrient);
  }, []);

  useEffect(() => {
    const canvas = glCanvasRef.current;
    const fx = fxCanvasRef.current;
    if (!canvas || !fx) return;

    const autoStart = new URLSearchParams(window.location.search).get('autostart') === '1';
    try {
      const engine = new GameEngine(canvas, fx, (snap) => {
        setHud(snap);
        setSave((prev) => (prev.souls !== engine.save.souls || prev.bestWave !== engine.save.bestWave || prev.bestScore !== engine.save.bestScore ? engine.save : prev));
      }, autoStart);
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setGlError(err instanceof Error ? err.message : 'WebGL2 initialization failed.');
    }
  }, []);

  const handleSaveChange = (next: SaveData) => {
    setSave(next);
    engineRef.current?.applySave(next);
  };

  const handleStart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setArmoryOpen(false);
    engineRef.current?.startRun(false);
  };

  const handleDownloadOffline = () => {
    const a = document.createElement('a');
    a.href = '/blood-moon-blade.html';
    a.download = 'blood-moon-blade.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0d0814]">
      {/* Isolated full-bleed raw WebGL2 3D viewport */}
      <canvas
        ref={glCanvasRef}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full block"
      />

      {/* Lightweight anime speed-lines & impact-flash overlay canvas */}
      <canvas
        ref={fxCanvasRef}
        className="fixed inset-0 w-full h-full block pointer-events-none z-10"
      />

      {/* WebGL2 error fallback */}
      {glError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#0d0814] text-center">
          <div className="px-panel max-w-md p-6">
            <h1 className="text-xl font-black text-[#e62e49] mb-2">WebGL2 Unavailable</h1>
            <p className="text-xs text-[#d6c3d2]">{glError}</p>
          </div>
        </div>
      )}

      {/* TITLE SCREEN: Stylish pixel-art emblem + drifting ember accents over live 3D Blood Moon arena */}
      {hud.mode === 'title' && !armoryOpen && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-between pt-5 pb-4 px-4 pointer-events-none">
          <div className="w-full flex items-center justify-between max-w-5xl pointer-events-none">
            <div className="text-[11px] font-bold text-[#f7c948] px-text-stroke tabular">
              BEST W{save.bestWave} · {save.bestScore}
            </div>
            <div className="text-[11px] font-bold text-[#ff8f6b] px-text-stroke tabular">
              {save.souls} SOULS
            </div>
          </div>

          <div className="flex flex-col items-center gap-3 mb-auto mt-2 sm:mt-4">
            <TitleEmblem />

            <div className="flex flex-wrap items-center justify-center gap-3 pointer-events-auto">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="px-btn bg-[#e62e49] text-white text-sm sm:text-base px-8 py-2"
              >
                PLAY
              </button>
              <button
                type="button"
                onClick={() => setArmoryOpen(true)}
                className="px-btn bg-[#241430] text-[#f7c948] text-sm px-5 py-2"
              >
                ARMORY
              </button>
              <button
                type="button"
                onClick={handleDownloadOffline}
                className="px-btn bg-[#191024] text-[#d6c3d2] text-xs px-4 py-2"
              >
                OFFLINE HTML
              </button>
            </div>
          </div>

          <div className="text-[10px] sm:text-[11px] text-[#f0dfd8]/85 px-text-stroke whitespace-nowrap">
            Dual-Thumb Touch · WASD Move · J Slash · K Parry · L Dash · 1–4 Jutsu
          </div>
        </div>
      )}

      {/* 3-SECOND SKIPPABLE COLD-OPEN */}
      {hud.mode === 'intro' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-end pb-10 px-6 pointer-events-none">
          <div className="px-panel max-w-xl w-full p-4 text-center pointer-events-auto">
            <p className="text-sm sm:text-base font-black tracking-wide text-[#ffe169]">
              The Blood Moon rises. Wipe out the Demon Clan.
            </p>
            <div className="w-full h-1.5 bg-[#291731] mt-3 mb-2">
              <div
                className="h-full bg-[#e62e49]"
                style={{ width: `${Math.round(hud.introProgress * 100)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.skipIntro()}
              className="px-btn bg-[#2c1936] text-[#f6efe9] text-xs px-4 py-1"
            >
              SKIP
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE COMBAT HUD */}
      {hud.mode === 'playing' && (
        <>
          <TouchHud hud={hud} engine={engineRef.current} />
          {hud.waveClearReward && (
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setPaused(true);
                setArmoryOpen(true);
              }}
              className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 px-btn bg-[#f7c948] text-[#180a1d] text-xs px-4 py-2"
            >
              UPGRADE ({save.souls} SOULS)
            </button>
          )}
        </>
      )}

      {/* PAUSE MODAL */}
      {hud.mode === 'paused' && !armoryOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-label="Game Paused"
        >
          <div className="px-panel pixel-grid-bg w-full max-w-sm p-5 text-center">
            <h2 className="text-xl font-black text-[#f7c948] tracking-widest mb-1">PAUSED</h2>
            <p className="text-xs text-[#b69eb2] tabular mb-4">
              Wave {hud.wave} · Score {hud.score} · {save.souls} Souls
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="px-btn bg-[#e62e49] text-white py-2 text-sm"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => setArmoryOpen(true)}
                className="px-btn bg-[#301b3d] text-[#f7c948] py-2 text-sm"
              >
                Armory
              </button>
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="px-btn bg-[#24162f] text-[#f6efe9] py-2 text-sm"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="px-btn bg-[#191024] text-[#b69eb2] py-2 text-xs"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.mode === 'gameover' && !armoryOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-label="Defeated"
        >
          <div className="px-panel pixel-grid-bg w-full max-w-md p-5 text-center">
            <h2 className="text-2xl font-black text-[#e62e49] tracking-widest px-text-stroke mb-1">
              FALLEN
            </h2>
            <p className="text-xs text-[#b69eb2] mb-4">
              The Demon Clan endured — spend your Demon Souls and strike again.
            </p>

            <div className="grid grid-cols-3 gap-2 mb-4 tabular">
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">WAVE</div>
                <div className="text-lg font-black text-[#f7c948]">{hud.runStats.wave}</div>
              </div>
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">SCORE</div>
                <div className="text-lg font-black text-[#f6efe9]">{hud.runStats.score}</div>
              </div>
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">SOULS</div>
                <div className="text-lg font-black text-[#ff8f6b]">+{hud.runStats.soulsEarned}</div>
              </div>
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">KILLS</div>
                <div className="text-base font-black text-white">{hud.runStats.kills}</div>
              </div>
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">MAX HIT</div>
                <div className="text-base font-black text-[#59d9ff]">{hud.runStats.maxCombo}</div>
              </div>
              <div className="bg-[#1b1027] border border-[#3e2642] p-2">
                <div className="text-[10px] text-[#b69eb2]">PARRIES</div>
                <div className="text-base font-black text-[#ffe169]">{hud.runStats.parries}</div>
              </div>
            </div>

            <div className="flex gap-2 justify-center">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="px-btn bg-[#e62e49] text-white px-6 py-2 text-sm"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => setArmoryOpen(true)}
                className="px-btn bg-[#2f1a3c] text-[#f7c948] px-5 py-2 text-sm"
              >
                Armory
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="px-btn bg-[#191024] text-[#b69eb2] px-4 py-2 text-xs"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARMORY OVERLAY */}
      {armoryOpen && (
        <ArmoryModal
          save={save}
          onSaveChange={handleSaveChange}
          onClose={() => {
            setArmoryOpen(false);
            if (hud.mode === 'paused') engineRef.current?.setPaused(false);
          }}
        />
      )}

      {/* PORTRAIT ORIENTATION PROMPT */}
      {isPortrait && !ignorePortrait && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-[#0d0814]/95 text-center">
          <div className="px-panel max-w-xs p-6 flex flex-col items-center gap-3">
            <div className="anim-rotate-hint w-14 h-9 border-2 border-[#f7c948] flex items-center justify-center text-[#f7c948] text-xs font-black">
              ↻
            </div>
            <h2 className="text-base font-black text-[#f6efe9] tracking-wider">
              ROTATE TO LANDSCAPE
            </h2>
            <p className="text-xs text-[#b69eb2]">
              Dual-thumb combat controls are tuned for wide landscape screens.
            </p>
            <button
              type="button"
              onClick={() => setIgnorePortrait(true)}
              className="px-btn bg-[#2c1936] text-[#f6efe9] text-[11px] px-4 py-1.5"
            >
              Play Anyway
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

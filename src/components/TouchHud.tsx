// CODM-style Multi-Touch Dual-Thumb Combat HUD.
// Supports simultaneous left virtual joystick, right camera drag, and tactile right-thumb action arc.

import React, { useRef, useState } from 'react';
import type { GameEngine, HudSnapshot } from '../game/engine';
import { JUTSU_SPECS, type JutsuId } from '../game/rules';
import {
  CloneIcon,
  DashIcon,
  FireIcon,
  JumpIcon,
  KatanaIcon,
  KunaiIcon,
  LightningIcon,
  LockIcon,
  MuteIcon,
  ParryIcon,
  PauseIcon,
  WindIcon,
} from './PixelIcons';

const RANK_COLORS: Record<string, string> = {
  D: '#b69eb2',
  C: '#7ee0b8',
  B: '#59d9ff',
  A: '#f7c948',
  S: '#ff7a2f',
  SSS: '#ff3358',
};

function RadialCooldown({ ratio, color }: { ratio: number; color: string }) {
  if (ratio <= 0.01) return null;
  const r = 21;
  const circ = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 48 48" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
      <circle cx="24" cy="24" r={r} fill="rgba(10,5,16,0.65)" />
      <circle
        cx="24"
        cy="24"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="3.2"
        strokeDasharray={circ}
        strokeDashoffset={circ * (1 - ratio)}
      />
    </svg>
  );
}

export function TouchHud({ hud, engine }: { hud: HudSnapshot; engine: GameEngine | null }) {
  // Multi-touch pointer tracking refs so movement + camera + attacks run simultaneously
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camLast = useRef({ x: 0, y: 0 });

  const [joyUi, setJoyUi] = useState<{ active: boolean; ox: number; oy: number; kx: number; ky: number }>({
    active: false,
    ox: 0,
    oy: 0,
    kx: 0,
    ky: 0,
  });

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyOrigin.current = { x: e.clientX, y: e.clientY };
    setJoyUi({ active: true, ox: e.clientX, oy: e.clientY, kx: 0, ky: 0 });
    engine?.setJoystick(0, 0);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    const maxR = 52;
    let dx = e.clientX - joyOrigin.current.x;
    let dy = e.clientY - joyOrigin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setJoyUi((prev) => ({ ...prev, kx: dx, ky: dy }));
    engine?.setJoystick(dx / maxR, dy / maxR);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    joyPointerId.current = null;
    setJoyUi((prev) => ({ ...prev, active: false, kx: 0, ky: 0 }));
    engine?.setJoystick(0, 0);
  };

  const handleCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== null) return;
    camPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    camLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    const dx = e.clientX - camLast.current.x;
    const dy = e.clientY - camLast.current.y;
    camLast.current = { x: e.clientX, y: e.clientY };
    engine?.addCameraDelta(dx, dy);
  };

  const handleCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    camPointerId.current = null;
  };

  const jutsuList: { id: JutsuId; icon: React.ReactNode; label: string; keyHint: string }[] = [
    { id: 'fire', icon: <FireIcon className="w-5 h-5" />, label: 'FIRE', keyHint: '1' },
    { id: 'lightning', icon: <LightningIcon className="w-5 h-5" />, label: 'BOLT', keyHint: '2' },
    { id: 'wind', icon: <WindIcon className="w-5 h-5" />, label: 'GALE', keyHint: '3' },
    { id: 'clone', icon: <CloneIcon className="w-5 h-5" />, label: 'CLONE', keyHint: '4' },
  ];

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const chakraPct = Math.max(0, Math.min(100, (hud.chakra / Math.max(1, hud.maxChakra)) * 100));
  const rankColor = RANK_COLORS[hud.styleRank] || '#f6efe9';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Left Floating Dynamic 360 Joystick Touch Zone */}
      <div
        className="fixed left-0 bottom-0 w-[44vw] h-[72dvh] pointer-events-auto"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        aria-label="Movement joystick zone"
      />

      {/* Right Open-Screen Camera Orbit Touch-Drag Zone */}
      <div
        className="fixed right-0 top-[56px] w-[56vw] h-[74dvh] pointer-events-auto"
        onPointerDown={handleCamDown}
        onPointerMove={handleCamMove}
        onPointerUp={handleCamUp}
        onPointerCancel={handleCamUp}
        aria-label="Camera drag zone"
      />

      {/* Floating Joystick Visual Indicator (subtle anchor when idle, responsive knob when dragging) */}
      <div
        className="fixed pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/25 bg-black/25 flex items-center justify-center"
        style={{
          left: joyUi.active ? joyUi.ox : 88,
          top: joyUi.active ? joyUi.oy : 'calc(100dvh - 86px)',
          width: 112,
          height: 112,
          opacity: joyUi.active ? 0.92 : 0.36,
        }}
      >
        <div
          className="rounded-full bg-[#e62e49]/75 border-2 border-[#f6efe9]/70"
          style={{
            width: 44,
            height: 44,
            transform: `translate(${joyUi.kx}px, ${joyUi.ky}px)`,
          }}
        />
      </div>

      {/* Projected Soft-Lock / Hard-Lock Diamond Crosshair */}
      {hud.lockScreen.visible && (
        <div
          className="fixed pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{ left: hud.lockScreen.x, top: hud.lockScreen.y }}
        >
          <div
            className="w-7 h-7 rotate-45 border-2"
            style={{
              borderColor: hud.targetLocked ? '#f7c948' : hud.lockScreen.isBoss ? '#ff3358' : 'rgba(255,240,232,0.75)',
              boxShadow: '0 0 8px rgba(0,0,0,0.8)',
            }}
          />
        </div>
      )}

      {/* Projected Floating Damage Numbers */}
      {hud.popups.map((p) => (
        <div
          key={p.id}
          className="fixed pointer-events-none font-black tabular px-text-stroke"
          style={{
            left: p.x,
            top: p.y,
            color: p.color,
            fontSize: p.isCrit ? 22 : 16,
            transform: 'translate(-50%, -50%)',
          }}
        >
          {p.text}
        </div>
      ))}

      {/* Top-Left Compact Vitality, Chakra, Wave & Souls Cluster */}
      <div className="fixed top-2.5 left-2.5 flex flex-col gap-1 pointer-events-none">
        <div className="flex items-baseline gap-2.5 text-[11px] font-black px-text-stroke tabular">
          <span className="text-[#f7c948]">W{hud.wave}</span>
          <span className="text-[#f6efe9]">{hud.enemiesRemaining} FOES</span>
          <span className="text-[#ff8f6b]">{hud.souls} SOULS</span>
        </div>

        {/* HP bar with delayed trailing ghost damage drain */}
        <div className="relative w-44 sm:w-52 h-3.5 bg-[#120b1b] border-2 border-[#4b3148]">
          <div className="absolute inset-y-0 left-0 bg-[#ffe169]/70" style={{ width: `${ghostPct}%` }} />
          <div className="absolute inset-y-0 left-0 bg-[#e62e49]" style={{ width: `${hpPct}%` }} />
          <span className="absolute inset-0 flex items-center justify-between px-1.5 text-[9px] font-black text-white tabular">
            <span>HP</span>
            <span>{hud.hp}/{hud.maxHp}</span>
          </span>
        </div>

        {/* Chakra bar */}
        <div className="relative w-36 sm:w-44 h-2.5 bg-[#120b1b] border border-[#3b2540]">
          <div className="absolute inset-y-0 left-0 bg-[#52dcff]" style={{ width: `${chakraPct}%` }} />
        </div>
      </div>

      {/* Top-Center Boss Health Bar (only on Boss waves) */}
      {hud.bossName && (
        <div className="fixed top-2.5 left-1/2 -translate-x-1/2 w-[42vw] max-w-sm pointer-events-none">
          <div className="flex items-center justify-between text-[10px] font-black px-text-stroke mb-0.5 tabular">
            <span className="text-[#ff5d6c]">{hud.bossName}</span>
            <span className="text-[#f7c948]">PHASE {hud.bossPhase}</span>
          </div>
          <div className="h-3 bg-[#140814] border-2 border-[#8b1228]">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${(hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100}%`,
                background: hud.bossPhase === 1 ? '#e62e49' : hud.bossPhase === 2 ? '#a76bff' : '#f7c948',
              }}
            />
          </div>
        </div>
      )}

      {/* Top-Right Style Rank + Utility Square Buttons */}
      <div className="fixed top-2.5 right-2.5 flex items-start gap-2.5">
        <div className="flex flex-col items-end pointer-events-none">
          <div
            key={hud.styleRank}
            className="anim-rank-pop text-3xl sm:text-4xl font-black leading-none px-text-stroke"
            style={{ color: rankColor }}
          >
            {hud.styleRank}
          </div>
          {hud.comboCount > 1 && (
            <div className="text-xs font-black text-[#f7c948] px-text-stroke tabular leading-tight">
              {hud.comboCount} HIT
            </div>
          )}
          <div className="text-[10px] font-bold text-[#d8c8d8] px-text-stroke tabular">
            {hud.score}
          </div>
        </div>

        <div className="flex gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => { e.currentTarget.blur(); engine?.toggleMute(); }}
            className="px-btn bg-[#1c1129]/90 text-[#f6efe9] w-9 h-9 flex items-center justify-center p-0"
          >
            <MuteIcon muted={hud.muted} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => { e.currentTarget.blur(); engine?.setPaused(true); }}
            className="px-btn bg-[#1c1129]/90 text-[#f6efe9] w-9 h-9 flex items-center justify-center p-0"
          >
            <PauseIcon />
          </button>
        </div>
      </div>

      {/* Center-Top Cinematic Wave / Phase Banner */}
      {hud.bannerText && (
        <div
          key={hud.bannerId}
          className="fixed top-[20%] left-1/2 -translate-x-1/2 pointer-events-none anim-banner whitespace-nowrap"
        >
          <div className="text-xl sm:text-2xl font-black tracking-[0.14em] text-[#ffe169] px-text-stroke">
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* Low HP subtle crimson edge vignette */}
      {hud.hp / Math.max(1, hud.maxHp) < 0.3 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{ boxShadow: 'inset 0 0 70px rgba(230, 46, 73, 0.55)' }}
        />
      )}

      {/* CODM-STYLE RIGHT-THUMB ERGONOMIC ACTION ARC */}
      <div className="fixed right-2.5 bottom-2.5 w-[238px] h-[226px] pointer-events-none scale-[0.88] sm:scale-100 origin-bottom-right">
        {/* 4 Radial JUTSU Skill Buttons curving along upper-left arc */}
        {jutsuList.map((j, i) => {
          const spec = JUTSU_SPECS[j.id];
          const cd = hud.cooldowns[j.id];
          const ready = cd <= 0 && hud.chakra >= spec.cost;
          const coords = [
            { x: 10, y: 148 },
            { x: 18, y: 86 },
            { x: 58, y: 34 },
            { x: 118, y: 8 },
          ][i];
          return (
            <button
              key={j.id}
              type="button"
              tabIndex={-1}
              aria-label={`${spec.name} jutsu`}
              onPointerDown={(e) => { e.stopPropagation(); engine?.triggerJutsu(j.id); }}
              className="touch-arc-btn absolute"
              style={{
                left: coords.x,
                top: coords.y,
                width: 48,
                height: 48,
                background: ready ? 'rgba(26, 15, 38, 0.88)' : 'rgba(14, 9, 20, 0.7)',
                borderColor: ready ? spec.color : 'rgba(255,255,255,0.2)',
                opacity: ready ? 1 : 0.62,
              }}
            >
              <RadialCooldown ratio={Math.min(1, cd / spec.cooldown)} color={spec.color} />
              {j.icon}
              <span className="text-[7px] leading-none mt-0.5 tabular text-white/90">
                {cd > 0.1 ? cd.toFixed(1) : j.keyHint}
              </span>
            </button>
          );
        })}

        {/* Dedicated Target-Lock Toggle */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle target lock"
          onPointerDown={(e) => { e.stopPropagation(); engine?.toggleTargetLock(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 178,
            top: 10,
            width: 44,
            height: 44,
            background: hud.targetLocked ? 'rgba(72, 48, 12, 0.92)' : 'rgba(20, 12, 30, 0.82)',
            borderColor: hud.targetLocked ? '#f7c948' : 'rgba(255,255,255,0.3)',
          }}
        >
          <LockIcon active={hud.targetLocked} className="w-5 h-5" />
        </button>

        {/* JUMP / Double-Jump */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Jump"
          onPointerDown={(e) => { e.stopPropagation(); engine?.triggerJump(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 176,
            top: 66,
            width: 52,
            height: 52,
            background: 'rgba(20, 32, 36, 0.86)',
            borderColor: '#5ef2a8',
          }}
        >
          <JumpIcon className="w-6 h-6" />
        </button>

        {/* SHADOW DASH */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Shadow Dash"
          onPointerDown={(e) => { e.stopPropagation(); engine?.triggerDash(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 74,
            top: 158,
            width: 54,
            height: 54,
            background: 'rgba(38, 16, 36, 0.88)',
            borderColor: hud.dashCooldown > 0 ? 'rgba(255,255,255,0.2)' : '#ff6b81',
          }}
        >
          <RadialCooldown ratio={Math.min(1, hud.dashCooldown / 0.42)} color="#ff6b81" />
          <DashIcon className="w-6 h-6" />
        </button>

        {/* PARRY / DEFLECT */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Parry"
          onPointerDown={(e) => { e.stopPropagation(); engine?.triggerParry(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 78,
            top: 94,
            width: 54,
            height: 54,
            background: hud.counterWindow ? 'rgba(130, 88, 10, 0.94)' : 'rgba(30, 22, 18, 0.88)',
            borderColor: hud.parryReady ? '#f7c948' : 'rgba(255,255,255,0.22)',
          }}
        >
          <RadialCooldown ratio={Math.min(1, hud.parryCooldown / 0.72)} color="#f7c948" />
          <ParryIcon className="w-6 h-6" />
        </button>

        {/* KUNAI / Hold Grapple */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Kunai barrage or hold to grapple"
          onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); engine?.kunaiDown(); }}
          onPointerUp={(e) => { e.stopPropagation(); engine?.kunaiUp(); }}
          onPointerCancel={(e) => { e.stopPropagation(); engine?.kunaiUp(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 118,
            top: 52,
            width: 48,
            height: 48,
            background: 'rgba(24, 18, 36, 0.86)',
            borderColor: '#f6efe9',
          }}
        >
          <KunaiIcon className="w-5 h-5" />
          <span className="text-[6px] text-[#d6c3d2]">ZIP</span>
        </button>

        {/* Large Primary KATANA Button (Tap = 6-hit combo, Hold = Iaijutsu Air Launcher) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Katana slash combo or hold for launcher"
          onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); engine?.katanaDown(); }}
          onPointerUp={(e) => { e.stopPropagation(); engine?.katanaUp(); }}
          onPointerCancel={(e) => { e.stopPropagation(); engine?.katanaUp(); }}
          className="touch-arc-btn absolute"
          style={{
            left: 140,
            top: 128,
            width: 84,
            height: 84,
            background: hud.counterWindow
              ? 'radial-gradient(circle, #f7c948 0%, #c93b1a 100%)'
              : 'radial-gradient(circle, #e62e49 0%, #5e0c21 100%)',
            borderColor: hud.chargeRatio > 0.1 || hud.counterWindow ? '#ffe169' : '#f6efe9',
            borderWidth: 3,
          }}
        >
          <RadialCooldown ratio={hud.chargeRatio} color="#ffe169" />
          <KatanaIcon className="w-10 h-10" />
          <span className="text-[8px] font-black tracking-wider mt-0.5">
            {hud.chargeRatio >= 0.99 ? 'IAI!' : hud.counterWindow ? 'COUNTER' : 'SLASH'}
          </span>
        </button>
      </div>

      {/* Subtle Single-Line Desktop Control Hint */}
      <div className="hidden lg:block fixed bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] text-white/55 pointer-events-none whitespace-nowrap">
        WASD Move · J Slash/Hold · K Parry · L Dash · Space Jump · U Kunai/Zip · 1-4 Jutsu · Tab Lock
      </div>
    </div>
  );
}

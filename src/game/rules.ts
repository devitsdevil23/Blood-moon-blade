// Pure game logic, state math, progression, upgrades, and combat rules.
// Decoupled from DOM/WebGL so every core rule is deterministic and unit-tested.

export type GameMode = 'title' | 'intro' | 'playing' | 'paused' | 'gameover';

export type ArenaId = 'torii' | 'castle' | 'shrine';

export type ElementType = 'steel' | 'fire' | 'lightning' | 'wind';

export type StyleRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SSS';

export type EnemyKind = 'ninja' | 'oni' | 'tengu' | 'shogun';

export type JutsuId = 'fire' | 'lightning' | 'wind' | 'clone';

export type UpgradeId = 'blade' | 'chakra' | 'vitality' | 'combo' | 'element';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface SaveData {
  souls: number;
  bestWave: number;
  bestScore: number;
  selectedElement: ElementType;
  selectedArena: ArenaId;
  upgrades: Record<UpgradeId, number>;
}

export interface AttackStepSpec {
  name: string;
  damageMult: number;
  reach: number;
  arcDeg: number;
  windup: number;
  active: number;
  recovery: number;
  lunge: number;
  launchY: number;
  hitstop: number;
  shake: number;
  isLauncher?: boolean;
  isHelmBreaker?: boolean;
  swingDir: number; // angle offset for slash ribbon
  swingTilt: number;
}

export interface JutsuSpec {
  id: JutsuId;
  name: string;
  cost: number;
  cooldown: number;
  damageMult: number;
  color: string;
}

export interface EnemyArchetype {
  kind: EnemyKind;
  name: string;
  maxHp: number;
  speed: number;
  attackRange: number;
  preferredRange: number;
  damage: number;
  telegraphDuration: number;
  attackCooldown: number;
  radius: number;
  height: number;
  souls: number;
  score: number;
  armor: number; // stagger resistance (hits before flinch)
}

export interface WavePlan {
  wave: number;
  arena: ArenaId;
  isBossWave: boolean;
  enemies: EnemyKind[];
}

export const ARENA_ORDER: ArenaId[] = ['torii', 'castle', 'shrine'];

export const ARENA_RADIUS = 22;

export const UPGRADE_DEFS: UpgradeDef[] = [
  { id: 'blade', name: 'Katana Edge', desc: '+18% Slash DMG', maxLevel: 6, baseCost: 60, costStep: 55 },
  { id: 'combo', name: 'Swift Form', desc: '+9% Speed & Reach', maxLevel: 5, baseCost: 70, costStep: 65 },
  { id: 'chakra', name: 'Chakra Core', desc: '+20 Max Chakra & Regen', maxLevel: 5, baseCost: 65, costStep: 60 },
  { id: 'vitality', name: 'Shinobi Armor', desc: '+25 Max HP', maxLevel: 6, baseCost: 60, costStep: 55 },
  { id: 'element', name: 'Spirit Seal', desc: '+28% Jutsu & Elem DMG', maxLevel: 5, baseCost: 90, costStep: 80 },
];

export const ELEMENT_INFO: Record<ElementType, { label: string; color: string; bonusDesc: string }> = {
  steel: { label: 'Steel', color: '#f4f0ff', bonusDesc: 'High Parry Counter' },
  fire: { label: 'Crimson Fire', color: '#ff5d2e', bonusDesc: 'Burn DoT' },
  lightning: { label: 'Thunder', color: '#52dcff', bonusDesc: 'Armor Break' },
  wind: { label: 'Gale Wind', color: '#59f2a8', bonusDesc: 'Wide Reach' },
};

export const JUTSU_SPECS: Record<JutsuId, JutsuSpec> = {
  fire: { id: 'fire', name: 'Crimson Dragon', cost: 28, cooldown: 5.5, damageMult: 2.35, color: '#ff5a24' },
  lightning: { id: 'lightning', name: 'Thunderclap Flash', cost: 32, cooldown: 6.5, damageMult: 2.9, color: '#45d9ff' },
  wind: { id: 'wind', name: 'Vacuum Crescents', cost: 24, cooldown: 4.5, damageMult: 1.55, color: '#56f2a6' },
  clone: { id: 'clone', name: 'Shadow Clones', cost: 40, cooldown: 11.0, damageMult: 0.72, color: '#a86eff' },
};

export const GROUND_COMBO: AttackStepSpec[] = [
  { name: 'Kesa', damageMult: 1.0, reach: 3.7, arcDeg: 120, windup: 0.055, active: 0.11, recovery: 0.18, lunge: 4.2, launchY: 0, hitstop: 0.032, shake: 0.16, swingDir: -0.6, swingTilt: 0.48 },
  { name: 'Gyaku', damageMult: 1.05, reach: 3.8, arcDeg: 130, windup: 0.05, active: 0.11, recovery: 0.18, lunge: 4.6, launchY: 0, hitstop: 0.035, shake: 0.18, swingDir: 0.7, swingTilt: -0.52 },
  { name: 'Mawashi', damageMult: 1.25, reach: 4.1, arcDeg: 170, windup: 0.06, active: 0.12, recovery: 0.2, lunge: 5.5, launchY: 0, hitstop: 0.042, shake: 0.24, swingDir: -0.2, swingTilt: 0.08 },
  { name: 'Twin Cross', damageMult: 1.35, reach: 4.1, arcDeg: 145, windup: 0.065, active: 0.13, recovery: 0.2, lunge: 6.0, launchY: 1.8, hitstop: 0.046, shake: 0.28, swingDir: 0.85, swingTilt: 0.72 },
  { name: 'Blood Arc', damageMult: 1.6, reach: 4.4, arcDeg: 210, windup: 0.075, active: 0.14, recovery: 0.22, lunge: 6.8, launchY: 2.2, hitstop: 0.054, shake: 0.34, swingDir: -0.9, swingTilt: -0.35 },
  { name: 'Crimson Finisher', damageMult: 2.25, reach: 4.9, arcDeg: 260, windup: 0.1, active: 0.16, recovery: 0.28, lunge: 8.2, launchY: 4.5, hitstop: 0.072, shake: 0.56, swingDir: 0.1, swingTilt: 0.22 },
];

export const IAIJUTSU_LAUNCHER: AttackStepSpec = {
  name: 'Iaijutsu Launcher',
  damageMult: 2.4,
  reach: 5.4,
  arcDeg: 190,
  windup: 0.08,
  active: 0.17,
  recovery: 0.22,
  lunge: 10.5,
  launchY: 10.8,
  hitstop: 0.068,
  shake: 0.55,
  isLauncher: true,
  swingDir: 0,
  swingTilt: 1.38,
};

export const AERIAL_COMBO: AttackStepSpec[] = [
  { name: 'Sky Cut', damageMult: 1.05, reach: 3.9, arcDeg: 140, windup: 0.045, active: 0.11, recovery: 0.17, lunge: 3.2, launchY: 3.6, hitstop: 0.036, shake: 0.18, swingDir: -0.7, swingTilt: 0.55 },
  { name: 'Moon Flip', damageMult: 1.15, reach: 4.0, arcDeg: 165, windup: 0.05, active: 0.12, recovery: 0.17, lunge: 3.6, launchY: 4.2, hitstop: 0.04, shake: 0.22, swingDir: 0.8, swingTilt: -0.6 },
  { name: 'Gale Spin', damageMult: 1.4, reach: 4.4, arcDeg: 250, windup: 0.055, active: 0.14, recovery: 0.18, lunge: 3.0, launchY: 4.8, hitstop: 0.046, shake: 0.28, swingDir: 0.0, swingTilt: 0.15 },
  { name: 'Helm-Breaker', damageMult: 2.55, reach: 5.2, arcDeg: 360, windup: 0.09, active: 0.2, recovery: 0.26, lunge: 0.5, launchY: -3.5, hitstop: 0.075, shake: 0.72, isHelmBreaker: true, swingDir: 0, swingTilt: 1.52 },
];

export const PARRY_COUNTER: AttackStepSpec = {
  name: 'Fatal Deflect',
  damageMult: 3.1,
  reach: 5.3,
  arcDeg: 240,
  windup: 0.04,
  active: 0.16,
  recovery: 0.2,
  lunge: 9.0,
  launchY: 3.2,
  hitstop: 0.08,
  shake: 0.65,
  swingDir: 0.2,
  swingTilt: -0.18,
};

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetype> = {
  ninja: {
    kind: 'ninja',
    name: 'Shadow Blade',
    maxHp: 95,
    speed: 6.4,
    attackRange: 2.6,
    preferredRange: 2.4,
    damage: 11,
    telegraphDuration: 0.48,
    attackCooldown: 1.75,
    radius: 0.62,
    height: 1.9,
    souls: 18,
    score: 120,
    armor: 1,
  },
  oni: {
    kind: 'oni',
    name: 'Oni Brute',
    maxHp: 235,
    speed: 3.7,
    attackRange: 3.6,
    preferredRange: 3.1,
    damage: 24,
    telegraphDuration: 0.72,
    attackCooldown: 2.5,
    radius: 1.08,
    height: 2.75,
    souls: 40,
    score: 280,
    armor: 3,
  },
  tengu: {
    kind: 'tengu',
    name: 'Tengu Assassin',
    maxHp: 130,
    speed: 7.4,
    attackRange: 6.4,
    preferredRange: 6.2,
    damage: 15,
    telegraphDuration: 0.56,
    attackCooldown: 2.2,
    radius: 0.68,
    height: 2.15,
    souls: 32,
    score: 230,
    armor: 2,
  },
  shogun: {
    kind: 'shogun',
    name: 'Demon Shogun',
    maxHp: 980,
    speed: 5.2,
    attackRange: 4.9,
    preferredRange: 4.0,
    damage: 26,
    telegraphDuration: 0.62,
    attackCooldown: 1.65,
    radius: 1.35,
    height: 3.45,
    souls: 220,
    score: 1600,
    armor: 5,
  },
};

export const SAVE_KEY = 'blood_moon_blade_save_v1';

export function createDefaultSave(): SaveData {
  return {
    souls: 0,
    bestWave: 1,
    bestScore: 0,
    selectedElement: 'fire',
    selectedArena: 'torii',
    upgrades: {
      blade: 0,
      combo: 0,
      chakra: 0,
      vitality: 0,
      element: 0,
    },
  };
}

export function deserializeSave(raw: string | null): SaveData {
  const def = createDefaultSave();
  if (!raw) return def;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const upgrades = { ...def.upgrades };
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const spec of UPGRADE_DEFS) {
        const v = Number((parsed.upgrades as Record<string, unknown>)[spec.id]);
        if (Number.isFinite(v) && v >= 0) {
          upgrades[spec.id] = Math.min(spec.maxLevel, Math.floor(v));
        }
      }
    }
    const validElements: ElementType[] = ['steel', 'fire', 'lightning', 'wind'];
    const selectedElement = validElements.includes(parsed.selectedElement as ElementType)
      ? (parsed.selectedElement as ElementType)
      : def.selectedElement;
    const selectedArena = ARENA_ORDER.includes(parsed.selectedArena as ArenaId)
      ? (parsed.selectedArena as ArenaId)
      : def.selectedArena;
    return {
      souls: Math.max(0, Math.floor(Number(parsed.souls) || 0)),
      bestWave: Math.max(1, Math.floor(Number(parsed.bestWave) || 1)),
      bestScore: Math.max(0, Math.floor(Number(parsed.bestScore) || 0)),
      selectedElement,
      selectedArena,
      upgrades,
    };
  } catch {
    return def;
  }
}

export function getUpgradeCost(id: UpgradeId, currentLevel: number): number {
  const spec = UPGRADE_DEFS.find((u) => u.id === id);
  if (!spec) return 999999;
  return spec.baseCost + currentLevel * spec.costStep;
}

export function purchaseUpgrade(save: SaveData, id: UpgradeId): { ok: boolean; save: SaveData } {
  const spec = UPGRADE_DEFS.find((u) => u.id === id);
  if (!spec) return { ok: false, save };
  const lvl = save.upgrades[id] ?? 0;
  if (lvl >= spec.maxLevel) return { ok: false, save };
  const cost = getUpgradeCost(id, lvl);
  if (save.souls < cost) return { ok: false, save };
  return {
    ok: true,
    save: {
      ...save,
      souls: save.souls - cost,
      upgrades: {
        ...save.upgrades,
        [id]: lvl + 1,
      },
    },
  };
}

export function getPlayerStats(save: SaveData) {
  return {
    maxHp: 120 + save.upgrades.vitality * 25,
    maxChakra: 100 + save.upgrades.chakra * 20,
    chakraRegen: 9.5 + save.upgrades.chakra * 2.5,
    baseDamage: Math.round(24 * (1 + save.upgrades.blade * 0.18)),
    speedMult: 1 + save.upgrades.combo * 0.09,
    reachMult: 1 + save.upgrades.combo * 0.06 + (save.selectedElement === 'wind' ? 0.12 : 0),
    elementMult: 1 + save.upgrades.element * 0.28,
  };
}

export function computeDamage(opts: {
  baseDamage: number;
  attackMult: number;
  elementMult: number;
  element: ElementType;
  styleRank: StyleRank;
  isJutsu?: boolean;
  isCounter?: boolean;
  isAirborne?: boolean;
  armorBroken?: boolean;
}): { damage: number; isCrit: boolean } {
  const rankBonus: Record<StyleRank, number> = {
    D: 1.0,
    C: 1.08,
    B: 1.16,
    A: 1.26,
    S: 1.4,
    SSS: 1.62,
  };
  let mult = opts.attackMult * rankBonus[opts.styleRank];
  if (opts.isJutsu) mult *= opts.elementMult;
  else if (opts.element !== 'steel') mult *= 1 + (opts.elementMult - 1) * 0.35;
  if (opts.isCounter) mult *= opts.element === 'steel' ? 1.45 : 1.25;
  if (opts.isAirborne) mult *= 1.15;
  if (opts.armorBroken) mult *= 1.3;
  const isCrit = Boolean(opts.isCounter || opts.attackMult >= 2.2 || opts.armorBroken);
  return {
    damage: Math.max(1, Math.round(opts.baseDamage * mult)),
    isCrit,
  };
}

export function styleRankFromPoints(points: number): StyleRank {
  if (points >= 920) return 'SSS';
  if (points >= 640) return 'S';
  if (points >= 410) return 'A';
  if (points >= 240) return 'B';
  if (points >= 110) return 'C';
  return 'D';
}

export function stylePointsForEvent(event: 'hit' | 'air' | 'parry' | 'jutsu' | 'kill' | 'hurt'): number {
  switch (event) {
    case 'hit': return 34;
    case 'air': return 52;
    case 'parry': return 145;
    case 'jutsu': return 68;
    case 'kill': return 95;
    case 'hurt': return -190;
  }
}

export function decayStylePoints(points: number, dt: number): number {
  const rank = styleRankFromPoints(points);
  const rates: Record<StyleRank, number> = {
    D: 12,
    C: 20,
    B: 30,
    A: 42,
    S: 56,
    SSS: 75,
  };
  return Math.max(0, points - rates[rank] * dt);
}

export function buildWavePlan(wave: number): WavePlan {
  const w = Math.max(1, Math.floor(wave));
  const arenaIdx = Math.floor((w - 1) / 5) % ARENA_ORDER.length;
  const isBossWave = w % 5 === 0;
  const enemies: EnemyKind[] = [];

  if (isBossWave) {
    enemies.push('shogun');
    const escorts = Math.min(4, 1 + Math.floor(w / 5));
    for (let i = 0; i < escorts; i++) {
      enemies.push(i % 2 === 0 ? 'ninja' : 'tengu');
    }
    return { wave: w, arena: ARENA_ORDER[arenaIdx], isBossWave: true, enemies };
  }

  const total = Math.min(11, 3 + w + Math.floor(w * 0.4));
  const oniCount = w >= 2 ? Math.min(3, Math.floor(w / 2)) : 0;
  const tenguCount = w >= 3 ? Math.min(3, Math.floor((w - 1) / 2)) : 0;
  const ninjaCount = Math.max(1, total - oniCount - tenguCount);

  for (let i = 0; i < ninjaCount; i++) enemies.push('ninja');
  for (let i = 0; i < tenguCount; i++) enemies.push('tengu');
  for (let i = 0; i < oniCount; i++) enemies.push('oni');

  return { wave: w, arena: ARENA_ORDER[arenaIdx], isBossWave: false, enemies };
}

export function shogunPhase(hpRatio: number): 1 | 2 | 3 {
  if (hpRatio <= 0.34) return 3;
  if (hpRatio <= 0.68) return 2;
  return 1;
}

export function maxAttackTokensForWave(wave: number): number {
  return Math.min(4, 2 + Math.floor(wave / 4));
}

export function nextComboStep(currentIndex: number, comboCount: number, isAirborne: boolean): number {
  const max = isAirborne ? AERIAL_COMBO.length : GROUND_COMBO.length;
  if (comboCount === 0) return 0;
  return (currentIndex + 1) % max;
}

export function isParryWindowOpen(parryTimer: number): boolean {
  return parryTimer > 0;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiff(a: number, b: number): number {
  return normalizeAngle(b - a);
}

export function softLockSelect<T extends { id: number; x: number; z: number; alive: boolean; kind: EnemyKind }>(
  enemies: T[],
  px: number,
  pz: number,
  facingYaw: number,
  maxRange: number,
  preferredId: number | null,
): T | null {
  if (preferredId !== null) {
    const locked = enemies.find((e) => e.id === preferredId && e.alive);
    if (locked) {
      const dist = Math.hypot(locked.x - px, locked.z - pz);
      if (dist <= maxRange * 1.45) return locked;
    }
  }
  let best: T | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - px;
    const dz = e.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRange) continue;
    const ang = Math.atan2(dx, dz);
    const alignPenalty = Math.abs(angleDiff(facingYaw, ang)) * 2.1;
    const bossBonus = e.kind === 'shogun' ? -0.8 : 0;
    const score = dist + alignPenalty + bossBonus;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function computeEightWayDashDir(inputX: number, inputZ: number, cameraYaw: number, fallbackYaw: number): { dx: number; dz: number } {
  const mag = Math.hypot(inputX, inputZ);
  if (mag < 0.15) {
    return { dx: Math.sin(fallbackYaw), dz: Math.cos(fallbackYaw) };
  }
  // Snap to nearest 45-degree 8-way direction in camera space
  const rawAng = Math.atan2(inputX, -inputZ);
  const snapped = Math.round(rawAng / (Math.PI / 4)) * (Math.PI / 4);
  const worldAng = snapped + cameraYaw;
  return { dx: Math.sin(worldAng), dz: -Math.cos(worldAng) };
}

export function clampToArena(x: number, z: number, radius: number = ARENA_RADIUS - 0.8): { x: number; z: number } {
  const d = Math.hypot(x, z);
  if (d <= radius) return { x, z };
  const s = radius / d;
  return { x: x * s, z: z * s };
}

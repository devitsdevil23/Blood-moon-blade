// Pure Raw WebGL2 3D Anime Hack-and-Slash Engine.
// Zero external 3D libraries, custom GLSL cel-shaders + inverted-hull outlines,
// sculpted articulated models, Verlet red scarf, pooled VFX, multi-arena atmospheres.

import { AudioEngine } from './audio';
import {
  m4ComposeTRS,
  m4Create,
  m4Identity,
  m4LookAt,
  m4Multiply,
  m4Perspective,
  m4RotateX,
  m4RotateY,
  m4RotateZ,
  m4Scale,
  m4Translate,
  projectToScreen,
  type Mat4,
} from './math';
import { buildMeshSet, type MeshBuffer, type MeshSet } from './meshes';
import {
  AERIAL_COMBO,
  ARENA_RADIUS,
  ELEMENT_INFO,
  ENEMY_ARCHETYPES,
  GROUND_COMBO,
  IAIJUTSU_LAUNCHER,
  JUTSU_SPECS,
  PARRY_COUNTER,
  SAVE_KEY,
  angleDiff,
  buildWavePlan,
  clampToArena,
  computeDamage,
  computeEightWayDashDir,
  createDefaultSave,
  decayStylePoints,
  deserializeSave,
  getPlayerStats,
  isParryWindowOpen,
  maxAttackTokensForWave,
  nextComboStep,
  normalizeAngle,
  shogunPhase,
  softLockSelect,
  stylePointsForEvent,
  styleRankFromPoints,
  type ArenaId,
  type AttackStepSpec,
  type ElementType,
  type EnemyKind,
  type GameMode,
  type JutsuId,
  type SaveData,
  type StyleRank,
} from './rules';
import {
  CEL_FS,
  CEL_VS,
  GROUND_FS,
  GROUND_VS,
  OUTLINE_FS,
  OUTLINE_VS,
  PARTICLE_FS,
  PARTICLE_VS,
  SHADOW_FS,
  SHADOW_VS,
  SKY_FS,
  SKY_VS,
  VFX_FS,
  VFX_VS,
  createProgram,
} from './shaders';
import { buildProceduralTextures, type ProceduralTextures } from './textures';

export interface HudSnapshot {
  mode: GameMode;
  hp: number;
  maxHp: number;
  ghostHp: number;
  chakra: number;
  maxChakra: number;
  wave: number;
  arena: ArenaId;
  enemiesRemaining: number;
  score: number;
  bestScore: number;
  bestWave: number;
  souls: number;
  comboCount: number;
  comboTimer: number;
  styleRank: StyleRank;
  stylePoints: number;
  targetLocked: boolean;
  muted: boolean;
  introProgress: number;
  bannerText: string | null;
  bannerId: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  chargeRatio: number;
  parryReady: boolean;
  counterWindow: boolean;
  clonesActive: number;
  cooldowns: Record<JutsuId, number>;
  dashCooldown: number;
  parryCooldown: number;
  lockScreen: { x: number; y: number; visible: boolean; isBoss: boolean };
  popups: { id: number; x: number; y: number; text: string; color: string; isCrit: boolean }[];
  waveClearReward: { wave: number; souls: number } | null;
  runStats: { wave: number; score: number; kills: number; maxCombo: number; parries: number; soulsEarned: number };
  isSoftwareGl: boolean;
}

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  dyingTimer: number;
  hitFlash: number;
  burnTimer: number;
  burnTick: number;
  armorBreakTimer: number;
  staggerLeft: number;
  staggerTimer: number;
  attackCooldown: number;
  state: 'approach' | 'strafe' | 'telegraph' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  hasDealtHit: boolean;
  strafeSign: number;
  walkPhase: number;
  phase: 1 | 2 | 3;
  squash: number;
  hasToken: boolean;
  atkVariant: number;
  chargeDirX: number;
  chargeDirZ: number;
  telegraphSounded: boolean;
  airJuggleTime: number;
}

interface Projectile {
  active: boolean;
  owner: 'player' | 'enemy';
  kind: 'kunai' | 'wind' | 'enemyOrb';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  damage: number;
  life: number;
  maxLife: number;
  radius: number;
  hitIds: number[];
}

interface SlashVfx {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tilt: number;
  scale: number;
  life: number;
  maxLife: number;
  color: [number, number, number];
  core: [number, number, number];
  mode: number; // 0 = ribbon, 1 = ring, 2 = beam, 3 = flame cone
}

interface GhostImage {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  life: number;
  maxLife: number;
  color: [number, number, number];
}

interface CloneEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  life: number;
  offsetAng: number;
  swingTimer: number;
  swingYaw: number;
}

interface DamagePopup {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  isCrit: boolean;
  life: number;
  maxLife: number;
}

interface GroundDecal {
  x: number;
  z: number;
  radius: number;
  strength: number;
}

interface PropDef {
  kind: 'torii' | 'lantern' | 'bamboo' | 'pillar' | 'rock' | 'roofBeam';
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

interface ArenaPalette {
  zenith: [number, number, number];
  horizon: [number, number, number];
  moon: [number, number, number];
  moonDir: [number, number, number];
  fog: [number, number, number];
  fogDensity: number;
  groundTint: [number, number, number];
  groundAccent: [number, number, number];
  keyColor: [number, number, number];
  shadowColor: [number, number, number];
  rimColor: [number, number, number];
  styleIdx: number;
  ambientColor: [number, number, number];
  title: string;
}

const ARENA_PALETTES: Record<ArenaId, ArenaPalette> = {
  torii: {
    zenith: [0.05, 0.04, 0.14],
    horizon: [0.34, 0.09, 0.17],
    moon: [1.0, 0.25, 0.3],
    moonDir: [0.0, 0.28, -0.96],
    fog: [0.22, 0.07, 0.14],
    fogDensity: 0.022,
    groundTint: [0.76, 0.72, 0.88],
    groundAccent: [0.95, 0.32, 0.4],
    keyColor: [1.12, 0.92, 0.96],
    shadowColor: [0.3, 0.24, 0.48],
    rimColor: [1.0, 0.28, 0.38],
    styleIdx: 0,
    ambientColor: [1.0, 0.56, 0.68], // sakura petals
    title: 'MOONLIT TORII',
  },
  castle: {
    zenith: [0.11, 0.03, 0.07],
    horizon: [0.62, 0.18, 0.07],
    moon: [1.0, 0.42, 0.14],
    moonDir: [-0.18, 0.26, -0.94],
    fog: [0.35, 0.11, 0.08],
    fogDensity: 0.025,
    groundTint: [0.85, 0.68, 0.62],
    groundAccent: [1.0, 0.52, 0.16],
    keyColor: [1.22, 0.86, 0.68],
    shadowColor: [0.34, 0.16, 0.24],
    rimColor: [1.0, 0.46, 0.16],
    styleIdx: 1,
    ambientColor: [1.0, 0.54, 0.18], // embers
    title: 'BURNING CASTLE',
  },
  shrine: {
    zenith: [0.03, 0.09, 0.16],
    horizon: [0.11, 0.3, 0.38],
    moon: [0.46, 0.95, 0.86],
    moonDir: [0.16, 0.3, -0.94],
    fog: [0.08, 0.2, 0.27],
    fogDensity: 0.02,
    groundTint: [0.66, 0.9, 0.92],
    groundAccent: [0.36, 1.0, 0.82],
    keyColor: [0.92, 1.15, 1.16],
    shadowColor: [0.16, 0.26, 0.4],
    rimColor: [0.38, 1.0, 0.82],
    styleIdx: 2,
    ambientColor: [0.45, 1.0, 0.85], // spirit motes
    title: 'FLOATING SHRINE',
  },
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported vibration errors
  }
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private gl: WebGL2RenderingContext;
  private audio = new AudioEngine();
  private onHud: (snap: HudSnapshot) => void;

  private isSoftwareGl = false;
  private dpr = 1;
  private frameTimes: number[] = [];
  private cssW = 1280;
  private cssH = 720;

  // WebGL programs & uniform caches
  private celProg: WebGLProgram;
  private outlineProg: WebGLProgram;
  private groundProg: WebGLProgram;
  private skyProg: WebGLProgram;
  private vfxProg: WebGLProgram;
  private partProg: WebGLProgram;
  private shadowProg: WebGLProgram;
  private textures: ProceduralTextures;
  private meshes: MeshSet;

  // Particle zero-GC ring buffer
  private readonly MAX_PARTICLES = 420;
  private partPos: Float32Array;
  private partCol: Float32Array;
  private partSize: Float32Array;
  private partVel: Float32Array;
  private partLife: Float32Array;
  private partMaxLife: Float32Array;
  private partCursor = 0;
  private partVao: WebGLVertexArrayObject;
  private partPosBuf: WebGLBuffer;
  private partColBuf: WebGLBuffer;
  private partSizeBuf: WebGLBuffer;

  // Ambient falling petals / embers
  private readonly MAX_AMBIENT = 90;
  private ambPos: Float32Array;
  private ambSeed: Float32Array;

  // Reusable scratch matrices
  private matProj = m4Create();
  private matView = m4Create();
  private matVP = m4Create();
  private matInvViewRot = m4Create();
  private matRoot = m4Create();
  private matPart = m4Create();
  private matTmp = m4Create();

  // Game state
  public save: SaveData;
  private mode: GameMode = 'title';
  private time = 0;
  private simTime = 0;
  private hitstop = 0;
  private slowMoTimer = 0;
  private flashFrameTimer = 0;
  private flashFrameColor = '#fff';
  private speedLinesAlpha = 0;
  private speedLinesColor = '#ffffff';
  private waveClearTimer = 0;
  private waveClearReward: { wave: number; souls: number } | null = null;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private bannerId = 0;
  private introTimer = 0;
  private readonly INTRO_DURATION = 3.0;
  private arena: ArenaId = 'torii';
  private props: PropDef[] = [];

  // Player state
  private px = 0;
  private py = 0;
  private pz = 2;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = Math.PI; // faces -Z toward Torii gate & Blood Moon!
  private hp = 120;
  private maxHp = 120;
  private ghostHp = 120;
  private chakra = 100;
  private maxChakra = 100;
  private jumpsUsed = 0;
  private coyoteTimer = 0;
  private squash = 1;
  private walkPhase = 0;
  private pHitFlash = 0;
  private invulnTimer = 0;

  // Combat state
  private activeAttack: AttackStepSpec | null = null;
  private atkTimer = 0;
  private atkHitIds = new Set<number>();
  private comboIndex = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private atkBuffer = 0;
  private dashBuffer = 0;
  private jumpBuffer = 0;
  private attackCharge = 0;
  private isChargingAttack = false;
  private kunaiCharge = 0;
  private isChargingKunai = false;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private parryTimer = 0;
  private parryCooldown = 0;
  private counterWindow = 0;
  private grappleTimer = 0;
  private grappleTargetId: number | null = null;
  private thunderFlashTimer = 0;

  // Scarf Verlet nodes (6 points)
  private scarfX = new Float32Array(6);
  private scarfY = new Float32Array(6);
  private scarfZ = new Float32Array(6);

  // Jutsu cooldowns & Clones
  private jutsuCd: Record<JutsuId, number> = { fire: 0, lightning: 0, wind: 0, clone: 0 };
  private clones: CloneEntity[] = [
    { active: false, x: 0, y: 0, z: 0, yaw: 0, life: 0, offsetAng: -1.1, swingTimer: 0, swingYaw: 0 },
    { active: false, x: 0, y: 0, z: 0, yaw: 0, life: 0, offsetAng: 1.1, swingTimer: 0, swingYaw: 0 },
  ];

  // Camera
  private camYaw = 0; // behind player looking -Z
  private camPitch = 0.28;
  private camDist = 9.2;
  private camX = 0;
  private camY = 4.2;
  private camZ = 11.2;
  private camLookX = 0;
  private camLookY = 1.6;
  private camLookZ = 0;
  private shakeTrauma = 0;
  private fovKick = 0;
  private targetLockId: number | null = null;
  private manualLockEnabled = false;

  // Progression
  private wave = 1;
  private score = 0;
  private stylePoints = 0;
  private styleRank: StyleRank = 'D';
  private runKills = 0;
  private runMaxCombo = 0;
  private runParries = 0;
  private runSoulsEarned = 0;
  private nextEntityId = 1;
  private nextPopupId = 1;
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private slashes: SlashVfx[] = [];
  private ghosts: GhostImage[] = [];
  private popups: DamagePopup[] = [];
  private decals: GroundDecal[] = [];
  private decalFlat = new Float32Array(12 * 4);
  private decalCursor = 0;

  // Inputs
  private moveX = 0;
  private moveZ = 0;
  private keys = new Set<string>();
  private hudEmitAccum = 0;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;

  // Cached uniform locations
  private celU!: Record<string, WebGLUniformLocation | null>;
  private outU!: Record<string, WebGLUniformLocation | null>;
  private gndU!: Record<string, WebGLUniformLocation | null>;
  private skyU!: Record<string, WebGLUniformLocation | null>;
  private vfxU!: Record<string, WebGLUniformLocation | null>;
  private partU!: Record<string, WebGLUniformLocation | null>;
  private shdU!: Record<string, WebGLUniformLocation | null>;

  constructor(
    canvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    onHud: (snap: HudSnapshot) => void,
    autoStart = false,
  ) {
    this.canvas = canvas;
    this.fxCanvas = fxCanvas;
    this.fxCtx = fxCanvas.getContext('2d')!;
    this.onHud = onHud;

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is required to run Blood Moon Blade');
    }
    this.gl = gl;

    // Detect software WebGL (SwiftShader / llvmpipe) to hold steady headless perf
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        if (/swiftshader|llvmpipe|software/i.test(renderer)) {
          this.isSoftwareGl = true;
        }
      }
    } catch {
      this.isSoftwareGl = false;
    }

    // Compile all shaders
    this.celProg = createProgram(gl, CEL_VS, CEL_FS);
    this.outlineProg = createProgram(gl, OUTLINE_VS, OUTLINE_FS);
    this.groundProg = createProgram(gl, GROUND_VS, GROUND_FS);
    this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
    this.vfxProg = createProgram(gl, VFX_VS, VFX_FS);
    this.partProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS);
    this.shadowProg = createProgram(gl, SHADOW_VS, SHADOW_FS);
    this.cacheUniforms();

    this.textures = buildProceduralTextures(gl);
    this.meshes = buildMeshSet(gl);

    // Pre-allocate pooled particles
    this.partPos = new Float32Array(this.MAX_PARTICLES * 3);
    this.partCol = new Float32Array(this.MAX_PARTICLES * 4);
    this.partSize = new Float32Array(this.MAX_PARTICLES);
    this.partVel = new Float32Array(this.MAX_PARTICLES * 3);
    this.partLife = new Float32Array(this.MAX_PARTICLES);
    this.partMaxLife = new Float32Array(this.MAX_PARTICLES);

    this.partVao = gl.createVertexArray()!;
    this.partPosBuf = gl.createBuffer()!;
    this.partColBuf = gl.createBuffer()!;
    this.partSizeBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.partPos.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partColBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.partCol.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partSizeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.partSize.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.ambPos = new Float32Array(this.MAX_AMBIENT * 3);
    this.ambSeed = new Float32Array(this.MAX_AMBIENT);
    for (let i = 0; i < this.MAX_AMBIENT; i++) {
      this.ambPos[i * 3] = (Math.random() - 0.5) * 44;
      this.ambPos[i * 3 + 1] = Math.random() * 14;
      this.ambPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
      this.ambSeed[i] = Math.random() * Math.PI * 2;
    }

    // Load saved progress from localStorage
    try {
      this.save = deserializeSave(localStorage.getItem(SAVE_KEY));
    } catch {
      this.save = createDefaultSave();
    }
    this.arena = this.save.selectedArena;
    this.buildArenaProps(this.arena);
    this.resetScarf();
    this.syncMaxStats();

    // Pre-allocate decals
    for (let i = 0; i < 12; i++) {
      this.decals.push({ x: 0, z: 0, radius: 1, strength: 0 });
    }

    // Pre-seed projectiles & slash pools
    for (let i = 0; i < 42; i++) {
      this.projectiles.push({
        active: false, owner: 'player', kind: 'kunai',
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
        damage: 0, life: 0, maxLife: 1, radius: 0.4, hitIds: [],
      });
    }
    for (let i = 0; i < 24; i++) {
      this.slashes.push({
        active: false, x: 0, y: 0, z: 0, yaw: 0, tilt: 0, scale: 1,
        life: 0, maxLife: 0.25, color: [1, 0.2, 0.3], core: [1, 0.9, 0.9], mode: 0,
      });
    }
    for (let i = 0; i < 12; i++) {
      this.ghosts.push({
        active: false, x: 0, y: 0, z: 0, yaw: 0, life: 0, maxLife: 0.24, color: [0.6, 0.3, 1],
      });
    }

    // Keyboard & resize listeners
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => this.clearInputs();
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundBlur);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (canvas.parentElement) this.resizeObserver.observe(canvas.parentElement);
    this.handleResize();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    if (autoStart) {
      this.startRun(true);
    } else {
      document.body.dataset.state = 'title';
      this.emitHud();
    }

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private cacheUniforms() {
    const gl = this.gl;
    const loc = (p: WebGLProgram, names: string[]) => {
      const m: Record<string, WebGLUniformLocation | null> = {};
      for (const n of names) m[n] = gl.getUniformLocation(p, n);
      return m;
    };
    this.celU = loc(this.celProg, [
      'uViewProj', 'uModel', 'uColor', 'uEmissive', 'uLightDir', 'uKeyColor',
      'uShadowColor', 'uRimColor', 'uFogColor', 'uFogDensity', 'uCameraPos',
      'uFlash', 'uFlashColor', 'uTex', 'uUseTex', 'uUvScale',
    ]);
    this.outU = loc(this.outlineProg, [
      'uViewProj', 'uModel', 'uOutlineWidth', 'uCameraPos', 'uOutlineColor', 'uFogColor', 'uFogDensity',
    ]);
    this.gndU = loc(this.groundProg, [
      'uViewProj', 'uTex', 'uTint', 'uAccentColor', 'uFogColor', 'uFogDensity',
      'uCameraPos', 'uLightDir', 'uTime', 'uArenaRadius', 'uDecals[0]', 'uArenaStyle',
    ]);
    this.skyU = loc(this.skyProg, [
      'uInvViewRot', 'uZenithColor', 'uHorizonColor', 'uMoonColor', 'uMoonDir', 'uTime', 'uAspect', 'uTanHalfFov',
    ]);
    this.vfxU = loc(this.vfxProg, [
      'uViewProj', 'uModel', 'uColor', 'uCoreColor', 'uProgress', 'uMode', 'uTex',
    ]);
    this.partU = loc(this.partProg, ['uViewProj', 'uPixelScale']);
    this.shdU = loc(this.shadowProg, ['uViewProj', 'uCenter', 'uRadius', 'uAlpha']);
  }

  private handleResize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect?.width || window.innerWidth));
    const h = Math.max(240, Math.round(rect?.height || window.innerHeight));
    this.cssW = w;
    this.cssH = h;
    const targetDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.dpr = targetDpr;
    this.canvas.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(h * this.dpr));
    this.fxCanvas.width = w;
    this.fxCanvas.height = h;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  private buildArenaProps(arena: ArenaId) {
    this.props = [];
    // Iconic landmark Torii gate directly behind the spawn view framing the Blood Moon!
    this.props.push({ kind: 'torii', x: 0, y: 0, z: -20.5, yaw: 0, scale: 1.45 });
    if (arena === 'torii') {
      // Flanking lanterns lining the moonlit approach
      for (const side of [-1, 1]) {
        for (const z of [-14, -6, 6, 14]) {
          this.props.push({ kind: 'lantern', x: side * 11.5, y: 0, z, yaw: 0, scale: 1.0 });
        }
      }
      // Dense outer bamboo grove framing the horizon organically
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        if (Math.abs(Math.sin(a)) < 0.28 && Math.cos(a) < -0.5) continue; // keep moon vista clear
        const r = ARENA_RADIUS + 3.2 + (i % 4) * 2.1;
        this.props.push({
          kind: 'bamboo',
          x: Math.sin(a) * r,
          y: 0,
          z: Math.cos(a) * r,
          yaw: a,
          scale: 0.85 + (i % 5) * 0.18,
        });
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.15;
        this.props.push({ kind: 'rock', x: Math.sin(a) * 24.5, y: 0.3, z: Math.cos(a) * 24.5, yaw: a, scale: 1.8 + (i % 3) * 0.9 });
      }
    } else if (arena === 'castle') {
      // Burning castle roof beams & corner dragon posts
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        this.props.push({ kind: 'pillar', x: Math.sin(a) * 22.8, y: 0, z: Math.cos(a) * 22.8, yaw: a, scale: 1.25 });
        this.props.push({ kind: 'lantern', x: Math.sin(a) * 18.2, y: 0, z: Math.cos(a) * 18.2, yaw: a, scale: 1.15 });
      }
      this.props.push({ kind: 'roofBeam', x: 0, y: 0, z: 23, yaw: 0, scale: 1.3 });
    } else {
      // Floating shrine jade monoliths & hovering rocks
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) < -0.5) continue;
        this.props.push({ kind: 'pillar', x: Math.sin(a) * 23, y: 0, z: Math.cos(a) * 23, yaw: a, scale: 1.1 + (i % 3) * 0.25 });
        this.props.push({ kind: 'rock', x: Math.sin(a + 0.3) * 28.5, y: 2.5 + (i % 4) * 1.4, z: Math.cos(a + 0.3) * 28.5, yaw: a, scale: 2.4 });
      }
    }
  }

  private syncMaxStats() {
    const s = getPlayerStats(this.save);
    this.maxHp = s.maxHp;
    this.maxChakra = s.maxChakra;
  }

  private persistSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // ignore storage quota errors
    }
  }

  public applySave(next: SaveData) {
    this.save = next;
    this.persistSave();
    this.syncMaxStats();
    this.hp = Math.min(this.maxHp, this.hp + 20);
    this.ghostHp = this.hp;
    this.chakra = Math.min(this.maxChakra, this.chakra + 20);
    if (this.mode === 'title' && this.arena !== next.selectedArena) {
      this.arena = next.selectedArena;
      this.buildArenaProps(this.arena);
    }
    this.emitHud();
  }

  public setArena(arena: ArenaId) {
    this.arena = arena;
    this.save = { ...this.save, selectedArena: arena };
    this.persistSave();
    this.buildArenaProps(arena);
    this.emitHud();
  }

  public startRun(skipIntro = false) {
    this.audio.unlock();
    this.clearInputs();
    this.syncMaxStats();
    this.arena = this.save.selectedArena;
    this.buildArenaProps(this.arena);

    this.px = 0; this.py = 0; this.pz = 6.5;
    this.pvx = 0; this.pvy = 0; this.pvz = 0;
    this.pYaw = Math.PI;
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.chakra = this.maxChakra;
    this.wave = 1;
    this.score = 0;
    this.stylePoints = 0;
    this.styleRank = 'D';
    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboIndex = 0;
    this.runKills = 0;
    this.runMaxCombo = 0;
    this.runParries = 0;
    this.runSoulsEarned = 0;
    this.activeAttack = null;
    this.atkTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.counterWindow = 0;
    this.grappleTimer = 0;
    this.targetLockId = null;
    this.manualLockEnabled = false;
    this.waveClearTimer = 0;
    this.waveClearReward = null;
    this.jutsuCd = { fire: 0, lightning: 0, wind: 0, clone: 0 };
    this.clones.forEach((c) => { c.active = false; });
    this.enemies = [];
    this.popups = [];
    this.decals.forEach((d) => { d.strength = 0; });
    this.projectiles.forEach((p) => { p.active = false; });
    this.slashes.forEach((s) => { s.active = false; });
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.resetScarf();

    if (skipIntro) {
      this.mode = 'playing';
      document.body.dataset.state = 'playing';
      this.spawnWave(1);
    } else {
      this.mode = 'intro';
      this.introTimer = 0;
      document.body.dataset.state = 'playing';
      this.audio.playHorn(false);
    }
    this.audio.setCombatState(true, 'D', false);
    this.emitHud();
  }

  public skipIntro() {
    if (this.mode !== 'intro') return;
    this.mode = 'playing';
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.spawnWave(1);
    this.emitHud();
  }

  public setPaused(p: boolean) {
    if (this.mode !== 'playing' && this.mode !== 'paused') return;
    this.mode = p ? 'paused' : 'playing';
    document.body.dataset.state = this.mode;
    this.audio.setCombatState(!p, this.styleRank, this.hasBoss());
    if (p) this.clearInputs();
    this.emitHud();
  }

  public returnToTitle() {
    this.mode = 'title';
    document.body.dataset.state = 'title';
    this.audio.setCombatState(false, 'D', false);
    this.clearInputs();
    this.enemies = [];
    this.px = 0; this.py = 0; this.pz = 2.0; this.pYaw = Math.PI;
    this.resetScarf();
    this.emitHud();
  }

  public toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  private clearInputs() {
    this.keys.clear();
    this.moveX = 0;
    this.moveZ = 0;
    this.isChargingAttack = false;
    this.attackCharge = 0;
    this.isChargingKunai = false;
    this.kunaiCharge = 0;
  }

  private resetScarf() {
    for (let i = 0; i < 6; i++) {
      this.scarfX[i] = this.px;
      this.scarfY[i] = this.py + 1.45;
      this.scarfZ[i] = this.pz + i * 0.22;
    }
  }

  private hasBoss(): boolean {
    return this.enemies.some((e) => e.alive && e.kind === 'shogun');
  }

  private showBanner(text: string, dur = 2.1) {
    this.bannerText = text;
    this.bannerTimer = dur;
    this.bannerId++;
  }

  private spawnWave(waveNum: number) {
    this.wave = waveNum;
    const plan = buildWavePlan(waveNum);
    if (waveNum > 1 && plan.arena !== this.arena && (waveNum - 1) % 5 === 0) {
      this.arena = plan.arena;
      this.buildArenaProps(this.arena);
    }
    this.enemies = [];
    const total = plan.enemies.length;
    for (let i = 0; i < total; i++) {
      const kind = plan.enemies[i];
      const spec = ENEMY_ARCHETYPES[kind];
      const angle = ((i / total) * Math.PI * 1.4) - Math.PI * 0.7;
      const dist = kind === 'shogun' ? 14.5 : 9.5 + (i % 3) * 2.5;
      const sx = Math.sin(angle) * dist;
      const sz = -Math.cos(angle) * dist;
      const hpScale = 1 + (waveNum - 1) * 0.14;
      const maxHp = Math.round(spec.maxHp * hpScale);
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        x: sx, y: 0, z: sz,
        vx: 0, vy: 0, vz: 0,
        yaw: Math.atan2(this.px - sx, this.pz - sz),
        hp: maxHp,
        maxHp,
        alive: true,
        dyingTimer: 0,
        hitFlash: 0,
        burnTimer: 0,
        burnTick: 0,
        armorBreakTimer: 0,
        staggerLeft: spec.armor,
        staggerTimer: 0,
        attackCooldown: 0.7 + Math.random() * 0.9,
        state: 'approach',
        stateTimer: 0,
        hasDealtHit: false,
        strafeSign: i % 2 === 0 ? 1 : -1,
        walkPhase: Math.random() * 6.28,
        phase: 1,
        squash: 1,
        hasToken: false,
        atkVariant: 0,
        chargeDirX: 0,
        chargeDirZ: 1,
        telegraphSounded: false,
        airJuggleTime: 0,
      });
    }
    if (plan.isBossWave) {
      this.audio.playHorn(true);
      this.showBanner(`WAVE ${waveNum} · DEMON SHOGUN`, 2.6);
      this.spawnVfxRing(0, -14.5, 4.2, [1, 0.15, 0.25], [1, 0.85, 0.6], 0.7);
    } else {
      this.audio.playHorn(false);
      this.showBanner(`WAVE ${waveNum}`, 1.7);
    }
    this.audio.setCombatState(true, this.styleRank, plan.isBossWave);
  }

  // ===== PUBLIC CONTROLS (wired to Multi-Touch HUD & Keyboard) =====
  public setJoystick(x: number, z: number) {
    this.moveX = Math.max(-1, Math.min(1, x));
    this.moveZ = Math.max(-1, Math.min(1, z));
  }

  public addCameraDelta(dx: number, dy: number) {
    this.camYaw -= dx * 0.0055;
    this.camPitch = Math.max(0.12, Math.min(0.68, this.camPitch + dy * 0.0038));
  }

  public toggleTargetLock() {
    this.audio.unlock();
    if (!this.manualLockEnabled) {
      const target = softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 26, null);
      if (target) {
        this.manualLockEnabled = true;
        this.targetLockId = target.id;
        vibrate(14);
      }
    } else {
      // Cycle to next alive enemy, or disable if only one
      const alive = this.enemies.filter((e) => e.alive);
      if (alive.length <= 1) {
        this.manualLockEnabled = false;
        this.targetLockId = null;
      } else {
        const idx = alive.findIndex((e) => e.id === this.targetLockId);
        const next = alive[(idx + 1) % alive.length];
        if (idx === alive.length - 1) {
          this.manualLockEnabled = false;
          this.targetLockId = null;
        } else {
          this.targetLockId = next.id;
        }
      }
      vibrate(12);
    }
  }

  public katanaDown() {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    this.isChargingAttack = true;
    this.attackCharge = 0;
  }

  public katanaUp() {
    if (this.mode !== 'playing') return;
    const held = this.attackCharge;
    this.isChargingAttack = false;
    this.attackCharge = 0;
    if (held >= 0.25) {
      this.triggerAttackSpec(IAIJUTSU_LAUNCHER, true);
    } else {
      this.atkBuffer = 0.14;
    }
  }

  public triggerDash() {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    this.dashBuffer = 0.14;
  }

  public triggerJump() {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    this.jumpBuffer = 0.14;
  }

  public triggerParry() {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    if (this.parryCooldown > 0) return;
    this.parryTimer = 0.34;
    this.parryCooldown = 0.72;
    this.activeAttack = null;
    this.spawnVfxRing(this.px, this.pz, 1.9, [1.0, 0.86, 0.3], [1, 1, 1], 0.26);
    vibrate(18);
  }

  public kunaiDown() {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    this.isChargingKunai = true;
    this.kunaiCharge = 0;
  }

  public kunaiUp() {
    if (this.mode !== 'playing') return;
    const held = this.kunaiCharge;
    this.isChargingKunai = false;
    this.kunaiCharge = 0;
    if (held >= 0.22) {
      this.triggerGrapple();
    } else {
      this.fireKunaiBarrage();
    }
  }

  public triggerJutsu(id: JutsuId) {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    const spec = JUTSU_SPECS[id];
    if (this.jutsuCd[id] > 0 || this.chakra < spec.cost) return;

    this.chakra -= spec.cost;
    this.jutsuCd[id] = spec.cooldown;
    const stats = getPlayerStats(this.save);
    const target = softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 20, this.targetLockId);
    if (target) this.pYaw = Math.atan2(target.x - this.px, target.z - this.pz);

    this.addStyle(stylePointsForEvent('jutsu'));
    vibrate([22, 18, 30]);

    if (id === 'fire') {
      this.audio.playFire();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
      this.speedLinesAlpha = 0.7;
      this.speedLinesColor = '#ff6a2b';
      this.spawnSlash(this.px, this.py + 1.25, this.pz, this.pYaw, 0, 10.5, [1.0, 0.3, 0.08], [1.0, 0.92, 0.4], 3, 0.55);
      this.addDecal(this.px + Math.sin(this.pYaw) * 4.5, this.pz + Math.cos(this.pYaw) * 4.5, 4.4);
      this.spawnParticles(this.px + Math.sin(this.pYaw) * 2, this.py + 1.2, this.pz + Math.cos(this.pYaw) * 2, 42, [1, 0.45, 0.1], 11, 0.55, 0.28);
      // Damage all enemies in 70-degree cone up to 11.5m
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.x - this.px, dz = e.z - this.pz;
        const dist = Math.hypot(dx, dz);
        if (dist <= 11.5) {
          const ang = Math.atan2(dx, dz);
          if (Math.abs(angleDiff(this.pYaw, ang)) <= 0.78 || dist < 2.2) {
            const { damage, isCrit } = computeDamage({
              baseDamage: stats.baseDamage,
              attackMult: spec.damageMult,
              elementMult: stats.elementMult,
              element: 'fire',
              styleRank: this.styleRank,
              isJutsu: true,
              armorBroken: e.armorBreakTimer > 0,
            });
            e.burnTimer = 4.0;
            this.damageEnemy(e, damage, isCrit, 6.5, 2.2, '#ff6d32');
          }
        }
      }
      this.hitstop = Math.max(this.hitstop, 0.055);
    } else if (id === 'lightning') {
      this.audio.playThunder();
      this.thunderFlashTimer = 0.28;
      this.speedLinesAlpha = 0.95;
      this.speedLinesColor = '#5ce1ff';
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.7);
      this.flashFrameTimer = 0.07;
      this.flashFrameColor = 'rgba(130, 235, 255, 0.35)';
      const startX = this.px, startZ = this.pz;
      const dist = target ? Math.min(12.5, Math.hypot(target.x - startX, target.z - startZ) + 2.2) : 11;
      const dx = Math.sin(this.pYaw), dz = Math.cos(this.pYaw);
      for (let i = 0; i < 6; i++) {
        this.spawnGhost(startX + dx * (dist * i / 6), this.py, startZ + dz * (dist * i / 6), [0.3, 0.9, 1]);
      }
      const next = clampToArena(startX + dx * dist, startZ + dz * dist);
      this.px = next.x; this.pz = next.z;
      this.invulnTimer = 0.45;
      this.addDecal(this.px, this.pz, 3.2);
      this.spawnSlash(startX + dx * dist * 0.5, this.py + 1.2, startZ + dz * dist * 0.5, this.pYaw, 0.1, dist * 0.6, [0.22, 0.86, 1], [1, 1, 1], 0, 0.36);
      this.spawnVfxRing(this.px, this.pz, 4.2, [0.3, 0.9, 1], [1, 1, 1], 0.34);
      this.spawnParticles(this.px, this.py + 1.3, this.pz, 38, [0.4, 0.95, 1], 14, 0.45, 0.24);
      // Hit every enemy near the blink line & break armor
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ex = e.x - startX, ez = e.z - startZ;
        const proj = ex * dx + ez * dz;
        const perp = Math.abs(ex * -dz + ez * dx);
        if (proj >= -1.2 && proj <= dist + 2.4 && perp <= 3.1) {
          e.armorBreakTimer = 6.0;
          e.staggerLeft = 0;
          const { damage } = computeDamage({
            baseDamage: stats.baseDamage,
            attackMult: spec.damageMult,
            elementMult: stats.elementMult,
            element: 'lightning',
            styleRank: this.styleRank,
            isJutsu: true,
            armorBroken: true,
          });
          this.damageEnemy(e, damage, true, 5.0, 5.2, '#5ce1ff');
        }
      }
      this.hitstop = Math.max(this.hitstop, 0.075);
    } else if (id === 'wind') {
      this.audio.playWind();
      this.speedLinesAlpha = 0.45;
      this.speedLinesColor = '#66f7b0';
      const spread = [-0.26, 0, 0.26];
      const { damage } = computeDamage({
        baseDamage: stats.baseDamage,
        attackMult: spec.damageMult,
        elementMult: stats.elementMult,
        element: 'wind',
        styleRank: this.styleRank,
        isJutsu: true,
      });
      for (const off of spread) {
        const ang = this.pYaw + off;
        this.spawnProjectile('player', 'wind', this.px + Math.sin(ang) * 1.1, this.py + 1.25, this.pz + Math.cos(ang) * 1.1, Math.sin(ang) * 23, 0, Math.cos(ang) * 23, ang, damage, 1.35, 1.85);
      }
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
    } else if (id === 'clone') {
      this.audio.playClone();
      for (let i = 0; i < this.clones.length; i++) {
        const c = this.clones[i];
        c.active = true;
        c.life = 14.0;
        const a = this.pYaw + c.offsetAng;
        const cp = clampToArena(this.px + Math.sin(a) * 2.2, this.pz + Math.cos(a) * 2.2);
        c.x = cp.x; c.y = 0; c.z = cp.z;
        c.yaw = this.pYaw;
        this.spawnParticles(c.x, 1.1, c.z, 22, [0.7, 0.45, 1], 7, 0.48, 0.26);
        this.spawnVfxRing(c.x, c.z, 2.2, [0.7, 0.45, 1], [1, 1, 1], 0.35);
      }
    }
  }

  private fireKunaiBarrage() {
    const target = softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 24, this.targetLockId);
    if (target) this.pYaw = Math.atan2(target.x - this.px, target.z - this.pz);
    this.audio.playKunai();
    const stats = getPlayerStats(this.save);
    const dmg = Math.max(8, Math.round(stats.baseDamage * 0.52));
    for (let i = -1; i <= 1; i++) {
      const ang = this.pYaw + i * 0.14;
      const vy = target ? ((target.y + 1.1 - (this.py + 1.35)) / Math.max(0.2, Math.hypot(target.x - this.px, target.z - this.pz) / 28)) : 0;
      this.spawnProjectile('player', 'kunai', this.px + Math.sin(ang) * 0.9, this.py + 1.35, this.pz + Math.cos(ang) * 0.9, Math.sin(ang) * 28, vy, Math.cos(ang) * 28, ang, dmg, 1.1, 0.55);
    }
    this.spawnParticles(this.px + Math.sin(this.pYaw) * 1.1, this.py + 1.35, this.pz + Math.cos(this.pYaw) * 1.1, 8, [0.95, 0.9, 1], 5, 0.22, 0.12);
    vibrate(10);
  }

  private triggerGrapple() {
    const target = softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 25, this.targetLockId);
    if (!target) {
      this.fireKunaiBarrage();
      return;
    }
    this.grappleTimer = 0.26;
    this.grappleTargetId = target.id;
    this.invulnTimer = 0.34;
    this.speedLinesAlpha = 0.6;
    this.speedLinesColor = '#ffd166';
    this.audio.playDash();
    vibrate(20);
  }

  private triggerAttackSpec(spec: AttackStepSpec, isSpecial = false) {
    // Auto soft-lock face & magnet-step toward nearest enemy
    const target = softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 8.8, this.targetLockId);
    if (target) {
      this.pYaw = Math.atan2(target.x - this.px, target.z - this.pz);
      const dist = Math.hypot(target.x - this.px, target.z - this.pz);
      if (dist > 1.8 && dist < 7.5 && !spec.isHelmBreaker) {
        const pull = Math.min(dist - 1.65, 2.6);
        const np = clampToArena(this.px + Math.sin(this.pYaw) * pull, this.pz + Math.cos(this.pYaw) * pull);
        this.px = np.x; this.pz = np.z;
      }
    }

    this.activeAttack = spec;
    this.atkTimer = 0;
    this.atkHitIds.clear();
    this.comboTimer = 0.72;
    this.squash = spec.isLauncher ? 1.24 : 0.9;
    this.audio.playSlash(this.comboIndex, isSpecial || Boolean(spec.isHelmBreaker) || spec.damageMult >= 1.6);

    const elemCol = hexToRgb(ELEMENT_INFO[this.save.selectedElement].color);
    const slashCol: [number, number, number] = isSpecial ? [1.0, 0.25, 0.35] : elemCol;
    const reach = spec.reach * getPlayerStats(this.save).reachMult;
    this.spawnSlash(
      this.px,
      this.py + 1.15,
      this.pz,
      this.pYaw + spec.swingDir,
      spec.swingTilt,
      reach * 0.78,
      slashCol,
      [1, 0.98, 0.94],
      0,
      spec.windup + spec.active + 0.08,
    );

    // Shadow clones mirror player slashes!
    for (const c of this.clones) {
      if (!c.active) continue;
      const ct = softLockSelect(this.enemies, c.x, c.z, c.yaw, 9, null);
      if (ct) c.yaw = Math.atan2(ct.x - c.x, ct.z - c.z);
      c.swingTimer = 0.24;
      c.swingYaw = c.yaw;
      this.spawnSlash(c.x, c.y + 1.15, c.z, c.yaw, spec.swingTilt * 0.85, reach * 0.62, [0.65, 0.4, 1], [1, 1, 1], 0, 0.22);
      if (ct && Math.hypot(ct.x - c.x, ct.z - c.z) <= reach * 1.05) {
        const stats = getPlayerStats(this.save);
        const dmg = Math.round(stats.baseDamage * spec.damageMult * 0.55);
        this.damageEnemy(ct, dmg, false, 2.0, spec.launchY * 0.4, '#c09bff');
      }
    }

    if (spec.isLauncher) {
      this.pvy = 10.6;
      this.jumpsUsed = 1;
      this.speedLinesAlpha = 0.65;
      this.speedLinesColor = '#ff385c';
    } else if (spec.isHelmBreaker) {
      this.pvy = -18.5;
      this.speedLinesAlpha = 0.75;
      this.speedLinesColor = '#ff8833';
    } else if (this.py > 0.2) {
      this.pvy = Math.max(this.pvy, spec.launchY * 0.75);
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    isCrit: boolean,
    knockback: number,
    launchY: number,
    popupColor: string,
  ) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitFlash = 0.14;
    e.squash = 0.78;
    const dx = e.x - this.px, dz = e.z - this.pz;
    const d = Math.hypot(dx, dz) || 1;
    const kbScale = e.kind === 'shogun' ? 0.22 : e.kind === 'oni' ? 0.45 : 1.0;
    e.vx += (dx / d) * knockback * kbScale;
    e.vz += (dz / d) * knockback * kbScale;
    if (launchY > 0 && e.kind !== 'shogun') {
      e.vy = Math.max(e.vy, launchY * (e.kind === 'oni' ? 0.48 : 0.92));
      e.airJuggleTime = 0.55;
    }

    e.staggerLeft -= isCrit ? 2 : 1;
    if (e.staggerLeft <= 0 && e.state !== 'ko') {
      e.staggerLeft = ENEMY_ARCHETYPES[e.kind].armor;
      e.staggerTimer = e.kind === 'shogun' ? 0.22 : 0.4;
      if (e.state === 'telegraph' || e.state === 'attack') {
        e.state = 'recover';
        e.stateTimer = 0.35;
        e.hasToken = false;
      }
    }

    this.comboCount++;
    this.runMaxCombo = Math.max(this.runMaxCombo, this.comboCount);
    this.comboTimer = 3.2;
    this.addStyle(stylePointsForEvent(this.py > 0.35 ? 'air' : 'hit'));
    this.score += Math.round(dmg * (1 + this.comboCount * 0.04));

    const stackOffset = this.popups.filter((p) => Math.hypot(p.x - e.x, p.z - e.z) < 1.8).length * 0.52;
    this.popups.push({
      id: this.nextPopupId++,
      x: e.x + (Math.random() - 0.5) * 0.9,
      y: e.y + ENEMY_ARCHETYPES[e.kind].height + 0.3 + stackOffset,
      z: e.z,
      text: isCrit ? `${dmg}!` : `${dmg}`,
      color: isCrit ? '#ffe169' : popupColor,
      isCrit,
      life: 0,
      maxLife: 0.72,
    });
    if (this.popups.length > 18) this.popups.shift();

    this.spawnParticles(e.x, e.y + 1.1, e.z, isCrit ? 20 : 11, hexToRgb(isCrit ? '#ffd166' : popupColor), isCrit ? 11 : 7, 0.38, 0.2);
    this.audio.playHit(isCrit);
    vibrate(isCrit ? [18, 12, 24] : 12);

    if (e.kind === 'shogun') {
      const nextPhase = shogunPhase(Math.max(0, e.hp) / e.maxHp);
      if (nextPhase > e.phase) {
        e.phase = nextPhase;
        this.showBanner(`SHOGUN PHASE ${nextPhase}`, 1.8);
        this.audio.playHorn(true);
        this.spawnVfxRing(e.x, e.z, 6.2, nextPhase === 2 ? [0.68, 0.22, 1] : [1, 0.9, 0.5], [1, 1, 1], 0.55);
        this.shakeTrauma = 0.85;
      }
    }

    if (e.hp <= 0) {
      e.alive = false;
      e.hasToken = false;
      e.state = 'ko';
      e.dyingTimer = 0.45;
      e.vy = Math.max(e.vy, 5.5);
      const spec = ENEMY_ARCHETYPES[e.kind];
      this.runKills++;
      this.score += spec.score;
      const soulsGain = spec.souls + Math.floor(this.wave * 2.5);
      this.runSoulsEarned += soulsGain;
      this.save = { ...this.save, souls: this.save.souls + soulsGain };
      this.addStyle(stylePointsForEvent('kill'));
      this.spawnParticles(e.x, e.y + 1.2, e.z, 28, [1, 0.25, 0.35], 12, 0.6, 0.28);
      this.spawnVfxRing(e.x, e.z, 2.8, [1, 0.28, 0.38], [1, 0.9, 0.8], 0.38);
      this.hitstop = Math.max(this.hitstop, e.kind === 'shogun' ? 0.12 : 0.048);
      this.flashFrameTimer = e.kind === 'shogun' ? 0.12 : 0.035;
      this.flashFrameColor = e.kind === 'shogun' ? 'rgba(255,255,255,0.65)' : 'rgba(255,60,80,0.22)';
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (e.kind === 'shogun' ? 1.0 : 0.4));
    }
  }

  private damagePlayer(dmg: number, attacker: EnemyEntity | null) {
    if (this.invulnTimer > 0 || this.dashTimer > 0 || this.mode !== 'playing') return;

    // TIMED PARRY / DEFLECT CHECK!
    if (isParryWindowOpen(this.parryTimer)) {
      this.parryTimer = 0;
      this.parryCooldown = 0.15;
      this.counterWindow = 1.6;
      this.invulnTimer = 0.55;
      this.hitstop = 0.095;
      this.slowMoTimer = 0.45;
      this.flashFrameTimer = 0.08;
      this.flashFrameColor = 'rgba(255, 225, 110, 0.45)';
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.68);
      this.speedLinesAlpha = 0.9;
      this.speedLinesColor = '#ffe066';
      this.chakra = Math.min(this.maxChakra, this.chakra + 22);
      this.runParries++;
      this.addStyle(stylePointsForEvent('parry'));
      this.audio.playParry();
      this.spawnVfxRing(this.px, this.pz, 3.6, [1, 0.85, 0.25], [1, 1, 1], 0.42);
      this.spawnParticles(this.px, this.py + 1.3, this.pz, 34, [1, 0.88, 0.3], 13, 0.46, 0.25);
      vibrate([30, 15, 45]);
      if (attacker) {
        attacker.staggerTimer = 1.6;
        attacker.armorBreakTimer = 4.0;
        attacker.state = 'recover';
        attacker.stateTimer = 1.2;
        attacker.hasToken = false;
        // Instant lethal parry counter-slash
        this.pYaw = Math.atan2(attacker.x - this.px, attacker.z - this.pz);
      }
      this.triggerAttackSpec(PARRY_COUNTER, true);
      return;
    }

    this.hp = Math.max(0, this.hp - dmg);
    this.pHitFlash = 0.2;
    this.invulnTimer = 0.5;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.58);
    this.flashFrameTimer = 0.07;
    this.flashFrameColor = 'rgba(255, 24, 52, 0.42)';
    this.addStyle(stylePointsForEvent('hurt'));
    this.comboCount = 0;
    this.audio.playHurt();
    vibrate([45, 20, 45]);

    if (this.hp <= 0) {
      this.save = {
        ...this.save,
        bestWave: Math.max(this.save.bestWave, this.wave),
        bestScore: Math.max(this.save.bestScore, this.score),
      };
      this.persistSave();
      this.mode = 'gameover';
      document.body.dataset.state = 'gameover';
      this.audio.setCombatState(false, 'D', false);
      this.clearInputs();
      this.emitHud();
    }
  }

  private addStyle(delta: number) {
    this.stylePoints = Math.max(0, Math.min(1200, this.stylePoints + delta));
    const nextRank = styleRankFromPoints(this.stylePoints);
    if (nextRank !== this.styleRank) {
      this.styleRank = nextRank;
      this.audio.setCombatState(this.mode === 'playing', this.styleRank, this.hasBoss());
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    const code = e.code;
    if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startRun(false);
      return;
    }
    if (this.mode === 'intro' && (code === 'Space' || code === 'Enter' || code === 'Escape')) {
      e.preventDefault();
      this.skipIntro();
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'playing') this.setPaused(true);
      else if (this.mode === 'paused') this.setPaused(false);
      return;
    }
    if (this.mode !== 'playing') return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(code);

    if (code === 'KeyJ') this.katanaDown();
    else if (code === 'KeyK') this.triggerParry();
    else if (code === 'KeyL' || code === 'ShiftLeft' || code === 'ShiftRight') this.triggerDash();
    else if (code === 'Space') this.triggerJump();
    else if (code === 'KeyU') this.kunaiDown();
    else if (code === 'Digit1') this.triggerJutsu('fire');
    else if (code === 'Digit2') this.triggerJutsu('lightning');
    else if (code === 'Digit3') this.triggerJutsu('wind');
    else if (code === 'Digit4') this.triggerJutsu('clone');
    else if (code === 'Tab') this.toggleTargetLock();
  }

  private handleKeyUp(e: KeyboardEvent) {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'KeyJ') this.katanaUp();
    else if (code === 'KeyU') this.kunaiUp();
  }

  // ===== SPAWN HELPERS =====
  private spawnParticles(
    x: number, y: number, z: number,
    count: number,
    col: [number, number, number],
    speed: number,
    life: number,
    size: number,
  ) {
    const actualCount = this.isSoftwareGl ? Math.ceil(count * 0.55) : count;
    for (let i = 0; i < actualCount; i++) {
      const idx = this.partCursor;
      this.partCursor = (this.partCursor + 1) % this.MAX_PARTICLES;
      const i3 = idx * 3, i4 = idx * 4;
      this.partPos[i3] = x + (Math.random() - 0.5) * 0.35;
      this.partPos[i3 + 1] = y + (Math.random() - 0.5) * 0.35;
      this.partPos[i3 + 2] = z + (Math.random() - 0.5) * 0.35;
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * Math.PI * 0.65;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.partVel[i3] = Math.cos(a) * Math.cos(elev) * spd;
      this.partVel[i3 + 1] = Math.sin(elev) * spd + speed * 0.25;
      this.partVel[i3 + 2] = Math.sin(a) * Math.cos(elev) * spd;
      this.partCol[i4] = col[0];
      this.partCol[i4 + 1] = col[1];
      this.partCol[i4 + 2] = col[2];
      this.partCol[i4 + 3] = 1.0;
      this.partSize[idx] = size * (0.7 + Math.random() * 0.65);
      this.partLife[idx] = life * (0.6 + Math.random() * 0.55);
      this.partMaxLife[idx] = this.partLife[idx];
    }
  }

  private spawnSlash(
    x: number, y: number, z: number,
    yaw: number, tilt: number, scale: number,
    color: [number, number, number], core: [number, number, number],
    mode: number, life: number,
  ) {
    const s = this.slashes.find((v) => !v.active) || this.slashes[0];
    s.active = true;
    s.x = x; s.y = y; s.z = z;
    s.yaw = yaw; s.tilt = tilt; s.scale = scale;
    s.color = color; s.core = core;
    s.mode = mode; s.life = 0; s.maxLife = life;
  }

  private spawnVfxRing(x: number, z: number, scale: number, color: [number, number, number], core: [number, number, number], life: number) {
    this.spawnSlash(x, 0.08, z, 0, 0, scale, color, core, 1, life);
  }

  private spawnGhost(x: number, y: number, z: number, color: [number, number, number]) {
    const g = this.ghosts.find((v) => !v.active) || this.ghosts[0];
    g.active = true;
    g.x = x; g.y = y; g.z = z;
    g.yaw = this.pYaw;
    g.life = 0; g.maxLife = 0.25;
    g.color = color;
  }

  private spawnProjectile(
    owner: 'player' | 'enemy',
    kind: 'kunai' | 'wind' | 'enemyOrb',
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    yaw: number, damage: number, maxLife: number, radius: number,
  ) {
    const p = this.projectiles.find((v) => !v.active) || this.projectiles[0];
    p.active = true;
    p.owner = owner; p.kind = kind;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.yaw = yaw; p.damage = damage;
    p.life = 0; p.maxLife = maxLife;
    p.radius = radius;
    p.hitIds.length = 0;
  }

  private addDecal(x: number, z: number, radius: number) {
    const d = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    d.x = x; d.z = z; d.radius = radius; d.strength = 1.0;
  }

  // ===== MAIN LOOP =====
  private loop = (ts: number) => {
    if (this.disposed) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.time += rawDt;

    // Dynamic DPR throttling on mobile GPUs to hold steady 60 FPS
    if (!this.isSoftwareGl) {
      this.frameTimes.push(rawDt);
      if (this.frameTimes.length > 45) {
        const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
        this.frameTimes.length = 0;
        const maxDpr = Math.min(window.devicePixelRatio || 1, 1.75);
        if (avg > 0.022 && this.dpr > 1.0) {
          this.dpr = Math.max(1.0, this.dpr - 0.15);
          this.canvas.width = Math.round(this.cssW * this.dpr);
          this.canvas.height = Math.round(this.cssH * this.dpr);
          this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        } else if (avg < 0.0155 && this.dpr < maxDpr) {
          this.dpr = Math.min(maxDpr, this.dpr + 0.1);
          this.canvas.width = Math.round(this.cssW * this.dpr);
          this.canvas.height = Math.round(this.cssH * this.dpr);
          this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        }
      }
    }

    // Real-time FX timers tick even during hitstop freeze!
    this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 2.1);
    this.flashFrameTimer = Math.max(0, this.flashFrameTimer - rawDt);
    this.speedLinesAlpha = Math.max(0, this.speedLinesAlpha - rawDt * 2.2);
    this.thunderFlashTimer = Math.max(0, this.thunderFlashTimer - rawDt);
    this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
    if (this.bannerTimer <= 0) this.bannerText = null;

    if (this.mode === 'playing') {
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - rawDt);
      } else {
        const tsScale = this.slowMoTimer > 0 ? 0.35 : 1.0;
        this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
        this.updateSimulation(rawDt * tsScale);
      }
    } else if (this.mode === 'intro') {
      this.introTimer += rawDt;
      if (this.introTimer >= this.INTRO_DURATION) {
        this.skipIntro();
      }
      this.updateScarf(rawDt);
      this.updateParticles(rawDt);
    } else if (this.mode === 'title') {
      this.updateScarf(rawDt);
      this.updateParticles(rawDt);
    }

    this.updateCamera(rawDt);
    this.render();
    this.renderOverlayFx();

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateSimulation(dt: number) {
    this.simTime += dt;
    const stats = getPlayerStats(this.save);

    // Cooldowns & regen
    this.chakra = Math.min(this.maxChakra, this.chakra + stats.chakraRegen * dt);
    this.ghostHp += (this.hp - this.ghostHp) * Math.min(1, dt * 4.5);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.counterWindow = Math.max(0, this.counterWindow - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.pHitFlash = Math.max(0, this.pHitFlash - dt);
    this.atkBuffer = Math.max(0, this.atkBuffer - dt);
    this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.squash += (1 - this.squash) * (1 - Math.exp(-14 * dt));
    this.fovKick += (0 - this.fovKick) * (1 - Math.exp(-8 * dt));
    for (const k of ['fire', 'lightning', 'wind', 'clone'] as JutsuId[]) {
      this.jutsuCd[k] = Math.max(0, this.jutsuCd[k] - dt);
    }

    if (this.isChargingAttack) this.attackCharge += dt;
    if (this.isChargingKunai) this.kunaiCharge += dt;

    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) {
      this.comboCount = 0;
      this.comboIndex = 0;
    }
    this.stylePoints = decayStylePoints(this.stylePoints, dt);
    this.styleRank = styleRankFromPoints(this.stylePoints);

    // Combined keyboard + virtual joystick movement
    let ix = this.moveX;
    let iz = this.moveZ;
    if (this.keys.has('KeyA')) ix -= 1;
    if (this.keys.has('KeyD')) ix += 1;
    if (this.keys.has('KeyW')) iz -= 1;
    if (this.keys.has('KeyS')) iz += 1;
    if (this.keys.has('ArrowLeft')) this.camYaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) this.camYaw -= 2.2 * dt;
    const im = Math.hypot(ix, iz);
    if (im > 1) { ix /= im; iz /= im; }

    // Input buffers -> execute actions
    if (this.dashBuffer > 0 && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      this.dashBuffer = 0;
      const d = computeEightWayDashDir(ix, iz, this.camYaw, this.pYaw);
      this.dashDirX = d.dx;
      this.dashDirZ = d.dz;
      this.pYaw = Math.atan2(d.dx, d.dz);
      this.dashTimer = 0.2;
      this.dashCooldown = 0.42;
      this.invulnTimer = 0.28;
      this.activeAttack = null;
      this.speedLinesAlpha = 0.55;
      this.speedLinesColor = '#ffffff';
      this.fovKick = 0.08;
      this.audio.playDash();
      this.spawnGhost(this.px, this.py, this.pz, [0.95, 0.25, 0.4]);
      vibrate(14);
    }

    if (this.jumpBuffer > 0 && (this.py <= 0.02 || this.coyoteTimer > 0 || this.jumpsUsed < 2)) {
      this.jumpBuffer = 0;
      this.pvy = this.jumpsUsed === 0 ? 11.4 : 10.6;
      this.jumpsUsed++;
      this.coyoteTimer = 0;
      this.squash = 1.24;
      this.spawnParticles(this.px, this.py + 0.1, this.pz, 10, [0.9, 0.85, 0.95], 4.5, 0.3, 0.18);
      if (this.jumpsUsed === 2) {
        this.spawnVfxRing(this.px, this.pz, 1.5, [1, 1, 1], [1, 1, 1], 0.25);
      }
      this.audio.playDash();
    }

    // Combo trigger
    const canCancelAtk = !this.activeAttack || this.atkTimer >= this.activeAttack.windup + this.activeAttack.active + 0.04;
    if (this.atkBuffer > 0 && canCancelAtk && this.dashTimer <= 0 && this.grappleTimer <= 0) {
      this.atkBuffer = 0;
      const isAir = this.py > 0.35;
      const list = isAir ? AERIAL_COMBO : GROUND_COMBO;
      const nextIdx = nextComboStep(this.comboIndex, this.comboCount, isAir);
      this.comboIndex = nextIdx;
      this.triggerAttackSpec(this.counterWindow > 0 ? PARRY_COUNTER : list[nextIdx], this.counterWindow > 0);
      this.counterWindow = 0;
    }

    // Movement integration
    if (this.grappleTimer > 0) {
      this.grappleTimer -= dt;
      const tgt = this.enemies.find((e) => e.id === this.grappleTargetId && e.alive);
      if (tgt) {
        const dx = tgt.x - this.px, dz = tgt.z - this.pz;
        const d = Math.hypot(dx, dz) || 1;
        this.pYaw = Math.atan2(dx, dz);
        this.px += (dx / d) * 34 * dt;
        this.pz += (dz / d) * 34 * dt;
        this.py += (tgt.y - this.py) * Math.min(1, dt * 10);
        if (Math.random() > 0.35) this.spawnGhost(this.px, this.py, this.pz, [1, 0.85, 0.3]);
        if (d < 2.2) {
          this.grappleTimer = 0;
          this.triggerAttackSpec(IAIJUTSU_LAUNCHER, true);
        }
      } else {
        this.grappleTimer = 0;
      }
    } else if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.px += this.dashDirX * 22 * dt;
      this.pz += this.dashDirZ * 22 * dt;
      if (Math.random() > 0.4) this.spawnGhost(this.px, this.py, this.pz, [0.9, 0.2, 0.35]);
    } else {
      const sinC = Math.sin(this.camYaw), cosC = Math.cos(this.camYaw);
      const wx = ix * cosC + iz * sinC;
      const wz = -ix * sinC + iz * cosC;
      const moveSpeed = (this.activeAttack ? 2.4 : 9.4) * stats.speedMult;
      this.px += wx * moveSpeed * dt;
      this.pz += wz * moveSpeed * dt;
      if (im > 0.12 && !this.activeAttack) {
        const targetYaw = Math.atan2(wx, wz);
        this.pYaw += angleDiff(this.pYaw, targetYaw) * Math.min(1, dt * 16);
        this.walkPhase += Math.hypot(wx, wz) * moveSpeed * dt * 1.4;
      }
    }

    // Active attack phase + hit detection
    if (this.activeAttack) {
      const atk = this.activeAttack;
      this.atkTimer += dt;
      const inActive = this.atkTimer >= atk.windup && this.atkTimer <= atk.windup + atk.active;
      if (this.atkTimer < atk.windup + atk.active * 0.6) {
        this.px += Math.sin(this.pYaw) * atk.lunge * dt;
        this.pz += Math.cos(this.pYaw) * atk.lunge * dt;
      }
      if (inActive) {
        const reach = atk.reach * stats.reachMult;
        const halfArc = (atk.arcDeg * 0.5) * (Math.PI / 180);
        for (const e of this.enemies) {
          if (!e.alive || this.atkHitIds.has(e.id)) continue;
          const dx = e.x - this.px, dz = e.z - this.pz;
          const dist = Math.hypot(dx, dz);
          const spec = ENEMY_ARCHETYPES[e.kind];
          if (dist <= reach + spec.radius && Math.abs(e.y - this.py) < 3.6) {
            const ang = Math.atan2(dx, dz);
            if (Math.abs(angleDiff(this.pYaw, ang)) <= halfArc || dist < 1.65) {
              this.atkHitIds.add(e.id);
              const { damage, isCrit } = computeDamage({
                baseDamage: stats.baseDamage,
                attackMult: atk.damageMult,
                elementMult: stats.elementMult,
                element: this.save.selectedElement,
                styleRank: this.styleRank,
                isCounter: atk === PARRY_COUNTER,
                isAirborne: this.py > 0.35,
                armorBroken: e.armorBreakTimer > 0,
              });
              if (this.save.selectedElement === 'fire') e.burnTimer = 2.8;
              if (this.save.selectedElement === 'lightning' && isCrit) e.armorBreakTimer = 3.2;
              this.damageEnemy(e, damage, isCrit, atk.lunge * 0.85, atk.launchY, ELEMENT_INFO[this.save.selectedElement].color);
              this.hitstop = Math.max(this.hitstop, atk.hitstop);
              this.shakeTrauma = Math.min(1, this.shakeTrauma + atk.shake * 0.65);
            }
          }
        }
      }
      if (this.atkTimer >= atk.windup + atk.active + atk.recovery) {
        this.activeAttack = null;
      }
    }

    // Gravity & Helm-Breaker landing shockwave
    const wasAir = this.py > 0.01;
    this.pvy -= 26 * dt;
    this.py += this.pvy * dt;
    if (this.py <= 0) {
      if (wasAir) {
        this.squash = 0.78;
        if (this.activeAttack?.isHelmBreaker) {
          this.audio.playFire();
          this.addDecal(this.px, this.pz, 4.8);
          this.spawnVfxRing(this.px, this.pz, 5.8, [1, 0.45, 0.12], [1, 0.95, 0.7], 0.48);
          this.spawnParticles(this.px, 0.3, this.pz, 36, [1, 0.55, 0.18], 13, 0.55, 0.28);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.8);
          this.hitstop = 0.075;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.x - this.px, e.z - this.pz) <= 5.8) {
              const { damage } = computeDamage({
                baseDamage: stats.baseDamage,
                attackMult: 2.2,
                elementMult: stats.elementMult,
                element: this.save.selectedElement,
                styleRank: this.styleRank,
                armorBroken: e.armorBreakTimer > 0,
              });
              this.damageEnemy(e, damage, true, 9.0, 6.0, '#ffaa44');
            }
          }
        }
      }
      this.py = 0;
      this.pvy = 0;
      this.jumpsUsed = 0;
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const clamped = clampToArena(this.px, this.pz);
    this.px = clamped.x; this.pz = clamped.z;

    // Clones follow & stay alive
    for (const c of this.clones) {
      if (!c.active) continue;
      c.life -= dt;
      c.swingTimer = Math.max(0, c.swingTimer - dt);
      if (c.life <= 0) {
        c.active = false;
        this.spawnParticles(c.x, 1.0, c.z, 12, [0.7, 0.45, 1], 5, 0.3, 0.2);
        continue;
      }
      const goalX = this.px + Math.sin(this.pYaw + c.offsetAng) * 2.2;
      const goalZ = this.pz + Math.cos(this.pYaw + c.offsetAng) * 2.2;
      c.x += (goalX - c.x) * Math.min(1, dt * 6);
      c.z += (goalZ - c.z) * Math.min(1, dt * 6);
      c.yaw += angleDiff(c.yaw, this.pYaw) * Math.min(1, dt * 10);
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateVfx(dt);
    this.updateParticles(dt);
    this.updateScarf(dt);

    // Wave progression
    const aliveCount = this.enemies.filter((e) => e.alive).length;
    if (aliveCount === 0 && this.waveClearTimer <= 0) {
      const reward = 45 + this.wave * 20;
      this.runSoulsEarned += reward;
      this.save = {
        ...this.save,
        souls: this.save.souls + reward,
        bestWave: Math.max(this.save.bestWave, this.wave),
        bestScore: Math.max(this.save.bestScore, this.score),
      };
      this.persistSave();
      this.waveClearReward = { wave: this.wave, souls: reward };
      this.waveClearTimer = 2.6;
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.22));
      this.showBanner(`WAVE ${this.wave} CLEARED · +${reward} SOULS`, 2.2);
    } else if (this.waveClearTimer > 0) {
      this.waveClearTimer -= dt;
      if (this.waveClearTimer <= 0) {
        this.waveClearReward = null;
        this.spawnWave(this.wave + 1);
      }
    }
  }

  private updateEnemies(dt: number) {
    const maxTokens = maxAttackTokensForWave(this.wave);
    let activeTokens = this.enemies.filter((e) => e.alive && e.hasToken).length;

    for (const e of this.enemies) {
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.armorBreakTimer = Math.max(0, e.armorBreakTimer - dt);
      e.squash += (1 - e.squash) * (1 - Math.exp(-12 * dt));

      if (!e.alive) {
        e.dyingTimer -= dt;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.vy -= 20 * dt;
        e.y = Math.max(0, e.y + e.vy * dt);
        continue;
      }

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.55;
          this.damageEnemy(e, Math.max(6, Math.round(this.wave * 2 + 8)), false, 0, 0, '#ff7733');
          if (!e.alive) continue;
        }
      }

      // Gravity & knockback damping
      e.vx *= Math.exp(-8 * dt);
      e.vz *= Math.exp(-8 * dt);
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      const gScale = e.airJuggleTime > 0 ? 0.58 : 1.0;
      e.airJuggleTime = Math.max(0, e.airJuggleTime - dt);
      e.vy -= 22 * gScale * dt;
      e.y += e.vy * dt;
      if (e.y < 0) { e.y = 0; e.vy = 0; }
      const ce = clampToArena(e.x, e.z, ARENA_RADIUS - 1.1);
      e.x = ce.x; e.z = ce.z;

      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        continue;
      }

      const spec = ENEMY_ARCHETYPES[e.kind];
      const dx = this.px - e.x, dz = this.pz - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const toPlayerYaw = Math.atan2(dx, dz);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.state === 'approach' || e.state === 'strafe') {
        e.yaw += angleDiff(e.yaw, toPlayerYaw) * Math.min(1, dt * 8);
        const speed = spec.speed * (e.kind === 'shogun' && e.phase >= 2 ? 1.2 : 1.0);

        // Distinct behavior policies per archetype!
        if (e.kind === 'tengu') {
          // Kiter / Ranged Assassin keeps distance & strafes before firing wind blade
          if (dist < 4.5) {
            e.x -= (dx / dist) * speed * 0.72 * dt;
            e.z -= (dz / dist) * speed * 0.72 * dt;
          } else if (dist > 8.5) {
            e.x += (dx / dist) * speed * 0.9 * dt;
            e.z += (dz / dist) * speed * 0.9 * dt;
          } else {
            e.x += (-dz / dist) * e.strafeSign * speed * 0.65 * dt;
            e.z += (dx / dist) * e.strafeSign * speed * 0.65 * dt;
          }
          e.walkPhase += speed * dt * 1.4;
        } else if (e.kind === 'oni') {
          // Heavy Oni charges relentlessly directly toward player
          if (dist > spec.preferredRange * 0.85) {
            e.x += (dx / dist) * speed * dt;
            e.z += (dz / dist) * speed * dt;
            e.walkPhase += speed * dt * 1.2;
          }
        } else if (e.kind === 'ninja') {
          // Agile Flanker weaves around the sides of the player
          const flank = dist < 4.8 ? 0.6 : 0.25;
          const mx = (dx / dist) * (1 - flank) + (-dz / dist) * e.strafeSign * flank;
          const mz = (dz / dist) * (1 - flank) + (dx / dist) * e.strafeSign * flank;
          e.x += mx * speed * dt;
          e.z += mz * speed * dt;
          e.walkPhase += speed * dt * 1.8;
        } else {
          // Demon Shogun stalks with menacing stride, closing quickly in Phase 2/3
          if (dist > spec.preferredRange * 0.85) {
            e.x += (dx / dist) * speed * dt;
            e.z += (dz / dist) * speed * dt;
            e.walkPhase += speed * dt * 1.1;
          }
        }

        // Request crowd attack token before telegraphing
        if (e.attackCooldown <= 0 && dist <= spec.attackRange + (e.kind === 'tengu' ? 4.5 : 0.4)) {
          if (activeTokens < maxTokens || e.kind === 'shogun') {
            e.hasToken = true;
            activeTokens++;
            e.state = 'telegraph';
            e.stateTimer = spec.telegraphDuration * (e.kind === 'shogun' && e.phase === 3 ? 0.8 : 1);
            e.hasDealtHit = false;
            e.telegraphSounded = false;
            e.chargeDirX = dx / dist;
            e.chargeDirZ = dz / dist;
            e.atkVariant = (e.atkVariant + 1) % 3;
          }
        }
      } else if (e.state === 'telegraph') {
        e.stateTimer -= dt;
        e.yaw += angleDiff(e.yaw, toPlayerYaw) * Math.min(1, dt * 6);
        if (!e.telegraphSounded) {
          e.telegraphSounded = true;
          this.audio.playTelegraph();
          this.spawnVfxRing(e.x, e.z, spec.radius * 2.1, [1, 0.2, 0.25], [1, 0.9, 0.4], spec.telegraphDuration);
        }
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = e.kind === 'oni' ? 0.38 : 0.26;
          e.chargeDirX = Math.sin(e.yaw);
          e.chargeDirZ = Math.cos(e.yaw);
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        if (e.kind === 'tengu' && !e.hasDealtHit) {
          e.hasDealtHit = true;
          this.audio.playWind();
          const ang = Math.atan2(dx, dz);
          this.spawnProjectile('enemy', 'enemyOrb', e.x, e.y + 1.35, e.z, Math.sin(ang) * 14, 0, Math.cos(ang) * 14, ang, spec.damage, 2.2, 0.65);
        } else if (!e.hasDealtHit) {
          // Lunge/charge forward
          const lungeSpd = e.kind === 'oni' ? 11.5 : e.kind === 'shogun' ? 13 : 9.5;
          e.x += e.chargeDirX * lungeSpd * dt;
          e.z += e.chargeDirZ * lungeSpd * dt;
          const hitRad = spec.attackRange * (e.kind === 'shogun' ? 1.05 : 0.95);
          if (dist <= hitRad && Math.abs(this.py - e.y) < 2.2) {
            e.hasDealtHit = true;
            this.spawnSlash(e.x, e.y + 1.25, e.z, e.yaw, e.kind === 'oni' ? 0.9 : 0.15, hitRad * 0.85, [1, 0.2, 0.28], [1, 0.85, 0.75], 0, 0.26);
            this.damagePlayer(spec.damage, e);
          }
          if (e.kind === 'oni' && e.stateTimer <= 0.1) {
            this.spawnVfxRing(e.x + e.chargeDirX * 1.5, e.z + e.chargeDirZ * 1.5, 3.8, [1, 0.4, 0.1], [1, 0.9, 0.5], 0.36);
            this.addDecal(e.x + e.chargeDirX * 1.5, e.z + e.chargeDirZ * 1.5, 2.5);
          }
          if (e.kind === 'shogun' && e.phase >= 2 && e.atkVariant === 2 && !e.hasDealtHit && e.stateTimer <= 0.15) {
            e.hasDealtHit = true;
            for (const off of [-0.35, 0, 0.35]) {
              const a = e.yaw + off;
              this.spawnProjectile('enemy', 'enemyOrb', e.x, e.y + 1.6, e.z, Math.sin(a) * 13.5, 0, Math.cos(a) * 13.5, a, Math.round(spec.damage * 0.75), 2.4, 0.78);
            }
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.42;
          e.attackCooldown = spec.attackCooldown * (e.kind === 'shogun' && e.phase === 3 ? 0.72 : 1);
          e.hasToken = false;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'approach';
      }
    }

    // Remove finished KO actors & softly separate overlapping enemies
    this.enemies = this.enemies.filter((e) => e.alive || e.dyingTimer > 0);
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const minDist = ENEMY_ARCHETYPES[a.kind].radius + ENEMY_ARCHETYPES[b.kind].radius + 0.3;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d < minDist) {
          const push = (minDist - d) * 0.35;
          a.x -= (dx / d) * push; a.z -= (dz / d) * push;
          b.x += (dx / d) * push; b.z += (dz / d) * push;
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.owner === 'player') {
        for (const e of this.enemies) {
          if (!e.alive || p.hitIds.includes(e.id)) continue;
          const dist = Math.hypot(e.x - p.x, e.z - p.z);
          if (dist <= p.radius + ENEMY_ARCHETYPES[e.kind].radius) {
            p.hitIds.push(e.id);
            this.damageEnemy(e, p.damage, p.kind === 'wind', p.kind === 'wind' ? 4.5 : 1.5, p.kind === 'wind' ? 2.2 : 0, p.kind === 'wind' ? '#62f7b0' : '#f4eaff');
            if (p.kind === 'kunai') { p.active = false; break; }
          }
        }
      } else {
        const dist = Math.hypot(this.px - p.x, this.pz - p.z);
        if (dist <= p.radius + 0.72 && Math.abs(this.py + 0.9 - p.y) < 1.7) {
          p.active = false;
          this.damagePlayer(p.damage, null);
        }
      }
    }
  }

  private updateVfx(dt: number) {
    for (const s of this.slashes) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) s.active = false;
    }
    for (const g of this.ghosts) {
      if (!g.active) continue;
      g.life += dt;
      if (g.life >= g.maxLife) g.active = false;
    }
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < p.maxLife);
    for (const d of this.decals) {
      if (d.strength > 0) d.strength = Math.max(0, d.strength - dt * 0.065);
    }
  }

  private updateParticles(dt: number) {
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      if (this.partLife[i] <= 0) continue;
      this.partLife[i] -= dt;
      const i3 = i * 3;
      this.partVel[i3 + 1] -= 12 * dt;
      this.partPos[i3] += this.partVel[i3] * dt;
      this.partPos[i3 + 1] += this.partVel[i3 + 1] * dt;
      this.partPos[i3 + 2] += this.partVel[i3 + 2] * dt;
      if (this.partPos[i3 + 1] < 0.05) {
        this.partPos[i3 + 1] = 0.05;
        this.partVel[i3 + 1] *= -0.35;
        this.partVel[i3] *= 0.65;
        this.partVel[i3 + 2] *= 0.65;
      }
      this.partCol[i * 4 + 3] = Math.max(0, this.partLife[i] / this.partMaxLife[i]);
    }

    // Drift ambient blossoms / embers
    for (let i = 0; i < this.MAX_AMBIENT; i++) {
      const i3 = i * 3;
      const seed = this.ambSeed[i];
      if (this.arena === 'castle') {
        this.ambPos[i3 + 1] += (1.1 + (i % 4) * 0.35) * dt;
        this.ambPos[i3] += Math.sin(this.time * 1.4 + seed) * 0.8 * dt;
        if (this.ambPos[i3 + 1] > 14) { this.ambPos[i3 + 1] = 0.2; }
      } else {
        this.ambPos[i3 + 1] -= (0.85 + (i % 3) * 0.3) * dt;
        this.ambPos[i3] += Math.sin(this.time * 1.1 + seed) * 1.2 * dt;
        this.ambPos[i3 + 2] += Math.cos(this.time * 0.7 + seed) * 0.6 * dt;
        if (this.ambPos[i3 + 1] < 0.1) { this.ambPos[i3 + 1] = 13.5; }
      }
    }
  }

  private updateScarf(dt: number) {
    // Anchor node 0 at hero's neck
    const nx = this.px - Math.sin(this.pYaw) * 0.2;
    const ny = this.py + 1.44;
    const nz = this.pz - Math.cos(this.pYaw) * 0.2;
    this.scarfX[0] = nx; this.scarfY[0] = ny; this.scarfZ[0] = nz;
    const windX = Math.sin(this.time * 2.7) * 0.9 + 0.55;
    const windZ = Math.cos(this.time * 1.9) * 0.5 - Math.cos(this.pYaw) * 0.6;
    const segLen = 0.24;
    for (let i = 1; i < 6; i++) {
      let x = this.scarfX[i] + windX * dt * (1.2 + i * 0.35);
      let y = this.scarfY[i] + (Math.sin(this.time * 6.5 - i * 0.8) * 0.6 - 0.8) * dt;
      let z = this.scarfZ[i] + windZ * dt * (1.2 + i * 0.35);
      const dx = x - this.scarfX[i - 1];
      const dy = y - this.scarfY[i - 1];
      const dz = z - this.scarfZ[i - 1];
      const d = Math.hypot(dx, dy, dz) || 0.001;
      x = this.scarfX[i - 1] + (dx / d) * segLen;
      y = Math.max(0.15, this.scarfY[i - 1] + (dy / d) * segLen);
      z = this.scarfZ[i - 1] + (dz / d) * segLen;
      this.scarfX[i] = x; this.scarfY[i] = y; this.scarfZ[i] = z;
    }
  }

  private updateCamera(dt: number) {
    let tx = 0, ty = 0, tz = 0, lx = 0, ly = 1.6, lz = 0;

    if (this.mode === 'title') {
      // Sweeping heroic vista framing the Shinobi, Torii Gate, and massive Blood Moon
      const a = Math.sin(this.time * 0.22) * 0.48;
      tx = Math.sin(a) * 8.6;
      ty = 3.1 + Math.sin(this.time * 0.35) * 0.35;
      tz = Math.cos(a) * 9.0 + 1.8;
      lx = 0; ly = 2.6; lz = -6.5;
    } else if (this.mode === 'intro') {
      // 3-second dramatic cold-open camera sweep from the Torii Gate down to the Shinobi
      const t = Math.min(1, this.introTimer / this.INTRO_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      tx = Math.sin((1 - ease) * 1.4) * 14 * (1 - ease * 0.7);
      ty = 9.5 - ease * 5.8;
      tz = -10.5 + ease * 25.0;
      lx = 0; ly = 2.4 - ease * 0.6; lz = -8.0 + ease * 13.0;
    } else {
      // Active 3D combat camera with soft target-lock bias & exponential damping
      if (this.manualLockEnabled) {
        const lock = this.enemies.find((e) => e.id === this.targetLockId && e.alive);
        if (lock) {
          const desired = Math.atan2(this.px - lock.x, this.pz - lock.z);
          this.camYaw += angleDiff(this.camYaw, desired) * (1 - Math.exp(-5.5 * dt));
        } else {
          this.manualLockEnabled = false;
          this.targetLockId = null;
        }
      }
      const dist = this.camDist;
      tx = this.px + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
      ty = this.py + Math.sin(this.camPitch) * dist + 1.5;
      tz = this.pz + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
      lx = this.px;
      ly = this.py + 1.45;
      lz = this.pz;
    }

    const k = 1 - Math.exp(-9 * dt);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    this.camZ += (tz - this.camZ) * k;
    this.camLookX += (lx - this.camLookX) * k;
    this.camLookY += (ly - this.camLookY) * k;
    this.camLookZ += (lz - this.camLookZ) * k;

    // Trauma-squared directional shake
    const sh = this.shakeTrauma * this.shakeTrauma * 0.65;
    const sx = (Math.random() * 2 - 1) * sh;
    const sy = (Math.random() * 2 - 1) * sh;
    const fov = 0.92 + this.fovKick;
    m4Perspective(this.matProj, fov, this.cssW / Math.max(1, this.cssH), 0.35, 160);
    m4LookAt(this.matView, this.camX + sx, this.camY + sy, this.camZ, this.camLookX + sx * 0.5, this.camLookY + sy * 0.5, this.camLookZ, 0, 1, 0);
    m4Multiply(this.matVP, this.matProj, this.matView);

    // Build inverse view rotation matrix for sky dome ray directions
    m4Identity(this.matInvViewRot);
    // Transpose 3x3 of matView
    this.matInvViewRot[0] = this.matView[0]; this.matInvViewRot[1] = this.matView[4]; this.matInvViewRot[2] = this.matView[8];
    this.matInvViewRot[4] = this.matView[1]; this.matInvViewRot[5] = this.matView[5]; this.matInvViewRot[6] = this.matView[9];
    this.matInvViewRot[8] = this.matView[2]; this.matInvViewRot[9] = this.matView[6]; this.matInvViewRot[10] = this.matView[10];
  }

  // ===== RENDER PASSES =====
  private render() {
    const gl = this.gl;
    const pal = ARENA_PALETTES[this.arena];
    const lightDir: [number, number, number] = pal.moonDir;

    gl.clearColor(pal.fog[0], pal.fog[1], pal.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    // 1. Procedural Blood Moon Sky Dome
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    gl.uniformMatrix4fv(this.skyU.uInvViewRot, false, this.matInvViewRot);
    gl.uniform3fv(this.skyU.uZenithColor, pal.zenith);
    gl.uniform3fv(this.skyU.uHorizonColor, pal.horizon);
    gl.uniform3fv(this.skyU.uMoonColor, this.thunderFlashTimer > 0 ? [0.65, 0.95, 1] : pal.moon);
    gl.uniform3fv(this.skyU.uMoonDir, pal.moonDir);
    gl.uniform1f(this.skyU.uTime, this.time);
    gl.uniform1f(this.skyU.uAspect, this.cssW / Math.max(1, this.cssH));
    gl.uniform1f(this.skyU.uTanHalfFov, Math.tan((0.92 + this.fovKick) * 0.5));
    gl.bindVertexArray(this.meshes.skyQuad.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.skyQuad.count);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // 2. Arena Ground with procedural tile texture & scorch decals
    for (let i = 0; i < 12; i++) {
      const d = this.decals[i];
      this.decalFlat[i * 4] = d.x;
      this.decalFlat[i * 4 + 1] = d.z;
      this.decalFlat[i * 4 + 2] = d.radius;
      this.decalFlat[i * 4 + 3] = d.strength;
    }
    gl.useProgram(this.groundProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.arena === 'torii' ? this.textures.toriiStone : this.arena === 'castle' ? this.textures.castleWood : this.textures.shrineJade);
    gl.uniform1i(this.gndU.uTex, 0);
    gl.uniformMatrix4fv(this.gndU.uViewProj, false, this.matVP);
    gl.uniform3fv(this.gndU.uTint, pal.groundTint);
    gl.uniform3fv(this.gndU.uAccentColor, pal.groundAccent);
    gl.uniform3fv(this.gndU.uFogColor, pal.fog);
    gl.uniform1f(this.gndU.uFogDensity, pal.fogDensity);
    gl.uniform3f(this.gndU.uCameraPos, this.camX, this.camY, this.camZ);
    gl.uniform3fv(this.gndU.uLightDir, lightDir);
    gl.uniform1f(this.gndU.uTime, this.time);
    gl.uniform1f(this.gndU.uArenaRadius, ARENA_RADIUS);
    gl.uniform4fv(this.gndU['uDecals[0]'], this.decalFlat);
    gl.uniform1f(this.gndU.uArenaStyle, pal.styleIdx);
    gl.bindVertexArray(this.meshes.groundQuad.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshes.groundQuad.count);

    // 3. Soft ground contact shadows under hero, clones & enemies
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.shdU.uViewProj, false, this.matVP);
    gl.bindVertexArray(this.meshes.shadowQuad.vao);
    this.drawShadow(this.px, this.pz, 1.05, Math.max(0.18, 0.52 - this.py * 0.08));
    for (const c of this.clones) if (c.active) this.drawShadow(c.x, c.z, 0.9, 0.42);
    for (const e of this.enemies) this.drawShadow(e.x, e.z, ENEMY_ARCHETYPES[e.kind].radius * 1.45, Math.max(0.15, 0.48 - e.y * 0.06));
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // 4. Bind Cel-Shade globals once
    gl.useProgram(this.celProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.armorWeave);
    gl.uniform1i(this.celU.uTex, 0);
    gl.uniformMatrix4fv(this.celU.uViewProj, false, this.matVP);
    gl.uniform3fv(this.celU.uLightDir, lightDir);
    gl.uniform3fv(this.celU.uKeyColor, pal.keyColor);
    gl.uniform3fv(this.celU.uShadowColor, pal.shadowColor);
    gl.uniform3fv(this.celU.uRimColor, pal.rimColor);
    gl.uniform3fv(this.celU.uFogColor, pal.fog);
    gl.uniform1f(this.celU.uFogDensity, pal.fogDensity);
    gl.uniform3f(this.celU.uCameraPos, this.camX, this.camY, this.camZ);

    gl.useProgram(this.outlineProg);
    gl.uniformMatrix4fv(this.outU.uViewProj, false, this.matVP);
    gl.uniform3f(this.outU.uCameraPos, this.camX, this.camY, this.camZ);
    gl.uniform3f(this.outU.uOutlineColor, 0.06, 0.02, 0.08);
    gl.uniform3fv(this.outU.uFogColor, pal.fog);
    gl.uniform1f(this.outU.uFogDensity, pal.fogDensity);

    // Draw environment props (Torii gate, bamboo, lanterns, pillars, rocks)
    for (const prop of this.props) this.drawProp(prop);

    // Draw hero protagonist + flowing red Verlet scarf
    this.drawShinobi(this.px, this.py, this.pz, this.pYaw, this.pHitFlash > 0 ? 1 : 0, false);
    this.drawScarf();

    // Draw Shadow Clones
    for (const c of this.clones) {
      if (c.active) this.drawShinobi(c.x, c.y, c.z, c.yaw, 0, true);
    }

    // Draw ghost afterimages
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    for (const g of this.ghosts) {
      if (!g.active) continue;
      const a = 0.55 * (1 - g.life / g.maxLife);
      m4ComposeTRS(this.matPart, g.x, g.y + 1.0, g.z, g.yaw, 0, 0, 0.65, 1.85, 0.45);
      this.drawCelPart(this.meshes.taperBox, this.matPart, g.color[0], g.color[1], g.color[2], a, [g.color[0], g.color[1], g.color[2]], 0, [1, 1, 1], false);
    }
    gl.disable(gl.BLEND);

    // Draw all sculpted enemy archetypes
    for (const e of this.enemies) this.drawEnemy(e);

    // 5. Additive VFX pass (slash ribbons, flame cones, wind crescents, shockwaves, projectiles)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.vfxProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.noise);
    gl.uniform1i(this.vfxU.uTex, 0);
    gl.uniformMatrix4fv(this.vfxU.uViewProj, false, this.matVP);

    for (const s of this.slashes) {
      if (!s.active) continue;
      const prog = s.life / s.maxLife;
      const mesh = s.mode === 1 ? this.meshes.vfxQuad : s.mode === 3 ? this.meshes.flameCone : this.meshes.slashArc;
      const sc = s.mode === 1 ? s.scale * (0.45 + prog * 0.72) : s.scale;
      m4ComposeTRS(this.matPart, s.x, s.y, s.z, s.yaw, s.tilt, 0, sc, sc, sc);
      gl.uniformMatrix4fv(this.vfxU.uModel, false, this.matPart);
      gl.uniform4f(this.vfxU.uColor, s.color[0], s.color[1], s.color[2], 0.96);
      gl.uniform3fv(this.vfxU.uCoreColor, s.core);
      gl.uniform1f(this.vfxU.uProgress, prog);
      gl.uniform1f(this.vfxU.uMode, s.mode);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    for (const p of this.projectiles) {
      if (!p.active) continue;
      if (p.kind === 'wind') {
        m4ComposeTRS(this.matPart, p.x, p.y, p.z, p.yaw, 0.12, 0.12, 2.2, 1.4, 1.8);
        gl.uniformMatrix4fv(this.vfxU.uModel, false, this.matPart);
        gl.uniform4f(this.vfxU.uColor, 0.3, 1.0, 0.72, 0.95);
        gl.uniform3f(this.vfxU.uCoreColor, 1, 1, 1);
        gl.uniform1f(this.vfxU.uProgress, p.life / p.maxLife * 0.4);
        gl.uniform1f(this.vfxU.uMode, 2);
        gl.bindVertexArray(this.meshes.crescentBlade.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.crescentBlade.count);
      } else {
        m4ComposeTRS(this.matPart, p.x, p.y, p.z, p.yaw, 0, 0, p.kind === 'kunai' ? 0.3 : 0.75, p.kind === 'kunai' ? 0.3 : 0.75, p.kind === 'kunai' ? 1.05 : 0.75);
        gl.uniformMatrix4fv(this.vfxU.uModel, false, this.matPart);
        if (p.kind === 'kunai') gl.uniform4f(this.vfxU.uColor, 0.95, 0.9, 1, 0.95);
        else gl.uniform4f(this.vfxU.uColor, 1, 0.25, 0.38, 0.95);
        gl.uniform3f(this.vfxU.uCoreColor, 1, 0.95, 0.9);
        gl.uniform1f(this.vfxU.uProgress, 0.2);
        gl.uniform1f(this.vfxU.uMode, 2);
        gl.bindVertexArray(this.meshes.vfxQuad.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.meshes.vfxQuad.count);
      }
    }

    // 6. Pooled particles + drifting ambient sakura / embers
    gl.useProgram(this.partProg);
    gl.uniformMatrix4fv(this.partU.uViewProj, false, this.matVP);
    gl.uniform1f(this.partU.uPixelScale, this.canvas.height * 0.85);
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partPosBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partColBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partCol);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partSizeBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.partSize);
    gl.drawArrays(gl.POINTS, 0, this.MAX_PARTICLES);

    // Ambient floating blossoms/embers (write first 90 into temp draw via simple loop reuse)
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    // Subtle world-space ambient petals using small cel chips (zero allocation)
    gl.useProgram(this.celProg);
    const ac = pal.ambientColor;
    const ambDraw = this.isSoftwareGl ? 24 : 50;
    for (let i = 0; i < ambDraw; i++) {
      const i3 = i * 3;
      m4ComposeTRS(this.matPart, this.ambPos[i3], this.ambPos[i3 + 1], this.ambPos[i3 + 2], this.time * 2 + i, this.time + i, 0, 0.16, 0.05, 0.11);
      this.drawCelPart(this.meshes.box, this.matPart, ac[0], ac[1], ac[2], 1, ac, 0, [1, 1, 1], false);
    }
  }

  private drawShadow(x: number, z: number, radius: number, alpha: number) {
    this.gl.uniform3f(this.shdU.uCenter, x, 0, z);
    this.gl.uniform1f(this.shdU.uRadius, radius);
    this.gl.uniform1f(this.shdU.uAlpha, alpha);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, this.meshes.shadowQuad.count);
  }

  private drawCelPart(
    mesh: MeshBuffer,
    model: Mat4,
    r: number, g: number, b: number, a: number,
    emissive: [number, number, number],
    flash: number,
    flashColor: [number, number, number],
    withOutline = true,
    outlineWidth = 0.042,
    useTex = 0.25,
  ) {
    const gl = this.gl;
    gl.useProgram(this.celProg);
    gl.uniformMatrix4fv(this.celU.uModel, false, model);
    gl.uniform4f(this.celU.uColor, r, g, b, a);
    gl.uniform3fv(this.celU.uEmissive, emissive);
    gl.uniform1f(this.celU.uFlash, flash);
    gl.uniform3fv(this.celU.uFlashColor, flashColor);
    gl.uniform1f(this.celU.uUseTex, useTex);
    gl.uniform2f(this.celU.uUvScale, 1, 1);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);

    if (withOutline && !this.isSoftwareGl) {
      gl.cullFace(gl.FRONT);
      gl.useProgram(this.outlineProg);
      gl.uniformMatrix4fv(this.outU.uModel, false, model);
      gl.uniform1f(this.outU.uOutlineWidth, outlineWidth);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      gl.cullFace(gl.BACK);
    }
  }

  private part(root: Mat4, tx: number, ty: number, tz: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) {
    m4Translate(this.matPart, root, tx, ty, tz);
    if (ry !== 0) m4RotateY(this.matPart, this.matPart, ry);
    if (rx !== 0) m4RotateX(this.matPart, this.matPart, rx);
    if (rz !== 0) m4RotateZ(this.matPart, this.matPart, rz);
    m4Scale(this.matPart, this.matPart, sx, sy, sz);
    return this.matPart;
  }

  // Sculpted multi-part Cel-Shaded Shinobi Protagonist
  private drawShinobi(x: number, y: number, z: number, yaw: number, flash: number, isClone: boolean) {
    const running = this.mode === 'playing' && (Math.abs(this.moveX) > 0.1 || Math.abs(this.moveZ) > 0.1 || this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD'));
    const bob = running && this.py <= 0.05 ? Math.abs(Math.sin(this.walkPhase)) * 0.1 : Math.sin(this.time * 3.2) * 0.04;
    const legSwing = running ? Math.sin(this.walkPhase) * 0.55 : 0;
    const lean = this.activeAttack ? 0.25 : this.dashTimer > 0 ? 0.52 : running ? 0.18 : 0.02;
    const sqY = this.squash;
    const sqX = 1 / Math.sqrt(Math.max(0.5, sqY));

    m4ComposeTRS(this.matRoot, x, y + bob, z, yaw, lean, 0, sqX, sqY, sqX);
    const fc: [number, number, number] = [1, 0.92, 0.88];
    const suit: [number, number, number] = isClone ? [0.22, 0.18, 0.44] : [0.14, 0.12, 0.22];
    const armor: [number, number, number] = isClone ? [0.46, 0.34, 0.85] : [0.3, 0.24, 0.36];
    const accent: [number, number, number] = isClone ? [0.7, 0.45, 1] : [0.92, 0.16, 0.26];
    const zero: [number, number, number] = [0, 0, 0];
    const glow: [number, number, number] = isClone ? [0.28, 0.16, 0.52] : zero;

    // Legs
    this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, -0.2, 0.45, 0, legSwing, 0, 0, 0.24, 0.82, 0.25), suit[0], suit[1], suit[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0.2, 0.45, 0, -legSwing, 0, 0, 0.24, 0.82, 0.25), suit[0], suit[1], suit[2], 1, glow, flash, fc);
    // Shinobi armored shin guards
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.2, 0.26, 0.04, legSwing, 0, 0, 0.22, 0.36, 0.22), armor[0], armor[1], armor[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.2, 0.26, 0.04, -legSwing, 0, 0, 0.22, 0.36, 0.22), armor[0], armor[1], armor[2], 1, glow, flash, fc);

    // Sculpted layered torso + waist obi sash
    this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0, 1.06, 0, 0, 0, 0, 0.62, 0.72, 0.38), suit[0], suit[1], suit[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.15, 0.05, 0, 0, 0, 0.68, 0.36, 0.42), armor[0], armor[1], armor[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 0.78, 0, 0, 0, 0, 0.66, 0.16, 0.42), accent[0], accent[1], accent[2], 1, isClone ? glow : [0.22, 0.02, 0.04], flash, fc);

    // Layered shoulder pauldrons
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.42, 1.32, 0, 0, 0, 0.28, 0.34, 0.16, 0.38), armor[0], armor[1], armor[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.42, 1.32, 0, 0, 0, -0.28, 0.34, 0.16, 0.38), armor[0], armor[1], armor[2], 1, glow, flash, fc);

    // Head + spiky anime hair tufts + glowing visor eyes
    this.drawCelPart(this.meshes.sphere, this.part(this.matRoot, 0, 1.62, 0, 0, 0, 0, 0.44, 0.46, 0.44), 0.94, 0.8, 0.72, 1, glow, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.56, 0.02, 0, 0, 0, 0.45, 0.2, 0.45), accent[0], accent[1], accent[2], 1, glow, flash, fc);
    // Glowing eye band
    this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.64, 0.2, 0, 0, 0, 0.3, 0.06, 0.08), 1, 0.95, 0.8, 1, isClone ? [0.6, 0.3, 1] : [1, 0.2, 0.3], flash, fc, false);
    // Anime hair spikes
    const hairCol: [number, number, number] = isClone ? [0.35, 0.25, 0.7] : [0.08, 0.07, 0.13];
    this.drawCelPart(this.meshes.horn, this.part(this.matRoot, 0, 1.72, -0.05, -0.7, 0, 0, 0.34, 0.45, 0.34), hairCol[0], hairCol[1], hairCol[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.horn, this.part(this.matRoot, -0.14, 1.72, -0.04, -0.5, -0.45, 0.35, 0.28, 0.38, 0.28), hairCol[0], hairCol[1], hairCol[2], 1, glow, flash, fc);
    this.drawCelPart(this.meshes.horn, this.part(this.matRoot, 0.14, 1.72, -0.04, -0.5, 0.45, -0.35, 0.28, 0.38, 0.28), hairCol[0], hairCol[1], hairCol[2], 1, glow, flash, fc);

    // Arms & Katana pose
    const swing = this.activeAttack
      ? -1.4 + Math.min(1, this.atkTimer / (this.activeAttack.windup + this.activeAttack.active)) * 2.8
      : isClone && (this.clones[0].swingTimer > 0 || this.clones[1].swingTimer > 0)
        ? 1.1
        : this.parryTimer > 0 ? -0.9 : 0.25;
    this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, -0.38, 1.05, 0.08, -legSwing * 0.6, 0, 0.16, 0.2, 0.62, 0.2), suit[0], suit[1], suit[2], 1, glow, flash, fc);
    m4Translate(this.matTmp, this.matRoot, 0.38, 1.22, 0.12);
    m4RotateX(this.matTmp, this.matTmp, -0.65 + (this.parryTimer > 0 ? -0.7 : 0));
    m4RotateY(this.matTmp, this.matTmp, swing * 0.85);
    m4RotateZ(this.matTmp, this.matTmp, this.activeAttack ? this.activeAttack.swingTilt * 0.65 : -0.35);
    // Right arm
    this.drawCelPart(this.meshes.taperBox, this.part(this.matTmp, 0, -0.22, 0.04, 0, 0, 0, 0.2, 0.56, 0.2), suit[0], suit[1], suit[2], 1, glow, flash, fc);
    // Gold tsuba guard & hilt
    this.drawCelPart(this.meshes.cylinder, this.part(this.matTmp, 0, -0.45, 0.26, Math.PI * 0.5, 0, 0, 0.07, 0.34, 0.07), 0.12, 0.08, 0.14, 1, zero, flash, fc);
    this.drawCelPart(this.meshes.box, this.part(this.matTmp, 0, -0.45, 0.44, 0, 0, 0, 0.16, 0.16, 0.04), 0.96, 0.78, 0.26, 1, [0.35, 0.22, 0], flash, fc);
    // Curved glowing chakra katana blade!
    const bladeCol = hexToRgb(ELEMENT_INFO[this.save.selectedElement].color);
    const be: [number, number, number] = isClone ? [0.5, 0.25, 0.9] : [bladeCol[0] * 0.75, bladeCol[1] * 0.75, bladeCol[2] * 0.75];
    this.drawCelPart(this.meshes.katanaBlade, this.part(this.matTmp, 0, -0.45, 0.45, Math.PI * 0.5, 0, 0, 1.35, 1.65, 1.35), bladeCol[0], bladeCol[1], bladeCol[2], 1, be, flash, fc, true, 0.025, 0);
  }

  private drawScarf() {
    const col: [number, number, number] = [0.92, 0.14, 0.26];
    const em: [number, number, number] = [0.24, 0.02, 0.05];
    for (let i = 0; i < 5; i++) {
      const mx = (this.scarfX[i] + this.scarfX[i + 1]) * 0.5;
      const my = (this.scarfY[i] + this.scarfY[i + 1]) * 0.5;
      const mz = (this.scarfZ[i] + this.scarfZ[i + 1]) * 0.5;
      const dx = this.scarfX[i + 1] - this.scarfX[i];
      const dy = this.scarfY[i + 1] - this.scarfY[i];
      const dz = this.scarfZ[i + 1] - this.scarfZ[i];
      const len = Math.hypot(dx, dy, dz) || 0.24;
      const horiz = Math.hypot(dx, dz) || 0.001;
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horiz);
      const w = 0.26 - i * 0.028;
      m4ComposeTRS(this.matPart, mx, my, mz, yaw, pitch, Math.sin(this.time * 6.5 + i * 0.8) * 0.12, w, 0.045, len * 1.38);
      this.drawCelPart(this.meshes.box, this.matPart, col[0], col[1], col[2], 1, em, 0, [1, 1, 1], true, 0.02, 0);
    }
  }

  private drawEnemy(e: EnemyEntity) {
    const spec = ENEMY_ARCHETYPES[e.kind];
    const flash = e.hitFlash > 0 ? 1 : 0;
    const fc: [number, number, number] = e.state === 'telegraph' ? [1, 0.22, 0.22] : [1, 1, 1];
    const tFlash = e.state === 'telegraph' ? (0.3 + 0.35 * Math.sin(this.time * 32)) : 0;
    const topple = e.alive ? 0 : (1 - e.dyingTimer / 0.45) * 1.4;
    const sc = e.kind === 'shogun' ? 1.55 : e.kind === 'oni' ? 1.32 : e.kind === 'tengu' ? 1.08 : 0.98;
    const bob = e.alive ? Math.abs(Math.sin(e.walkPhase)) * 0.08 : 0;
    const leg = e.alive ? Math.sin(e.walkPhase) * 0.45 : 0;

    m4ComposeTRS(this.matRoot, e.x, e.y + bob, e.z, e.yaw, topple, 0, sc / Math.sqrt(e.squash), sc * e.squash, sc / Math.sqrt(e.squash));
    const emBase: [number, number, number] = e.burnTimer > 0
      ? [0.45, 0.16, 0.02]
      : e.armorBreakTimer > 0
        ? [0.1, 0.36, 0.55]
        : [0, 0, 0];

    if (e.kind === 'ninja') {
      // Dual-Blade Shadow Ninja (violet/obsidian palette, peaked straw hood, dual blades)
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, -0.18, 0.44, 0, leg, 0, 0, 0.22, 0.8, 0.22), 0.16, 0.12, 0.26, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0.18, 0.44, 0, -leg, 0, 0, 0.22, 0.8, 0.22), 0.16, 0.12, 0.26, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0, 1.05, 0, 0.15, 0, 0, 0.56, 0.72, 0.36), 0.26, 0.16, 0.42, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.sphere, this.part(this.matRoot, 0, 1.56, 0, 0, 0, 0, 0.4, 0.4, 0.4), 0.18, 0.14, 0.28, 1, emBase, flash, fc);
      // Peaked ronin straw hat / hood
      this.drawCelPart(this.meshes.cone, this.part(this.matRoot, 0, 1.78, 0, 0, 0, 0, 0.92, 0.36, 0.92), 0.42, 0.26, 0.52, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.58, 0.18, 0, 0, 0, 0.24, 0.06, 0.06), 1, 0.25, 0.45, 1, [0.9, 0.1, 0.25], flash, fc, false);
      // Dual curved kodachi blades
      const sw = e.state === 'attack' ? 1.2 : 0.3;
      this.drawCelPart(this.meshes.katanaBlade, this.part(this.matRoot, -0.44, 0.98, 0.3, Math.PI * 0.42 + sw * 0.4, 0, 0.3, 0.85, 1.1, 0.85), 0.88, 0.4, 0.95, 1, [0.35, 0.1, 0.45], flash, fc, true, 0.025, 0);
      this.drawCelPart(this.meshes.katanaBlade, this.part(this.matRoot, 0.44, 0.98, 0.3, Math.PI * 0.42 + sw * 0.4, 0, -0.3, 0.85, 1.1, 0.85), 0.88, 0.4, 0.95, 1, [0.35, 0.1, 0.45], flash, fc, true, 0.025, 0);
    } else if (e.kind === 'oni') {
      // Heavy Oni Brute (crimson skin, ivory curved horns, studded iron kanabo club)
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.28, 0.46, 0, leg * 0.7, 0, 0, 0.34, 0.86, 0.34), 0.56, 0.16, 0.16, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.28, 0.46, 0, -leg * 0.7, 0, 0, 0.34, 0.86, 0.34), 0.56, 0.16, 0.16, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 0.82, 0, 0, 0, 0, 0.9, 0.28, 0.58), 0.9, 0.7, 0.24, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0, 1.32, 0, 0.1, 0, 0, 1.05, 0.92, 0.66), 0.74, 0.16, 0.18, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.sphere, this.part(this.matRoot, 0, 1.9, 0.05, 0, 0, 0, 0.54, 0.52, 0.52), 0.82, 0.2, 0.2, 1, emBase, flash, fc);
      // Curved ivory horns
      this.drawCelPart(this.meshes.horn, this.part(this.matRoot, -0.2, 2.08, 0.1, 0.35, 0, 0.45, 0.32, 0.52, 0.32), 0.96, 0.9, 0.75, 1, [0.2, 0.1, 0.05], flash, fc);
      this.drawCelPart(this.meshes.horn, this.part(this.matRoot, 0.2, 2.08, 0.1, 0.35, 0, -0.45, 0.32, 0.52, 0.32), 0.96, 0.9, 0.75, 1, [0.2, 0.1, 0.05], flash, fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.92, 0.28, 0, 0, 0, 0.32, 0.08, 0.06), 1, 0.85, 0.2, 1, [0.9, 0.65, 0.1], flash, fc, false);
      // Heavy Iron Kanabo war club
      const cSwing = e.state === 'telegraph' ? -1.2 : e.state === 'attack' ? 1.45 : 0.2;
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 0.62, 1.28, 0.36, 0.5 + cSwing, 0, -0.15, 0.32, 1.75, 0.32), 0.22, 0.2, 0.26, 1, [0.3, 0.08, 0.02], flash, fc);
    } else if (e.kind === 'tengu') {
      // Tengu Assassin (emerald-slate winged bird warrior with red mask & spear)
      const flap = Math.sin(this.time * 9 + e.id) * 0.42;
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, -0.18, 0.48, 0, leg * 0.5, 0, 0, 0.22, 0.84, 0.22), 0.14, 0.24, 0.28, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0.18, 0.48, 0, -leg * 0.5, 0, 0, 0.22, 0.84, 0.22), 0.14, 0.24, 0.28, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0, 1.15, 0, 0.1, 0, 0, 0.58, 0.78, 0.36), 0.16, 0.38, 0.42, 1, emBase, Math.max(flash, tFlash), fc);
      // Articulated wings
      this.drawCelPart(this.meshes.wing, this.part(this.matRoot, -0.26, 1.32, -0.2, 0.15, Math.PI - 0.35 + flap, 0, 0.95, 1.15, 1.0), 0.12, 0.2, 0.28, 1, [0.05, 0.28, 0.24], flash, fc);
      this.drawCelPart(this.meshes.wing, this.part(this.matRoot, 0.26, 1.32, -0.2, 0.15, 0.35 - flap, 0, 0.95, 1.15, 1.0), 0.12, 0.2, 0.28, 1, [0.05, 0.28, 0.24], flash, fc);
      // Red Tengu beak mask
      this.drawCelPart(this.meshes.sphere, this.part(this.matRoot, 0, 1.66, 0, 0, 0, 0, 0.42, 0.44, 0.42), 0.86, 0.18, 0.2, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.cone, this.part(this.matRoot, 0, 1.64, 0.32, Math.PI * 0.5, 0, 0, 0.16, 0.42, 0.16), 0.92, 0.22, 0.2, 1, emBase, flash, fc);
      // Wind spear
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 0.45, 1.15, 0.28, Math.PI * 0.46, 0, 0, 0.08, 2.35, 0.08), 0.28, 0.92, 0.72, 1, [0.1, 0.48, 0.36], flash, fc);
    } else {
      // Multi-Phase Demon Shogun Boss (golden crescent kabuto, sode armor, tattered cape, giant odachi)
      const phaseGlow: [number, number, number] = e.phase === 1 ? [0.95, 0.16, 0.24] : e.phase === 2 ? [0.68, 0.25, 1.0] : [1.0, 0.88, 0.38];
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.28, 0.46, 0, leg * 0.65, 0, 0, 0.32, 0.88, 0.34), 0.12, 0.08, 0.14, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.28, 0.46, 0, -leg * 0.65, 0, 0, 0.32, 0.88, 0.34), 0.12, 0.08, 0.14, 1, emBase, Math.max(flash, tFlash), fc);
      // Heavy lamellar torso & broad sode pauldrons
      this.drawCelPart(this.meshes.taperBox, this.part(this.matRoot, 0, 1.24, 0, 0.06, 0, 0, 0.94, 0.92, 0.56), 0.18, 0.1, 0.18, 1, emBase, Math.max(flash, tFlash), fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.28, 0.06, 0, 0, 0, 0.98, 0.42, 0.58), 0.58, 0.1, 0.16, 1, [phaseGlow[0] * 0.2, phaseGlow[1] * 0.2, phaseGlow[2] * 0.2], flash, fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.64, 1.5, 0, 0, 0, 0.36, 0.48, 0.52, 0.52), 0.72, 0.12, 0.18, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.64, 1.5, 0, 0, 0, -0.36, 0.48, 0.52, 0.52), 0.72, 0.12, 0.18, 1, emBase, flash, fc);
      // Billowing cape
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.0, -0.42, 0.22 + Math.sin(this.time * 4) * 0.08, 0, 0, 0.96, 1.38, 0.08), 0.5, 0.06, 0.12, 1, emBase, flash, fc);
      // Kabuto helmet + grand crescent gold horns
      this.drawCelPart(this.meshes.sphere, this.part(this.matRoot, 0, 1.88, 0, 0, 0, 0, 0.52, 0.48, 0.52), 0.12, 0.08, 0.14, 1, emBase, flash, fc);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 1.84, 0.26, 0, 0, 0, 0.32, 0.08, 0.06), phaseGlow[0], phaseGlow[1], phaseGlow[2], 1, phaseGlow, flash, fc, false);
      this.drawCelPart(this.meshes.horn, this.part(this.matRoot, -0.18, 2.08, 0.2, 0.2, -0.35, 0.62, 0.34, 0.85, 0.34), 0.96, 0.78, 0.24, 1, [0.35, 0.22, 0], flash, fc);
      this.drawCelPart(this.meshes.horn, this.part(this.matRoot, 0.18, 2.08, 0.2, 0.2, 0.35, -0.62, 0.34, 0.85, 0.34), 0.96, 0.78, 0.24, 1, [0.35, 0.22, 0], flash, fc);
      // Giant Glowing Odachi Greatsword
      const sw = e.state === 'telegraph' ? -1.3 : e.state === 'attack' ? 1.4 : 0.22;
      this.drawCelPart(this.meshes.greatBlade, this.part(this.matRoot, 0.62, 1.25, 0.4, Math.PI * 0.45 + sw * 0.75, 0, -0.25, 1.15, 2.55, 1.15), phaseGlow[0], phaseGlow[1], phaseGlow[2], 1, phaseGlow, flash, fc, true, 0.032, 0);
    }

    // Subtle unboxed armor-break halo ring for readability
    if (e.armorBreakTimer > 0) {
      m4ComposeTRS(this.matPart, e.x, e.y + spec.height + 0.35, e.z, this.time * 4, 0.3, 0, 0.45, 0.45, 0.1);
      this.drawCelPart(this.meshes.box, this.matPart, 0.3, 0.9, 1, 1, [0.3, 0.9, 1], 0, [1, 1, 1], false);
    }
  }

  private drawProp(prop: PropDef) {
    const s = prop.scale;
    const z: [number, number, number] = [0, 0, 0];
    const w: [number, number, number] = [1, 1, 1];
    m4ComposeTRS(this.matRoot, prop.x, prop.y, prop.z, prop.yaw, 0, 0, s, s, s);

    if (prop.kind === 'torii') {
      const red: [number, number, number] = [0.76, 0.12, 0.14];
      const dark: [number, number, number] = [0.14, 0.08, 0.12];
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, -3.4, 3.8, 0, 0, 0, 0, 0.72, 7.6, 0.72), red[0], red[1], red[2], 1, [0.12, 0.02, 0.02], 0, w, true, 0.045);
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 3.4, 3.8, 0, 0, 0, 0, 0.72, 7.6, 0.72), red[0], red[1], red[2], 1, [0.12, 0.02, 0.02], 0, w, true, 0.045);
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, -3.4, 0.55, 0, 0, 0, 0, 1.05, 1.1, 1.05), dark[0], dark[1], dark[2], 1, z, 0, w);
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 3.4, 0.55, 0, 0, 0, 0, 1.05, 1.1, 1.05), dark[0], dark[1], dark[2], 1, z, 0, w);
      // Lower tie beam (nuki)
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 6.2, 0, 0, 0, 0, 8.8, 0.55, 0.52), red[0], red[1], red[2], 1, [0.12, 0.02, 0.02], 0, w);
      // Curved upper beam (kasagi)
      this.drawCelPart(this.meshes.toriiTop, this.part(this.matRoot, 0, 7.55, 0, 0, 0, 0, 5.4, 1.9, 1.25), dark[0], dark[1], dark[2], 1, z, 0, w);
      // Center tablet (gakuzuka)
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 6.95, 0.04, 0, 0, 0, 1.05, 1.2, 0.25), 0.94, 0.72, 0.2, 1, [0.25, 0.14, 0.02], 0, w);
    } else if (prop.kind === 'lantern') {
      const glowC: [number, number, number] = this.arena === 'shrine' ? [0.35, 1.0, 0.85] : [1.0, 0.65, 0.24];
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 0, 0.95, 0, 0, 0, 0, 0.42, 1.9, 0.42), 0.36, 0.34, 0.44, 1, z, 0, w);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 2.05, 0, 0, 0, 0, 0.58, 0.62, 0.58), glowC[0], glowC[1], glowC[2], 1, glowC, 0, w, false, 0.03, 0);
      this.drawCelPart(this.meshes.cone, this.part(this.matRoot, 0, 2.58, 0, 0, 0, 0, 1.22, 0.58, 1.22), 0.28, 0.24, 0.34, 1, z, 0, w);
    } else if (prop.kind === 'bamboo') {
      const sway = Math.sin(this.time * 1.4 + prop.x * 0.2) * 0.04;
      this.drawCelPart(this.meshes.cylinder, this.part(this.matRoot, 0, 6.0, 0, sway, 0, sway * 0.6, 0.42, 12.0, 0.42), 0.14, 0.42, 0.3, 1, [0.02, 0.07, 0.04], 0, w);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.9, 8.6, 0.2, sway, 0.4, -0.28, 2.5, 0.14, 0.72), 0.12, 0.36, 0.26, 1, z, 0, w, false);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, -0.8, 9.8, -0.2, sway, -0.5, 0.32, 2.3, 0.14, 0.68), 0.12, 0.32, 0.24, 1, z, 0, w, false);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0.4, 7.1, -0.5, sway, 1.2, -0.35, 2.1, 0.12, 0.62), 0.14, 0.38, 0.26, 1, z, 0, w, false);
    } else if (prop.kind === 'pillar') {
      const col: [number, number, number] = this.arena === 'shrine' ? [0.22, 0.42, 0.46] : [0.22, 0.14, 0.16];
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 3.2, 0, 0, 0, 0, 1.15, 6.4, 1.15), col[0], col[1], col[2], 1, z, 0, w);
      this.drawCelPart(this.meshes.box, this.part(this.matRoot, 0, 6.5, 0, 0, 0, 0, 1.65, 0.55, 1.65), col[0] * 1.25, col[1] * 1.25, col[2] * 1.25, 1, this.arena === 'shrine' ? [0.1, 0.38, 0.32] : [0.32, 0.08, 0.04], 0, w);
    } else if (prop.kind === 'roofBeam') {
      this.drawCelPart(this.meshes.toriiTop, this.part(this.matRoot, 0, 1.2, 0, 0, 0, 0, 14, 2.2, 1.8), 0.18, 0.12, 0.16, 1, [0.16, 0.05, 0.02], 0, w);
    } else {
      const rc: [number, number, number] = this.arena === 'shrine' ? [0.2, 0.34, 0.42] : [0.22, 0.18, 0.28];
      this.drawCelPart(this.meshes.rock, this.part(this.matRoot, 0, 0.6, 0, 0, 0, 0, 1.4, 1.8, 1.4), rc[0], rc[1], rc[2], 1, z, 0, w);
    }
  }

  // Crisp 2D Anime Speed Lines + Impact Flash Overlay
  private renderOverlayFx() {
    const ctx = this.fxCtx;
    const w = this.cssW, h = this.cssH;
    ctx.clearRect(0, 0, w, h);

    if (this.speedLinesAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = this.speedLinesAlpha * 0.72;
      ctx.strokeStyle = this.speedLinesColor;
      const cx = w * 0.5, cy = h * 0.5;
      const outer = Math.hypot(cx, cy) * 1.05;
      const count = 28;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.sin(this.time * 45 + i) * 0.06;
        const inner = outer * (0.42 + ((i * 37) % 10) * 0.025);
        ctx.lineWidth = 1.5 + (i % 3) * 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.flashFrameTimer > 0) {
      ctx.fillStyle = this.flashFrameColor;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.alive && e.kind === 'shogun') || null;
    const lockTarget = this.manualLockEnabled
      ? this.enemies.find((e) => e.id === this.targetLockId && e.alive) || null
      : softLockSelect(this.enemies, this.px, this.pz, this.pYaw, 18, null);
    let lockScreen = { x: -999, y: -999, visible: false, isBoss: false };
    if (lockTarget && this.mode === 'playing') {
      const p = projectToScreen(this.matVP, lockTarget.x, lockTarget.y + ENEMY_ARCHETYPES[lockTarget.kind].height * 0.62, lockTarget.z, this.cssW, this.cssH);
      lockScreen = { x: p.x, y: p.y, visible: p.visible, isBoss: lockTarget.kind === 'shogun' };
    }

    const projectedPopups = this.popups.map((p) => {
      const sp = projectToScreen(this.matVP, p.x, p.y + (p.life / p.maxLife) * 1.25, p.z, this.cssW, this.cssH);
      return { id: p.id, x: sp.x, y: sp.y, text: p.text, color: p.color, isCrit: p.isCrit };
    }).filter((p) => p.x > -40 && p.x < this.cssW + 40 && p.y > -40 && p.y < this.cssH + 40);

    this.onHud({
      mode: this.mode,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      ghostHp: Math.round(this.ghostHp),
      chakra: Math.round(this.chakra),
      maxChakra: this.maxChakra,
      wave: this.wave,
      arena: this.arena,
      enemiesRemaining: this.enemies.filter((e) => e.alive).length,
      score: Math.round(this.score),
      bestScore: Math.max(this.save.bestScore, Math.round(this.score)),
      bestWave: Math.max(this.save.bestWave, this.wave),
      souls: this.save.souls,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      styleRank: this.styleRank,
      stylePoints: Math.round(this.stylePoints),
      targetLocked: this.manualLockEnabled,
      muted: this.audio.isMuted(),
      introProgress: Math.min(1, this.introTimer / this.INTRO_DURATION),
      bannerText: this.bannerText,
      bannerId: this.bannerId,
      bossName: boss ? ENEMY_ARCHETYPES.shogun.name : null,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      bossPhase: boss ? boss.phase : 1,
      chargeRatio: this.isChargingAttack ? Math.min(1, this.attackCharge / 0.25) : 0,
      parryReady: this.parryCooldown <= 0,
      counterWindow: this.counterWindow > 0,
      clonesActive: this.clones.filter((c) => c.active).length,
      cooldowns: { ...this.jutsuCd },
      dashCooldown: this.dashCooldown,
      parryCooldown: this.parryCooldown,
      lockScreen,
      popups: projectedPopups,
      waveClearReward: this.waveClearReward,
      runStats: {
        wave: this.wave,
        score: Math.round(this.score),
        kills: this.runKills,
        maxCombo: this.runMaxCombo,
        parries: this.runParries,
        soulsEarned: this.runSoulsEarned,
      },
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundBlur);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
  }
}

// Procedural Web Audio API SFX & Dynamic Shamisen + Taiko battle music engine.
// Music escalates in tempo & percussion layers as Style Rank climbs (D -> SSS).

import type { StyleRank } from './rules';

// Japanese Hirajoshi scale frequencies (D minor pentatonic variant)
const SHAMISEN_SCALE = [
  146.83, // D3
  164.81, // E3
  174.61, // F3
  220.0,  // A3
  233.08, // Bb3
  293.66, // D4
  329.63, // E4
  349.23, // F4
  440.0,  // A4
  466.16, // Bb4
  587.33, // D5
];

const RANK_LEVEL: Record<StyleRank, number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SSS: 5,
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private step = 0;
  private muted = false;
  private playingMusic = false;
  private styleRank: StyleRank = 'D';
  private isBoss = false;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.8);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      if (this.playingMusic) this.startMusicLoop();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setCombatState(playing: boolean, rank: StyleRank, boss: boolean) {
    this.styleRank = rank;
    this.isBoss = boss;
    if (playing && !this.playingMusic) {
      this.playingMusic = true;
      this.startMusicLoop();
    } else if (!playing && this.playingMusic) {
      this.playingMusic = false;
      this.stopMusicLoop();
    }
  }

  private startMusicLoop() {
    this.stopMusicLoop();
    if (!this.ctx || !this.playingMusic) return;
    const tick = () => {
      if (!this.playingMusic || !this.ctx) return;
      const lvl = RANK_LEVEL[this.styleRank];
      const bpm = 122 + lvl * 8 + (this.isBoss ? 14 : 0);
      const stepMs = (60000 / bpm) / 2; // 8th notes
      this.playMusicStep(this.step, lvl);
      this.step = (this.step + 1) % 32;
      this.musicTimer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  private stopMusicLoop() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(step: number, rankLvl: number) {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Taiko drum foundation
    const beat = step % 8;
    if (beat === 0 || beat === 4 || (rankLvl >= 2 && beat === 6)) {
      this.taiko(now, beat === 0 ? 0.24 : 0.16, beat === 0 ? 58 : 74);
    }
    if (rankLvl >= 3 && (beat === 2 || beat === 5 || beat === 7)) {
      this.rimClick(now, 0.08);
    }
    if (this.isBoss && step % 16 === 0) {
      this.taiko(now, 0.3, 44);
    }

    // Shamisen driving Hirajoshi riff
    const patternA = [0, 0, 3, 2, 5, 3, 4, 2, 0, 0, 6, 5, 8, 6, 5, 3];
    const patternB = [5, 3, 2, 3, 5, 8, 9, 8, 6, 5, 3, 2, 0, 3, 2, 0];
    const pat = step < 16 ? patternA : patternB;
    const playNote = step % 2 === 0 || rankLvl >= 1;
    if (playNote) {
      const idx = pat[step % 16];
      const freq = SHAMISEN_SCALE[Math.min(SHAMISEN_SCALE.length - 1, idx + (rankLvl >= 4 && step % 4 === 2 ? 1 : 0))];
      this.shamisen(now, freq, step % 2 === 0 ? 0.12 : 0.08);
    }
    // High octave shamisen accent on S/SSS or Boss
    if ((rankLvl >= 4 || this.isBoss) && step % 4 === 3) {
      const f = SHAMISEN_SCALE[8 + (step % 3)];
      this.shamisen(now, f, 0.075);
    }
  }

  private taiko(t: number, vol: number, pitch: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.9, t);
    osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, t + 0.32);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  private rimClick(t: number, vol: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1850;
    filt.Q.value = 4.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.05);
  }

  private shamisen(t: number, freq: number, vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 1.015, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.025);
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freq * 3.8, t);
    filt.frequency.exponentialRampToValueAtTime(freq * 1.4, t + 0.14);
    filt.Q.value = 1.6;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  // SFX: Crisp steel katana whoosh
  playSlash(comboIdx: number, isHeavy = false) {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    const base = (isHeavy ? 620 : 980) + comboIdx * 95 + (Math.random() - 0.5) * 140;
    filt.frequency.setValueAtTime(base * 2.2, now);
    filt.frequency.exponentialRampToValueAtTime(base * 0.45, now + (isHeavy ? 0.24 : 0.14));
    filt.Q.value = isHeavy ? 2.2 : 3.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isHeavy ? 0.36 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.25 : 0.15));
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);

    if (isHeavy) {
      this.taiko(now, 0.22, 66);
    }
  }

  // SFX: Punchy anime hit impact thud + crisp slice crack
  playHit(isCrit = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const pitch = (isCrit ? 155 : 195) * (0.94 + Math.random() * 0.12);
    osc.frequency.setValueAtTime(pitch * 1.6, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (isCrit ? 0.18 : 0.1));
    gain.gain.setValueAtTime(isCrit ? 0.45 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.19 : 0.11));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);

    if (isCrit && this.noiseBuf) {
      this.rimClick(now, 0.22);
    }
  }

  // SFX: Resonant metallic parry clang
  playParry() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1180, 1780, 2650];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'square' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.94, now + 0.55);
      gain.gain.setValueAtTime(0.18 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.6);
    }
    this.taiko(now, 0.34, 88);
  }

  // SFX: Shadow dash wind burst
  playDash() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(1400, now);
    filt.frequency.exponentialRampToValueAtTime(320, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  // SFX: Kunai metallic whistle
  playKunai() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // SFX: Fire Style roar
  playFire() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(920, now);
    filt.frequency.exponentialRampToValueAtTime(160, now + 0.55);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.6);
    this.taiko(now, 0.34, 54);
  }

  // SFX: Lightning Style thunderclap crack
  playThunder() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(3400, now);
    filt.frequency.exponentialRampToValueAtTime(180, now + 0.42);
    filt.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.48);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.2);
    og.gain.setValueAtTime(0.22, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  // SFX: Wind crescent swoosh
  playWind() {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(650 + i * 280, t);
      filt.frequency.exponentialRampToValueAtTime(2100 + i * 200, t + 0.16);
      filt.Q.value = 2.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.22);
    }
  }

  // SFX: Shadow clone jutsu puff + chime
  playClone() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.taiko(now, 0.3, 96);
    this.shamisen(now + 0.05, 440, 0.2);
    this.shamisen(now + 0.14, 587.33, 0.22);
  }

  // SFX: Telegraph warning glint
  playTelegraph() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // SFX: Player hurt
  playHurt() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.taiko(now, 0.42, 48);
    if (this.noiseBuf) this.rimClick(now, 0.25);
  }

  // SFX: Wave clear / Boss horn
  playHorn(isBoss = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isBoss ? 82 : 146.83, now);
    osc.frequency.linearRampToValueAtTime(isBoss ? 73.4 : 220, now + 0.5);
    filt.type = 'lowpass';
    filt.frequency.value = isBoss ? 420 : 880;
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  dispose() {
    this.stopMusicLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

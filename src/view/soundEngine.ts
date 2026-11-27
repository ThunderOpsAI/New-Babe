import { SignatureTheme } from '../core/expansionConfig';

export interface AudioMixSettings {
  readonly musicEnabled: boolean;
  readonly musicVolume: number; // 0..1
  readonly sfxEnabled: boolean;
  readonly sfxVolume: number;   // 0..1
}

export const AUDIO_WARNING_LOW_AMMO_EVENT = 'audio-warning-low-ammo' as const;
export const AUDIO_PING_READY_EVENT = 'audio-ping-ready' as const;
export const AUDIO_PING_PLACE_EVENT = 'audio-ping-place' as const;

export interface LowAmmoWarningPayload {
  readonly remainingSlugs: number;
  readonly maxMagazine: number;
  readonly ratio: number;
}

export interface PingReadyPayload {
  readonly cooldownDurationSec: number;
  readonly triggerId: number;
}

export interface PingPlacePayload {
  readonly coords: { x: number; y: number };
  readonly banks: number;
  readonly projectedDamage: number;
}

export interface SoundEngineEventMap {
  [AUDIO_WARNING_LOW_AMMO_EVENT]: LowAmmoWarningPayload;
  [AUDIO_PING_READY_EVENT]: PingReadyPayload;
  [AUDIO_PING_PLACE_EVENT]: PingPlacePayload;
}

export type SoundEngineEvent = keyof SoundEngineEventMap;

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  musicEnabled: true,
  musicVolume: 0.45,
  sfxEnabled: true,
  sfxVolume: 0.8,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Procedural Web Audio synthesizer for Bank Shot:
 * - Dedicated SFX GainNode bus (pitch-ascending bounce chimes, theme packs,
 *   aiming clicks, sonar radar, slingshot, parry, proximity cues, fanfares).
 * - Dedicated Music GainNode bus with an adaptive, non-fatiguing procedural
 *   tactical/arcade synth bed that responds to SignatureTheme.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimerId: number | null = null;
  private musicStep = 0;

  private _musicEnabled = DEFAULT_AUDIO_MIX.musicEnabled;
  private _musicVolume = DEFAULT_AUDIO_MIX.musicVolume;
  private _sfxEnabled = DEFAULT_AUDIO_MIX.sfxEnabled;
  private _sfxVolume = DEFAULT_AUDIO_MIX.sfxVolume;
  private readonly eventListeners = new Map<
    SoundEngineEvent,
    Set<(payload: unknown) => void>
  >();

  muted = false;
  theme: SignatureTheme = 'cyberpunk';

  on<K extends SoundEngineEvent>(
    event: K,
    listener: (payload: SoundEngineEventMap[K]) => void,
  ): () => void {
    let set = this.eventListeners.get(event);
    if (!set) {
      set = new Set();
      this.eventListeners.set(event, set);
    }
    const wrapped = listener as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  emit<K extends SoundEngineEvent>(
    event: K,
    payload: SoundEngineEventMap[K],
  ): void {
    if (event === AUDIO_WARNING_LOW_AMMO_EVENT) {
      this.playLowAmmoWarningThud();
    } else if (event === AUDIO_PING_READY_EVENT) {
      this.playPingReadyChime();
    } else if (event === AUDIO_PING_PLACE_EVENT) {
      this.playPingPlaceClick();
    }
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        listener(payload);
      }
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(event, { detail: payload }));
    }
  }

  getAudioMix(): AudioMixSettings {
    return {
      musicEnabled: this._musicEnabled,
      musicVolume: this._musicVolume,
      sfxEnabled: this._sfxEnabled,
      sfxVolume: this._sfxVolume,
    };
  }

  setAudioMix(patch: Partial<AudioMixSettings>): void {
    if (patch.musicEnabled !== undefined) {
      this._musicEnabled = patch.musicEnabled;
    }
    if (patch.musicVolume !== undefined) {
      this._musicVolume = clamp01(patch.musicVolume);
    }
    if (patch.sfxEnabled !== undefined) {
      this._sfxEnabled = patch.sfxEnabled;
    }
    if (patch.sfxVolume !== undefined) {
      this._sfxVolume = clamp01(patch.sfxVolume);
    }

    // Keep legacy master mute cleared if user actively enables a channel
    if (this._musicEnabled || this._sfxEnabled) {
      this.muted = false;
    }

    if (this._musicEnabled && this._musicVolume > 0) {
      this.ensureAudioGraph();
      this.startMusicLoop();
    }
    this.syncBusGains();
  }

  /** Called on first user gesture so Web Audio unlocks and music begins cleanly. */
  unlock(): void {
    const ctx = this.ensureAudioGraph();
    if (!ctx) return;
    if (this._musicEnabled && this._musicVolume > 0) {
      this.startMusicLoop();
    }
    this.syncBusGains();
  }

  private ensureAudioGraph(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.ctx.destination);
        this.musicGain.connect(this.ctx.destination);
        this.syncBusGains(true);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureSfxContext(): AudioContext | null {
    if (this.muted || !this._sfxEnabled || this._sfxVolume <= 0.001) return null;
    const ctx = this.ensureAudioGraph();
    if (!ctx) return null;
    if (this._musicEnabled && this._musicVolume > 0 && this.musicTimerId === null) {
      this.startMusicLoop();
    }
    return ctx;
  }

  private syncBusGains(immediate = false): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const targetSfx = !this.muted && this._sfxEnabled ? this._sfxVolume : 0;
    const targetMusic = !this.muted && this._musicEnabled ? this._musicVolume : 0;

    if (this.sfxGain) {
      if (immediate) {
        this.sfxGain.gain.setValueAtTime(targetSfx, now);
      } else {
        this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.025);
      }
    }
    if (this.musicGain) {
      if (immediate) {
        this.musicGain.gain.setValueAtTime(targetMusic, now);
      } else {
        this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.06);
      }
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimerId !== null || typeof window === 'undefined') return;
    this.musicTimerId = window.setInterval(() => {
      this.scheduleMusicStep();
    }, 500);
  }

  private scheduleMusicStep(): void {
    if (
      !this.ctx ||
      !this.musicGain ||
      this.ctx.state !== 'running' ||
      this.muted ||
      !this._musicEnabled ||
      this._musicVolume <= 0.001
    ) {
      return;
    }

    const now = this.ctx.currentTime + 0.02;
    const step = this.musicStep++;

    // Subtle 16-step procedural tactical/arcade chord & bass progression
    const bar = Math.floor(step / 4) % 4;
    const beat = step % 4;

    // Root frequencies per bar (D minor 9 -> Bb maj7 -> G minor 7 -> A sus4)
    const bassRoots = [73.42, 58.27, 98.0, 110.0];
    const padChords: readonly (readonly number[])[] = [
      [293.66, 349.23, 440.0],
      [233.08, 293.66, 349.23],
      [196.0, 293.66, 392.0],
      [220.0, 293.66, 329.63],
    ];
    const arpOffsets = [0, 1, 2, 1];

    const root = bassRoots[bar];
    const chord = padChords[bar];

    if (this.theme === 'billiards') {
      // Warm jazz-lounge electric-piano pulse
      if (beat === 0) {
        for (const freq of chord) {
          this.playMusicVoice(this.ctx, now, freq, 1.4, 'sine', 0.028, 950);
        }
      }
      if (beat === 0 || beat === 2) {
        this.playMusicVoice(this.ctx, now, root * 2, 0.42, 'triangle', 0.04, 520);
      }
    } else if (this.theme === 'arcade') {
      // Crisp mellow retro synth pulse & gentle arpeggio
      const arpNote = chord[arpOffsets[beat]] * (beat === 3 ? 2 : 1);
      this.playMusicVoice(this.ctx, now, arpNote, 0.22, 'triangle', 0.032, 1600);
      if (beat === 0 || beat === 2) {
        this.playMusicVoice(this.ctx, now, root * (beat === 2 ? 1.5 : 1), 0.34, 'sawtooth', 0.024, 440);
      }
    } else {
      // Cyberpunk tactical: deep atmospheric sub-pulse + soft crystalline top arp
      if (beat === 0) {
        this.playMusicVoice(this.ctx, now, root, 0.92, 'sine', 0.055, 360);
        this.playMusicVoice(this.ctx, now, chord[0], 1.5, 'triangle', 0.018, 780);
        this.playMusicVoice(this.ctx, now, chord[2], 1.5, 'sine', 0.016, 980);
      } else if (beat === 2) {
        this.playMusicVoice(this.ctx, now, root * 1.5, 0.45, 'sine', 0.035, 420);
      }
      const shimmerFreq = chord[arpOffsets[beat]] * 2;
      this.playMusicVoice(this.ctx, now, shimmerFreq, 0.3, 'sine', 0.015, 1400);
    }
  }

  private playMusicVoice(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    cutoffHz: number,
  ): void {
    if (!this.musicGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);
    filter.Q.setValueAtTime(0.8, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.06, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  playShotAndBanks(bankCount: number, hadShatter: boolean, hadBlocked: boolean): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseOsc: OscillatorType =
      this.theme === 'billiards'
        ? 'sine'
        : this.theme === 'arcade'
          ? 'square'
          : 'triangle';

    // Launch thump / cue strike
    if (this.theme === 'billiards') {
      this.playTone(ctx, now, 320, 110, 0.05, 'triangle', 0.14);
    } else {
      this.playTone(ctx, now, 180, 95, 0.09, baseOsc, 0.15);
    }

    const scale =
      this.theme === 'arcade'
        ? [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66]
        : [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    const bounces = Math.min(bankCount, scale.length);
    for (let i = 0; i < bounces; i++) {
      const t = now + 0.045 + i * 0.055;
      const freq = scale[i];
      const pan = ((i % 3) - 1) * 0.55; // Stereo-panned ricochet sweep (Item 68)
      this.playTone(ctx, t, freq, freq * 1.015, 0.15, baseOsc, 0.12, pan);
      if (i >= 2) {
        this.playTone(ctx, t, freq * 2, freq * 2, 0.1, 'sine', 0.055, -pan * 0.5);
      }
    }

    if (hadShatter) {
      const t = now + 0.08 + bounces * 0.04;
      this.playTone(ctx, t, 880, 220, 0.18, 'sawtooth', 0.085);
      this.playTone(ctx, t + 0.02, 1320, 440, 0.12, 'square', 0.05);
    }

    if (hadBlocked) {
      const t = now + 0.07 + bounces * 0.04;
      this.playTone(ctx, t, 420, 380, 0.15, 'square', 0.075);
    }
  }

  playSwitchActivated(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 587.33, 880, 0.18, 'triangle', 0.13);
  }

  playGateUnlocked(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 329.63, 659.25, 0.25, 'triangle', 0.15);
    this.playTone(ctx, now + 0.09, 493.88, 987.77, 0.32, 'sine', 0.14);
  }

  playAmmoPickup(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 520, 780, 0.1, 'sine', 0.1);
  }

  playTacticalPing(dismissed = false): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (dismissed) {
      this.playTone(ctx, now, 680, 440, 0.09, 'sine', 0.065);
    } else {
      this.playTone(ctx, now, 740, 1110, 0.11, 'sine', 0.075);
      this.playTone(ctx, now + 0.045, 1110, 1480, 0.12, 'triangle', 0.045);
    }
  }

  playPrecisionClick(highPitch = false): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, highPitch ? 1480 : 960, highPitch ? 1200 : 720, 0.032, 'triangle', 0.045);
  }

  playCameraShutter(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 1200, 320, 0.045, 'square', 0.055);
    this.playTone(ctx, now + 0.04, 900, 260, 0.05, 'triangle', 0.045);
  }

  playSonarPing(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 1046.5, 1046.5, 0.24, 'sine', 0.055);
  }

  playDangerThrum(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 78, 52, 0.14, 'sine', 0.085);
  }

  /**
   * Context-aware subtle audio cue for encroaching enemies.
   * Uses gentle low-volume stereo-panned pulses so the player perceives
   * direction and urgency without visual distraction or audio fatigue.
   */
  playProximityCue(
    urgency: 'caution' | 'critical',
    intensity: number,
    stereoPan: number,
  ): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clampedIntensity = Math.max(0.1, Math.min(1, intensity));
    const pan = Math.max(-0.85, Math.min(0.85, stereoPan));

    if (urgency === 'caution') {
      const vol = 0.022 + clampedIntensity * 0.024;
      const baseFreq =
        this.theme === 'billiards'
          ? 128
          : this.theme === 'arcade'
            ? 196
            : 146;
      const oscType: OscillatorType = this.theme === 'arcade' ? 'triangle' : 'sine';
      this.playTone(ctx, now, baseFreq, baseFreq * 0.82, 0.16, oscType, vol, pan);
      this.playTone(ctx, now + 0.02, baseFreq * 2.5, baseFreq * 2.35, 0.09, 'sine', vol * 0.38, pan);
    } else {
      const vol = 0.036 + clampedIntensity * 0.028;
      const f1 = this.theme === 'arcade' ? 240 : 175;
      const f2 = this.theme === 'arcade' ? 310 : 225;
      this.playTone(ctx, now, f1, f1 * 0.78, 0.11, 'sine', vol, pan);
      this.playTone(ctx, now + 0.125, f2, f2 * 0.85, 0.13, 'triangle', vol * 0.82, pan);
    }
  }

  playSpecialEffect(
    kind:
      | 'slingshot'
      | 'resonance'
      | 'parry'
      | 'tilt'
      | 'vector_snap'
      | 'bounty'
      | 'rhythm'
      | 'graze'
      | 'conduit',
  ): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    switch (kind) {
      case 'slingshot':
        this.playTone(ctx, now, 260, 820, 0.12, 'square', 0.08);
        break;
      case 'resonance':
        this.playTone(ctx, now, 220, 1320, 0.28, 'sawtooth', 0.095);
        this.playTone(ctx, now + 0.08, 440, 1760, 0.3, 'triangle', 0.08);
        break;
      case 'parry':
        this.playTone(ctx, now, 1480, 880, 0.2, 'sawtooth', 0.1);
        this.playTone(ctx, now + 0.03, 2093, 1567, 0.24, 'sine', 0.085);
        break;
      case 'tilt':
        this.playTone(ctx, now, 115, 58, 0.2, 'sawtooth', 0.11);
        break;
      case 'vector_snap':
        this.playTone(ctx, now, 620, 1240, 0.14, 'triangle', 0.095);
        break;
      case 'bounty':
        [880, 1108.73, 1318.51, 1760].forEach((f, i) =>
          this.playTone(ctx, now + i * 0.04, f, f, 0.16, 'sine', 0.075),
        );
        break;
      case 'rhythm':
        this.playTone(ctx, now, 1760, 2200, 0.06, 'triangle', 0.07);
        break;
      case 'graze':
        this.playTone(ctx, now, 1380, 1960, 0.14, 'sawtooth', 0.055);
        break;
      case 'conduit':
        this.playTone(ctx, now, 340, 1020, 0.22, 'sawtooth', 0.075);
        break;
    }
  }

  playChainAnnouncer(bankCount: number): void {
    const ctx = this.ensureSfxContext();
    if (!ctx || bankCount < 2) return;
    const now = ctx.currentTime;
    const osc: OscillatorType =
      this.theme === 'billiards'
        ? 'sine'
        : this.theme === 'arcade'
          ? 'square'
          : 'triangle';
    const delay = 0.08 + Math.min(bankCount, 5) * 0.045;
    if (bankCount === 2) {
      this.playTone(ctx, now + delay, 523.25, 523.25, 0.22, 'sine', 0.08);
      this.playTone(ctx, now + delay + 0.055, 783.99, 783.99, 0.28, osc, 0.07);
    } else if (bankCount === 3) {
      this.playTone(ctx, now + delay, 587.33, 587.33, 0.2, 'sine', 0.085);
      this.playTone(ctx, now + delay + 0.05, 739.99, 739.99, 0.22, osc, 0.075);
      this.playTone(ctx, now + delay + 0.1, 1174.66, 1174.66, 0.34, 'sine', 0.08);
    } else {
      const notes = [659.25, 830.61, 987.77, 1318.51];
      notes.forEach((freq, idx) => {
        this.playTone(
          ctx,
          now + delay + idx * 0.045,
          freq,
          freq * 1.01,
          0.32,
          idx % 2 === 0 ? 'sine' : osc,
          0.075,
        );
      });
    }
  }

  playRoomCleared(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(ctx, now + i * 0.08, freq, freq, 0.28, 'triangle', 0.12);
    });
  }

  playRoomFailed(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 220, 150, 0.22, 'sawtooth', 0.09);
    this.playTone(ctx, now + 0.14, 150, 105, 0.3, 'sawtooth', 0.09);
  }

  // ---- Batch 2 Procedural WebAudio Synthesis (Items 76–125) ----

  playCrystalChime(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 1318.5, 1760, 0.22, 'sine', 0.08);
    this.playTone(ctx, now + 0.04, 1975.5, 2093, 0.2, 'triangle', 0.06);
  }

  playHarpGlissando(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((f, i) => this.playTone(ctx, now + i * 0.035, f, f * 1.01, 0.18, 'triangle', 0.07));
  }

  playDopplerRoar(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 180, 620, 0.18, 'sawtooth', 0.08);
    this.playTone(ctx, now + 0.18, 620, 140, 0.24, 'sawtooth', 0.07);
  }

  playChoralSting(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f) => this.playTone(ctx, now, f, f, 0.45, 'sine', 0.06));
  }

  playBassDrop(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 140, 38, 0.38, 'sine', 0.16);
  }

  playServoWhir(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 320, 540, 0.14, 'square', 0.05);
  }

  playAnvilClang(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 880, 440, 0.32, 'triangle', 0.12);
    this.playTone(ctx, now, 1320, 660, 0.25, 'sine', 0.08);
  }

  playCashRegister(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 1046.5, 1046.5, 0.08, 'sine', 0.09);
    this.playTone(ctx, now + 0.07, 1567.98, 1567.98, 0.18, 'sine', 0.1);
  }

  /** Item 120: Tactile Synth Foley by incidence angle (shallow = metallic zing, 90° = woody thud) */
  playTactileBounce(incidenceAngleDeg: number): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(90, incidenceAngleDeg));
    const shallowFactor = 1 - clamped / 90;
    const freq = 140 + shallowFactor * 980;
    const type: OscillatorType = shallowFactor > 0.5 ? 'triangle' : 'sine';
    this.playTone(ctx, now, freq, freq * 0.72, 0.09, type, 0.09);
  }

  playFireworkBurst(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 420, 1200, 0.14, 'sine', 0.08);
    this.playTone(ctx, now + 0.14, 980, 240, 0.26, 'sawtooth', 0.09);
  }

  /** Subtle deep shimmer cue when entering or restarting 0.25x slow-motion replay. */
  playSlowMoCue(entering = true): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (entering) {
      this.playTone(ctx, now, 480, 160, 0.28, 'sine', 0.085);
      this.playTone(ctx, now + 0.06, 720, 240, 0.26, 'triangle', 0.055);
    } else {
      this.playTone(ctx, now, 220, 520, 0.16, 'sine', 0.07);
    }
  }

  /**
   * Subtle, low-frequency 'thud' triggered by the 'audio-warning-low-ammo' event
   * when remaining slugs enter the <20% ammo crisis threshold.
   */
  playLowAmmoWarningThud(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const destination = this.sfxGain ?? ctx.destination;

    // Warm low-passed sub-thud body
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.17);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, now);
    filter.Q.setValueAtTime(1.1, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + 0.21);

    // Subtle damped triangle transient for tactile weight
    this.playTone(ctx, now, 155, 62, 0.095, 'triangle', 0.055);
  }

  /**
   * Sharp, high-frequency chime triggered by the 'audio-ping-ready' event
   * when the tactical Ping Cooldown radial completes.
   */
  playPingReadyChime(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const destination = this.sfxGain ?? ctx.destination;

    // High-pass sheen filter for crisp bell-like clarity without muddiness
    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(1400, now);
    hpFilter.Q.setValueAtTime(0.7, now);
    hpFilter.connect(destination);

    // Primary sharp chime strike (E7 -> slight shimmer lift)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(2637.02, now);
    osc1.frequency.exponentialRampToValueAtTime(2656, now + 0.14);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.095, now + 0.004);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.165);
    osc1.connect(gain1);
    gain1.connect(hpFilter);
    osc1.start(now);
    osc1.stop(now + 0.18);

    // Crisp harmonic overtone sparkle (B7, slight offset for crystalline ring)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(3951.07, now + 0.02);
    gain2.gain.setValueAtTime(0.0001, now + 0.02);
    gain2.gain.linearRampToValueAtTime(0.06, now + 0.024);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    osc2.connect(gain2);
    gain2.connect(hpFilter);
    osc2.start(now + 0.02);
    osc2.stop(now + 0.225);

    // Ultra-short metallic transient click for sharp attack definition
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(5274.04, now);
    gain3.gain.setValueAtTime(0.0001, now);
    gain3.gain.linearRampToValueAtTime(0.032, now + 0.002);
    gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc3.connect(gain3);
    gain3.connect(hpFilter);
    osc3.start(now);
    osc3.stop(now + 0.055);
  }

  /**
   * Satisfying, low-pitch mechanical click triggered by the 'audio-ping-place' event
   * when a tactical ping is placed on the arena, distinct from the high-frequency
   * 'audio-ping-ready' chime.
   */
  playPingPlaceClick(): void {
    const ctx = this.ensureSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const destination = this.sfxGain ?? ctx.destination;

    // Low-pass filter keeps the click warm, grounded, and distinctly low-pitched
    const lpFilter = ctx.createBiquadFilter();
    lpFilter.type = 'lowpass';
    lpFilter.frequency.setValueAtTime(540, now);
    lpFilter.Q.setValueAtTime(1.8, now);
    lpFilter.connect(destination);

    // Primary tactile switch snap (235 Hz -> 88 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(235, now);
    osc1.frequency.exponentialRampToValueAtTime(88, now + 0.048);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.14, now + 0.003);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.056);
    osc1.connect(gain1);
    gain1.connect(lpFilter);
    osc1.start(now);
    osc1.stop(now + 0.065);

    // Warm low-end body thump (142 Hz -> 64 Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(142, now);
    osc2.frequency.exponentialRampToValueAtTime(64, now + 0.07);
    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(0.11, now + 0.004);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.082);
    osc2.connect(gain2);
    gain2.connect(lpFilter);
    osc2.start(now);
    osc2.stop(now + 0.09);

    // Crisp micro-detent transient for mechanical click definition
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'square';
    osc3.frequency.setValueAtTime(380, now);
    osc3.frequency.exponentialRampToValueAtTime(150, now + 0.016);
    gain3.gain.setValueAtTime(0.0001, now);
    gain3.gain.linearRampToValueAtTime(0.038, now + 0.002);
    gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    osc3.connect(gain3);
    gain3.connect(lpFilter);
    osc3.start(now);
    osc3.stop(now + 0.026);
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    pan = 0,
  ): void {
    const destination = this.sfxGain ?? ctx.destination;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), startTime);
      gain.connect(panner);
      panner.connect(destination);
    } else {
      gain.connect(destination);
    }
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  dispose(): void {
    this.eventListeners.clear();
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.sfxGain = null;
      this.musicGain = null;
    }
  }
}

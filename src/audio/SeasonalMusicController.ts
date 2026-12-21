import { resolvePublicAsset } from '../router.ts';
import type { SeasonId } from '../seasons/seasonConfigs.ts';

export type MusicStatus = 'idle' | 'playing' | 'muted';

export interface SeasonalNoteEvent {
  freq: number;
  bassFreq?: number;
  beats: number;
}

export interface SeasonalMusicTheme {
  label: string;
  beatMs: number;
  filterHz: number;
  overtoneRatio: number;
  overtoneGain: number;
  attackSec: number;
  decayMult: number;
  padIntervalMs: number;
  padChords: number[][];
  notes: SeasonalNoteEvent[];
}

export const SEASONAL_THEMES: Record<SeasonId, SeasonalMusicTheme> = {
  // Xuân — Sakura Harp (D Major Pentatonic, airy and delicate)
  spring: {
    label: 'Sakura Harp',
    beatMs: 390,
    filterHz: 4200,
    overtoneRatio: 2,
    overtoneGain: 0.14,
    attackSec: 0.012,
    decayMult: 2.15,
    padIntervalMs: 3600,
    padChords: [
      [293.66, 369.99, 440.0],  // Dmaj
      [246.94, 369.99, 440.0],  // Bm7
      [196.0, 293.66, 369.99],  // Gmaj7
      [220.0, 329.63, 440.0],   // Aadd9
    ],
    notes: [
      { freq: 587.33, bassFreq: 146.83, beats: 1 }, // D5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 739.99, beats: 1 },                   // F#5
      { freq: 880.0, beats: 1.5 },                  // A5
      { freq: 739.99, beats: 0.5 },                 // F#5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 587.33, beats: 2 },                   // D5
      { freq: 493.88, bassFreq: 123.47, beats: 1 }, // B4
      { freq: 587.33, beats: 1 },                   // D5
      { freq: 739.99, beats: 1 },                   // F#5
      { freq: 880.0, beats: 1 },                    // A5
      { freq: 987.77, beats: 1.5 },                 // B5
      { freq: 880.0, beats: 0.5 },                  // A5
      { freq: 739.99, bassFreq: 196.0, beats: 2 },  // F#5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 587.33, beats: 1 },                   // D5
      { freq: 659.25, bassFreq: 220.0, beats: 2 },  // E5
      { freq: 0, beats: 1 },
    ],
  },

  // Hạ — Sunlit Kalimba / Marimba (G Major, bright and uplifting)
  summer: {
    label: 'Sunlit Kalimba',
    beatMs: 350,
    filterHz: 3600,
    overtoneRatio: 3,
    overtoneGain: 0.1,
    attackSec: 0.008,
    decayMult: 1.55,
    padIntervalMs: 3200,
    padChords: [
      [196.0, 246.94, 293.66],  // G
      [164.81, 246.94, 293.66], // Em7
      [261.63, 329.63, 392.0],  // C
      [146.83, 220.0, 293.66],  // D
    ],
    notes: [
      { freq: 587.33, bassFreq: 196.0, beats: 1 },  // D5
      { freq: 783.99, beats: 0.5 },                 // G5
      { freq: 880.0, beats: 0.5 },                  // A5
      { freq: 987.77, beats: 1 },                   // B5
      { freq: 783.99, beats: 1 },                   // G5
      { freq: 659.25, bassFreq: 164.81, beats: 1 }, // E5
      { freq: 783.99, beats: 1 },                   // G5
      { freq: 987.77, beats: 1.5 },                 // B5
      { freq: 880.0, beats: 0.5 },                  // A5
      { freq: 783.99, bassFreq: 130.81, beats: 1 }, // G5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 587.33, beats: 1 },                   // D5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 783.99, bassFreq: 146.83, beats: 1 }, // G5
      { freq: 880.0, beats: 1 },                    // A5
      { freq: 739.99, beats: 1 },                   // F#5
      { freq: 783.99, beats: 2 },                   // G5
      { freq: 0, beats: 1 },
    ],
  },

  // Thu — Nostalgic Felt-Piano / Rhodes (A Minor / Dorian, warm and gentle)
  autumn: {
    label: 'Autumn Felt Piano',
    beatMs: 470,
    filterHz: 2400,
    overtoneRatio: 2,
    overtoneGain: 0.09,
    attackSec: 0.025,
    decayMult: 2.4,
    padIntervalMs: 4000,
    padChords: [
      [220.0, 261.63, 329.63],  // Am
      [174.61, 220.0, 261.63],  // F
      [146.83, 220.0, 261.63],  // Dm7
      [164.81, 196.0, 246.94],  // Em
    ],
    notes: [
      { freq: 523.25, bassFreq: 110.0, beats: 1.5 }, // C5
      { freq: 493.88, beats: 0.5 },                  // B4
      { freq: 440.0, beats: 1 },                     // A4
      { freq: 523.25, beats: 1 },                    // C5
      { freq: 659.25, bassFreq: 174.61, beats: 2 },  // E5
      { freq: 587.33, beats: 1 },                    // D5
      { freq: 523.25, beats: 1 },                    // C5
      { freq: 493.88, bassFreq: 146.83, beats: 1.5 },// B4
      { freq: 440.0, beats: 0.5 },                   // A4
      { freq: 392.0, beats: 1 },                     // G4
      { freq: 440.0, beats: 1 },                     // A4
      { freq: 493.88, bassFreq: 164.81, beats: 2 },  // B4
      { freq: 440.0, beats: 1 },                     // A4
      { freq: 392.0, beats: 1 },                     // G4
      { freq: 440.0, bassFreq: 110.0, beats: 2.5 },  // A4
      { freq: 0, beats: 0.5 },
    ],
  },

  // Đông — Cozy Christmas Music-Box (C Major, crystalline and serene)
  winter: {
    label: 'Winter Music-Box',
    beatMs: 430,
    filterHz: 4600,
    overtoneRatio: 2,
    overtoneGain: 0.18,
    attackSec: 0.01,
    decayMult: 2.0,
    padIntervalMs: 3800,
    padChords: [
      [261.63, 329.63, 392.0],  // C
      [220.0, 261.63, 329.63],  // Am
      [174.61, 220.0, 261.63],  // F
      [196.0, 246.94, 349.23],  // G7
    ],
    notes: [
      { freq: 523.25, bassFreq: 261.63, beats: 1 }, // C5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 783.99, beats: 1 },                   // G5
      { freq: 1046.5, beats: 1.5 },                 // C6
      { freq: 987.77, beats: 0.5 },                 // B5
      { freq: 880.0, bassFreq: 220.0, beats: 1 },   // A5
      { freq: 783.99, beats: 1 },                   // G5
      { freq: 659.25, beats: 2 },                   // E5
      { freq: 698.46, bassFreq: 174.61, beats: 1 }, // F5
      { freq: 880.0, beats: 1 },                    // A5
      { freq: 1046.5, beats: 1 },                   // C6
      { freq: 987.77, beats: 1.5 },                 // B5
      { freq: 880.0, beats: 0.5 },                  // A5
      { freq: 783.99, bassFreq: 196.0, beats: 2 },  // G5
      { freq: 659.25, beats: 1 },                   // E5
      { freq: 587.33, beats: 1 },                   // D5
      { freq: 659.25, bassFreq: 261.63, beats: 1 }, // E5
      { freq: 587.33, beats: 1 },                   // D5
      { freq: 523.25, beats: 2 },                   // C5
      { freq: 0, beats: 1 },
    ],
  },
};

function resolveMusicUrl(raw: string): string {
  const clean = raw.trim();
  if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
  return resolvePublicAsset(clean.replace(/^\/+/, ''));
}

export class SeasonalMusicController {
  private currentSeason: SeasonId;
  private readonly onStatusChange?: (status: MusicStatus) => void;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private melodyTimerId: number | null = null;
  private padTimerId: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;

  private noteIndex = 0;
  private chordIndex = 0;
  private status: MusicStatus = 'idle';
  private disposed = false;

  constructor(initialSeason: SeasonId, onStatusChange?: (status: MusicStatus) => void) {
    this.currentSeason = initialSeason;
    this.onStatusChange = onStatusChange;
  }

  public getStatus(): MusicStatus {
    return this.status;
  }

  private setStatus(next: MusicStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.onStatusChange?.(next);
  }

  public setCustomMusicUrl(url: string | null | undefined): void {
    const clean = url?.trim();
    this.customMusicUrl = clean && clean.length > 0 ? resolveMusicUrl(clean) : null;
  }

  public setSeason(season: SeasonId): void {
    if (this.currentSeason === season) return;
    this.currentSeason = season;
    this.noteIndex = 0;
    this.chordIndex = 0;

    if (this.ctx && this.filterNode) {
      const theme = SEASONAL_THEMES[season];
      this.filterNode.frequency.setTargetAtTime(theme.filterHz, this.ctx.currentTime, 0.45);
      if (this.status === 'playing' && this.ctx.state === 'running' && !this.audioEl) {
        this.playPadChord(theme.padChords[0], 3.2);
      }
    }
  }

  public async tryAutoPlay(): Promise<MusicStatus> {
    if (this.disposed || typeof window === 'undefined') return this.status;

    if (this.customMusicUrl) {
      try {
        const el = this.ensureAudioEl();
        el.muted = false;
        await el.play();
        if (!this.disposed) this.setStatus('playing');
      } catch {
        // Autoplay blocked — stay idle until first gesture
      }
      return this.status;
    }

    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return this.status;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return this.status;
      }
    }
    if (!this.disposed && this.ctx.state === 'running') {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.26, this.ctx.currentTime, 0.14);
      this.startLoops();
      this.setStatus('playing');
    }
    return this.status;
  }

  public async unlockAndPlay(): Promise<MusicStatus> {
    if (this.disposed || typeof window === 'undefined') return this.status;

    if (this.customMusicUrl) {
      try {
        const el = this.ensureAudioEl();
        el.muted = false;
        await el.play();
        if (!this.disposed) this.setStatus('playing');
        return this.status;
      } catch {
        // Fall back smoothly to procedural 4-season Web Audio
        this.releaseAudioEl();
      }
    }

    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return this.status;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return this.status;
      }
    }
    if (!this.disposed) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.26, this.ctx.currentTime, 0.12);
      this.startLoops();
      this.setStatus('playing');
    }
    return this.status;
  }

  public async toggle(): Promise<MusicStatus> {
    if (this.disposed) return this.status;
    if (this.status === 'idle' || this.status === 'muted') {
      return this.unlockAndPlay();
    }

    // Mute smoothly
    if (this.audioEl) {
      this.audioEl.muted = true;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    this.setStatus('muted');
    return this.status;
  }

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio(this.customMusicUrl ?? '');
      el.loop = true;
      el.volume = 0.42;
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private releaseAudioEl(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
  }

  private ensureAudioContext(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = SEASONAL_THEMES[this.currentSeason].filterHz;
    filter.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 24;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.015;
    compressor.release.value = 0.25;

    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.36;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;

    master.connect(filter);
    filter.connect(compressor);
    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(compressor);
    compressor.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.filterNode = filter;
  }

  private playTone(
    freq: number,
    durationSec: number,
    gainPeak: number,
    theme: SeasonalMusicTheme,
  ): void {
    if (!this.ctx || !this.masterGain || freq <= 0) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const harmonic = this.ctx.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * theme.overtoneRatio, now);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + theme.attackSec);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(theme.overtoneGain, now);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + durationSec + 0.06);
    harmonic.stop(now + durationSec + 0.06);
  }

  private playPadChord(freqs: number[], durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const perNoteGain = 0.055 / Math.max(1, freqs.length);

    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(perNoteGain, now + durationSec * 0.34);
      env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.08);
    }
  }

  private startLoops(): void {
    if (this.disposed || typeof window === 'undefined') return;

    if (this.melodyTimerId === null) {
      const stepMelody = (): void => {
        if (this.disposed) return;
        const theme = SEASONAL_THEMES[this.currentSeason];
        const idx = this.noteIndex % theme.notes.length;
        const ev = theme.notes[idx];
        this.noteIndex = (idx + 1) % theme.notes.length;

        if (this.status === 'playing' && this.ctx && this.ctx.state === 'running' && !this.audioEl) {
          const durSec = Math.max(0.95, ((ev.beats * theme.beatMs) / 1000) * theme.decayMult);
          if (ev.freq > 0) {
            this.playTone(ev.freq, durSec, 0.34, theme);
          }
          if (ev.bassFreq) {
            this.playTone(ev.bassFreq, durSec * 1.35, 0.14, theme);
          }
        }

        this.melodyTimerId = window.setTimeout(stepMelody, ev.beats * theme.beatMs);
      };
      stepMelody();
    }

    if (this.padTimerId === null) {
      const stepPad = (): void => {
        if (this.disposed) return;
        const theme = SEASONAL_THEMES[this.currentSeason];
        const idx = this.chordIndex % theme.padChords.length;
        const chord = theme.padChords[idx];
        this.chordIndex = (idx + 1) % theme.padChords.length;

        if (this.status === 'playing' && this.ctx && this.ctx.state === 'running' && !this.audioEl) {
          this.playPadChord(chord, (theme.padIntervalMs / 1000) * 1.25);
        }

        this.padTimerId = window.setTimeout(stepPad, theme.padIntervalMs);
      };
      stepPad();
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.melodyTimerId !== null) {
      if (typeof window !== 'undefined') window.clearTimeout(this.melodyTimerId);
      this.melodyTimerId = null;
    }
    if (this.padTimerId !== null) {
      if (typeof window !== 'undefined') window.clearTimeout(this.padTimerId);
      this.padTimerId = null;
    }
    this.releaseAudioEl();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.filterNode = null;
    }
  }
}

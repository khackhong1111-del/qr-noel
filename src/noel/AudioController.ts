import { resolvePublicAsset } from '../router.ts';

export interface NoelNoteEvent {
  freq: number;
  bassFreq?: number;
  chord?: number[];
  shimmer?: boolean;
  beats: number;
}

export interface NoelCarolsSummary {
  id: 'silent_night' | 'we_wish_you' | 'jingle_bells' | 'o_christmas_tree';
  title: string;
  beatMs: number;
  notes: NoelNoteEvent[];
}

// Warm public-domain chord voicings in C Major
const CHORD_C = [261.63, 329.63, 392.0];
const CHORD_F = [174.61, 220.0, 261.63];
const CHORD_G7 = [196.0, 246.94, 349.23];
const CHORD_AM = [220.0, 261.63, 329.63];

export const NOEL_MEDLEY: NoelCarolsSummary[] = [
  {
    id: 'silent_night',
    title: 'Silent Night',
    beatMs: 360,
    notes: [
      { freq: 783.99, bassFreq: 130.81, chord: CHORD_C, beats: 1.5 }, // G5
      { freq: 880.0, beats: 0.5 },                                    // A5
      { freq: 783.99, beats: 1 },                                     // G5
      { freq: 659.25, beats: 3 },                                     // E5
      { freq: 783.99, chord: CHORD_C, beats: 1.5 },                   // G5
      { freq: 880.0, beats: 0.5 },                                    // A5
      { freq: 783.99, beats: 1 },                                     // G5
      { freq: 659.25, beats: 3 },                                     // E5
      { freq: 1174.66, bassFreq: 196.0, chord: CHORD_G7, beats: 2 },  // D6
      { freq: 1174.66, beats: 1 },                                    // D6
      { freq: 987.77, beats: 3 },                                     // B5
      { freq: 1046.5, bassFreq: 130.81, chord: CHORD_C, beats: 2 },   // C6
      { freq: 1046.5, beats: 1 },                                     // C6
      { freq: 783.99, beats: 3 },                                     // G5
      { freq: 880.0, bassFreq: 174.61, chord: CHORD_F, beats: 2 },    // A5
      { freq: 880.0, beats: 1 },                                      // A5
      { freq: 1046.5, beats: 1.5 },                                   // C6
      { freq: 987.77, beats: 0.5 },                                   // B5
      { freq: 880.0, beats: 1 },                                      // A5
      { freq: 783.99, bassFreq: 130.81, chord: CHORD_C, beats: 1.5 }, // G5
      { freq: 880.0, beats: 0.5 },                                    // A5
      { freq: 783.99, beats: 1 },                                     // G5
      { freq: 659.25, beats: 3 },                                     // E5
      { freq: 880.0, bassFreq: 174.61, chord: CHORD_F, beats: 2 },    // A5
      { freq: 880.0, beats: 1 },                                      // A5
      { freq: 1046.5, beats: 1.5 },                                   // C6
      { freq: 987.77, beats: 0.5 },                                   // B5
      { freq: 880.0, beats: 1 },                                      // A5
      { freq: 783.99, bassFreq: 130.81, chord: CHORD_C, beats: 1.5 }, // G5
      { freq: 880.0, beats: 0.5 },                                    // A5
      { freq: 783.99, beats: 1 },                                     // G5
      { freq: 659.25, beats: 3 },                                     // E5
      { freq: 1174.66, bassFreq: 196.0, chord: CHORD_G7, beats: 2 },  // D6
      { freq: 1174.66, beats: 1 },                                    // D6
      { freq: 1396.91, beats: 1.5 },                                  // F6
      { freq: 1174.66, beats: 0.5 },                                  // D6
      { freq: 987.77, beats: 1 },                                     // B5
      { freq: 1046.5, bassFreq: 130.81, chord: CHORD_C, beats: 3 },   // C6
      { freq: 1318.51, beats: 3 },                                    // E6
      { freq: 1046.5, chord: CHORD_C, beats: 1.5 },                   // C6
      { freq: 783.99, beats: 0.5 },                                   // G5
      { freq: 659.25, beats: 1 },                                     // E5
      { freq: 783.99, bassFreq: 196.0, chord: CHORD_G7, beats: 1.5 }, // G5
      { freq: 698.46, beats: 0.5 },                                   // F5
      { freq: 587.33, beats: 1 },                                     // D5
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, beats: 4.5 }, // C5
      { freq: 0, beats: 1.5 },
    ],
  },
  {
    id: 'we_wish_you',
    title: 'We Wish You a Merry Christmas',
    beatMs: 340,
    notes: [
      { freq: 783.99, shimmer: true, beats: 1 },                       // G5
      { freq: 1046.5, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 1 }, // C6
      { freq: 1046.5, beats: 0.5 },                                    // C6
      { freq: 1174.66, beats: 0.5 },                                   // D6
      { freq: 1046.5, beats: 0.5 },                                    // C6
      { freq: 987.77, beats: 0.5 },                                    // B5
      { freq: 880.0, bassFreq: 174.61, chord: CHORD_F, shimmer: true, beats: 1 }, // A5
      { freq: 880.0, beats: 1 },                                       // A5
      { freq: 880.0, beats: 1 },                                       // A5
      { freq: 1174.66, bassFreq: 196.0, chord: CHORD_G7, shimmer: true, beats: 1 }, // D6
      { freq: 1174.66, beats: 0.5 },                                   // D6
      { freq: 1318.51, beats: 0.5 },                                   // E6
      { freq: 1174.66, beats: 0.5 },                                   // D6
      { freq: 1046.5, beats: 0.5 },                                    // C6
      { freq: 987.77, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 1 }, // B5
      { freq: 783.99, beats: 1 },                                      // G5
      { freq: 783.99, beats: 1 },                                      // G5
      { freq: 1318.51, bassFreq: 220.0, chord: CHORD_AM, shimmer: true, beats: 1 }, // E6
      { freq: 1318.51, beats: 0.5 },                                   // E6
      { freq: 1396.91, beats: 0.5 },                                   // F6
      { freq: 1318.51, beats: 0.5 },                                   // E6
      { freq: 1174.66, beats: 0.5 },                                   // D6
      { freq: 1046.5, bassFreq: 174.61, chord: CHORD_F, shimmer: true, beats: 1 }, // C6
      { freq: 880.0, beats: 1 },                                       // A5
      { freq: 783.99, beats: 0.5 },                                    // G5
      { freq: 783.99, beats: 0.5 },                                    // G5
      { freq: 880.0, bassFreq: 196.0, chord: CHORD_G7, shimmer: true, beats: 1 }, // A5
      { freq: 1174.66, beats: 1 },                                     // D6
      { freq: 987.77, beats: 1 },                                      // B5
      { freq: 1046.5, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 2.5 }, // C6
      { freq: 0, beats: 1.5 },
    ],
  },
  {
    id: 'jingle_bells',
    title: 'Jingle Bells',
    beatMs: 310,
    notes: [
      { freq: 659.25, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 1 }, // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, shimmer: true, beats: 2 },                       // E5
      { freq: 659.25, bassFreq: 130.81, shimmer: true, beats: 1 },     // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, shimmer: true, beats: 2 },                       // E5
      { freq: 659.25, chord: CHORD_C, shimmer: true, beats: 1 },       // E5
      { freq: 783.99, beats: 1 },                                      // G5
      { freq: 523.25, shimmer: true, beats: 1.5 },                     // C5
      { freq: 587.33, beats: 0.5 },                                    // D5
      { freq: 659.25, shimmer: true, beats: 3 },                       // E5
      { freq: 0, beats: 1 },
      { freq: 698.46, bassFreq: 174.61, chord: CHORD_F, shimmer: true, beats: 1 }, // F5
      { freq: 698.46, beats: 1 },                                      // F5
      { freq: 698.46, shimmer: true, beats: 1.5 },                     // F5
      { freq: 698.46, beats: 0.5 },                                    // F5
      { freq: 698.46, bassFreq: 130.81, chord: CHORD_C, beats: 1 },    // F5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, beats: 0.5 },                                    // E5
      { freq: 659.25, beats: 0.5 },                                    // E5
      { freq: 659.25, bassFreq: 196.0, chord: CHORD_G7, shimmer: true, beats: 1 }, // E5
      { freq: 587.33, beats: 1 },                                      // D5
      { freq: 587.33, beats: 1 },                                      // D5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 587.33, shimmer: true, beats: 2 },                       // D5
      { freq: 783.99, beats: 2 },                                      // G5
      { freq: 659.25, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 1 }, // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, shimmer: true, beats: 2 },                       // E5
      { freq: 659.25, bassFreq: 130.81, shimmer: true, beats: 1 },     // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, shimmer: true, beats: 2 },                       // E5
      { freq: 659.25, chord: CHORD_C, shimmer: true, beats: 1 },       // E5
      { freq: 783.99, beats: 1 },                                      // G5
      { freq: 523.25, shimmer: true, beats: 1.5 },                     // C5
      { freq: 587.33, beats: 0.5 },                                    // D5
      { freq: 659.25, shimmer: true, beats: 3 },                       // E5
      { freq: 0, beats: 1 },
      { freq: 698.46, bassFreq: 174.61, chord: CHORD_F, shimmer: true, beats: 1 }, // F5
      { freq: 698.46, beats: 1 },                                      // F5
      { freq: 698.46, shimmer: true, beats: 1.5 },                     // F5
      { freq: 698.46, beats: 0.5 },                                    // F5
      { freq: 698.46, bassFreq: 130.81, chord: CHORD_C, beats: 1 },    // F5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, beats: 1 },                                      // E5
      { freq: 659.25, beats: 0.5 },                                    // E5
      { freq: 659.25, beats: 0.5 },                                    // E5
      { freq: 783.99, bassFreq: 196.0, chord: CHORD_G7, shimmer: true, beats: 1 }, // G5
      { freq: 783.99, beats: 1 },                                      // G5
      { freq: 698.46, beats: 1 },                                      // F5
      { freq: 587.33, beats: 1 },                                      // D5
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, shimmer: true, beats: 3 }, // C5
      { freq: 0, beats: 1.5 },
    ],
  },
  {
    id: 'o_christmas_tree',
    title: 'O Christmas Tree',
    beatMs: 380,
    notes: [
      { freq: 392.0, beats: 1 },                                      // G4
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, beats: 1.5 }, // C5
      { freq: 523.25, beats: 0.5 },                                   // C5
      { freq: 523.25, beats: 1 },                                     // C5
      { freq: 587.33, beats: 1 },                                     // D5
      { freq: 659.25, chord: CHORD_C, beats: 1.5 },                   // E5
      { freq: 659.25, beats: 0.5 },                                   // E5
      { freq: 659.25, beats: 1 },                                     // E5
      { freq: 659.25, beats: 0.5 },                                   // E5
      { freq: 587.33, beats: 0.5 },                                   // D5
      { freq: 659.25, beats: 1 },                                     // E5
      { freq: 698.46, bassFreq: 174.61, chord: CHORD_F, beats: 1 },   // F5
      { freq: 493.88, bassFreq: 196.0, chord: CHORD_G7, beats: 1 },   // B4
      { freq: 587.33, beats: 1 },                                     // D5
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, beats: 2 },   // C5
      { freq: 392.0, beats: 1 },                                      // G4
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, beats: 1.5 }, // C5
      { freq: 523.25, beats: 0.5 },                                   // C5
      { freq: 523.25, beats: 1 },                                     // C5
      { freq: 587.33, beats: 1 },                                     // D5
      { freq: 659.25, chord: CHORD_C, beats: 1.5 },                   // E5
      { freq: 659.25, beats: 0.5 },                                   // E5
      { freq: 659.25, beats: 1 },                                     // E5
      { freq: 659.25, beats: 0.5 },                                   // E5
      { freq: 587.33, beats: 0.5 },                                   // D5
      { freq: 659.25, beats: 1 },                                     // E5
      { freq: 698.46, bassFreq: 174.61, chord: CHORD_F, beats: 1 },   // F5
      { freq: 493.88, bassFreq: 196.0, chord: CHORD_G7, beats: 1 },   // B4
      { freq: 587.33, beats: 1 },                                     // D5
      { freq: 523.25, bassFreq: 130.81, chord: CHORD_C, beats: 3 },   // C5
      { freq: 0, beats: 1.5 },
    ],
  },
];

const GIFT_GLISSANDO_FREQS = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 2093.0];

function resolveMusicUrl(raw: string): string {
  const clean = raw.trim();
  if (/^(https?:|data:|blob:)/i.test(clean)) return clean;
  return resolvePublicAsset(clean.replace(/^\/+/, ''));
}

export class AudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private chimeTimers: number[] = [];
  private audioEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;

  private carolIndex = 0;
  private noteIndex = 0;
  private muted = false;
  private started = false;
  private disposed = false;

  public setCustomMusicUrl(url: string | null | undefined): void {
    const clean = url?.trim();
    this.customMusicUrl = clean && clean.length > 0 ? resolveMusicUrl(clean) : null;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isPlaying(): boolean {
    return this.started && !this.muted;
  }

  public async tryAutoPlay(): Promise<boolean> {
    if (this.disposed || typeof window === 'undefined') return false;

    if (this.customMusicUrl) {
      try {
        const el = this.ensureAudioEl();
        el.muted = false;
        await el.play();
        if (!this.disposed) {
          this.started = true;
          this.muted = false;
        }
        return true;
      } catch {
        return false;
      }
    }

    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    if (!this.disposed && this.ctx.state === 'running') {
      this.started = true;
      this.muted = false;
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.48, this.ctx.currentTime, 0.14);
      this.startLoop();
      return true;
    }
    return false;
  }

  public async unlockAndPlay(): Promise<void> {
    if (this.disposed || typeof window === 'undefined') return;
    this.started = true;
    this.muted = false;

    if (this.customMusicUrl) {
      try {
        const el = this.ensureAudioEl();
        el.muted = false;
        await el.play();
        return;
      } catch {
        // Fall back smoothly to the 4-carol Christmas celesta medley
        this.releaseAudioEl();
      }
    }

    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // iOS Safari may throw transiently; keep going so silent warmup / next gesture retries
      }
    }
    if (this.disposed) return;
    this.playIosUnlockPulse();
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0.48, this.ctx.currentTime, 0.1);
    this.startLoop();
  }

  private playIosUnlockPulse(): void {
    if (!this.ctx) return;
    try {
      const buffer = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore if context is already closed or unavailable
    }
  }

  public unlockFromUserGestureSync(): void {
    if (this.disposed || typeof window === 'undefined') return;
    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.playIosUnlockPulse();
    this.started = true;
    this.muted = false;
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0.48, this.ctx.currentTime, 0.08);
    this.startLoop();
  }

  public playGiftOpenChime(): void {
    if (this.disposed || this.muted || typeof window === 'undefined') return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    GIFT_GLISSANDO_FREQS.forEach((freq, idx) => {
      const id = window.setTimeout(() => {
        if (this.disposed || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const gainPeak = idx === GIFT_GLISSANDO_FREQS.length - 1 ? 0.3 : 0.22;
        this.playCelesta(freq, 1.85, gainPeak);
        if (idx === 0 || idx === 4) {
          this.playSleighShimmer();
        }
      }, idx * 58);
      this.chimeTimers.push(id);
    });
  }

  public playWishUnlockChime(): void {
    if (this.disposed || this.muted || typeof window === 'undefined') return;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const unlockNotes = [783.99, 987.77, 1174.66, 1567.98]; // G5, B5, D6, G6
    unlockNotes.forEach((freq, idx) => {
      const id = window.setTimeout(() => {
        if (this.disposed || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const peak = idx === unlockNotes.length - 1 ? 0.24 : 0.18;
        this.playCelesta(freq, 1.55, peak);
        if (idx === 0) {
          this.playSleighShimmer();
        }
      }, idx * 48);
      this.chimeTimers.push(id);
    });
  }

  public toggleMute(): boolean {
    if (this.disposed) return this.muted;
    if (!this.started) {
      void this.unlockAndPlay();
      return false;
    }

    this.muted = !this.muted;
    if (this.audioEl) {
      this.audioEl.muted = this.muted;
      if (!this.muted) {
        void this.audioEl.play().catch(() => {});
      }
    }
    if (this.ctx && this.masterGain) {
      if (!this.muted && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.48, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio(this.customMusicUrl ?? '');
      el.loop = true;
      el.volume = 0.56;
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

    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // Older/unsupported browsers ignore audioSession
      }
    }

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 4800;
    warmthFilter.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 22;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.24;

    // Damped winter-hall stereo shimmer delay
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.38;
    const feedbackFilter = ctx.createBiquadFilter();
    feedbackFilter.type = 'lowpass';
    feedbackFilter.frequency.value = 2600;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    master.connect(warmthFilter);
    warmthFilter.connect(compressor);
    warmthFilter.connect(delay);
    delay.connect(feedbackFilter);
    feedbackFilter.connect(feedback);
    feedback.connect(delay);
    feedbackFilter.connect(wet);
    wet.connect(compressor);
    compressor.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
  }

  private playCelesta(freq: number, durationSec: number, gainPeak: number): void {
    if (!this.ctx || !this.masterGain || freq <= 0) return;
    const now = this.ctx.currentTime;

    const fundamental = this.ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, now);

    const overtone2 = this.ctx.createOscillator();
    overtone2.type = 'triangle';
    overtone2.frequency.setValueAtTime(freq * 2, now);
    const over2Gain = this.ctx.createGain();
    over2Gain.gain.setValueAtTime(0.18, now);

    const overtone3 = this.ctx.createOscillator();
    overtone3.type = 'sine';
    overtone3.frequency.setValueAtTime(freq * 3, now);
    const over3Gain = this.ctx.createGain();
    over3Gain.gain.setValueAtTime(0.07, now);
    over3Gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.45, durationSec * 0.4));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    fundamental.connect(env);
    overtone2.connect(over2Gain);
    over2Gain.connect(env);
    overtone3.connect(over3Gain);
    over3Gain.connect(env);
    env.connect(this.masterGain);

    fundamental.start(now);
    overtone2.start(now);
    overtone3.start(now);
    const stopAt = now + durationSec + 0.05;
    fundamental.stop(stopAt);
    overtone2.stop(stopAt);
    overtone3.stop(stopAt);
  }

  private playWarmPad(chord: number[], durationSec: number): void {
    if (!this.ctx || !this.masterGain || chord.length === 0) return;
    const now = this.ctx.currentTime;
    const perNoteGain = 0.068 / chord.length;

    for (const freq of chord) {
      for (const detune of [-3, 3]) {
        const osc = this.ctx.createOscillator();
        osc.type = detune < 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(detune, now);

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(perNoteGain * 0.55, now + 0.42);
        env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + durationSec + 0.08);
      }
    }
  }

  private playSleighShimmer(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    for (const freq of [5800, 7400]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.03, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
    }
  }

  private startLoop(): void {
    if (this.timerId !== null || this.disposed || typeof window === 'undefined') return;

    const step = (): void => {
      if (this.disposed) return;
      const carol = NOEL_MEDLEY[this.carolIndex];
      const ev = carol.notes[this.noteIndex];

      this.noteIndex += 1;
      if (this.noteIndex >= carol.notes.length) {
        this.noteIndex = 0;
        this.carolIndex = (this.carolIndex + 1) % NOEL_MEDLEY.length;
      }

      if (!this.muted && this.ctx && this.ctx.state === 'running' && !this.audioEl) {
        const durSec = Math.max(1.05, ((ev.beats * carol.beatMs) / 1000) * 1.95);
        if (ev.freq > 0) {
          this.playCelesta(ev.freq, durSec, 0.36);
        }
        if (ev.bassFreq) {
          this.playCelesta(ev.bassFreq, durSec * 1.45, 0.14);
        }
        if (ev.chord) {
          this.playWarmPad(ev.chord, Math.max(2.6, (carol.beatMs / 1000) * 6.2));
        }
        if (ev.shimmer) {
          this.playSleighShimmer();
        }
      }

      this.timerId = window.setTimeout(step, ev.beats * carol.beatMs);
    };

    step();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.timerId !== null) {
      if (typeof window !== 'undefined') window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (typeof window !== 'undefined') {
      for (const id of this.chimeTimers) {
        window.clearTimeout(id);
      }
    }
    this.chimeTimers.length = 0;
    this.releaseAudioEl();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

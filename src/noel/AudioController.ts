interface NoteEvent {
  freq: number;
  bassFreq?: number;
  beats: number;
}

// Gentle original holiday music-box progression (celesta bell tone)
const MELODY: NoteEvent[] = [
  // Phrase 1: twinkling intro motif
  { freq: 523.25, bassFreq: 261.63, beats: 1 }, // C5
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 1046.5, beats: 1.5 },                 // C6
  { freq: 987.77, beats: 0.5 },                 // B5
  { freq: 880.0, bassFreq: 220.0, beats: 1 },   // A5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 659.25, beats: 2 },                   // E5
  // Phrase 2
  { freq: 698.46, bassFreq: 174.61, beats: 1 }, // F5
  { freq: 880.0, beats: 1 },                    // A5
  { freq: 1046.5, beats: 1 },                   // C6
  { freq: 987.77, beats: 1.5 },                 // B5
  { freq: 880.0, beats: 0.5 },                  // A5
  { freq: 783.99, bassFreq: 196.0, beats: 2 },  // G5
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 587.33, beats: 1 },                   // D5
  // Phrase 3
  { freq: 659.25, bassFreq: 164.81, beats: 1 }, // E5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 880.0, beats: 1 },                    // A5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 698.46, bassFreq: 146.83, beats: 1 }, // F5
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 587.33, beats: 2 },                   // D5
  // Phrase 4: soft resolution
  { freq: 523.25, bassFreq: 196.0, beats: 1 },  // C5
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 523.25, bassFreq: 261.63, beats: 3 }, // C5
  { freq: 0, beats: 1 },
];

const BEAT_MS = 460;

export class AudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private customMusicUrl: string | null = null;
  private noteIndex = 0;
  private muted = false;
  private started = false;
  private disposed = false;

  public setCustomMusicUrl(url: string | null | undefined): void {
    const clean = url?.trim();
    this.customMusicUrl = clean && clean.length > 0 ? clean : null;
  }

  public async unlockAndPlay(): Promise<void> {
    if (this.disposed) return;
    this.started = true;
    this.muted = false;

    if (this.customMusicUrl) {
      if (!this.audioEl) {
        const el = new Audio(this.customMusicUrl);
        el.loop = true;
        el.volume = 0.42;
        this.audioEl = el;
      }
      this.audioEl.muted = false;
      try {
        await this.audioEl.play();
        return;
      } catch {
        // Fall back smoothly to procedural music-box chimes
        this.audioEl = null;
      }
    }

    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Autoplay still blocked — keep silent until next user gesture
        return;
      }
    }
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.08);
    this.startLoop();
  }

  public toggleMute(): boolean {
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
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.24, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureAudioContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;

    // Soft stereo shimmer echo
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.34;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;

    master.connect(ctx.destination);
    master.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
  }

  private playBell(freq: number, durationSec: number, gainPeak: number): void {
    if (!this.ctx || !this.masterGain || freq <= 0) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    // Subtle music-box chime overtone
    const harmonic = this.ctx.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(0.16, now);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + durationSec + 0.04);
    harmonic.stop(now + durationSec + 0.04);
  }

  private startLoop(): void {
    if (this.timerId !== null || this.disposed) return;

    const step = (): void => {
      if (this.disposed) return;
      const ev = MELODY[this.noteIndex];
      this.noteIndex = (this.noteIndex + 1) % MELODY.length;

      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        const durSec = Math.max(1.1, (ev.beats * BEAT_MS) / 1000 * 1.9);
        if (ev.freq > 0) {
          this.playBell(ev.freq, durSec, 0.36);
        }
        if (ev.bassFreq) {
          this.playBell(ev.bassFreq, durSec * 1.35, 0.14);
        }
      }

      this.timerId = window.setTimeout(step, ev.beats * BEAT_MS);
    };

    step();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

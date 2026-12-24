/* DEV DIARY
 * [24/12/2026 17:02] Zero-dependency procedural Web Audio soundtrack so optional Wrapped music
 * works 100% offline inside the single-file exported HTML without external MP3 links or licensing headaches.
 */

export type SynthVibe = 'lofi' | 'synthwave' | 'daylight';

export const SYNTH_VIBE_LABELS: Record<SynthVibe, string> = {
  lofi: 'Chill Lo-Fi',
  synthwave: 'Midnight Pulse',
  daylight: 'Daylight Plucks',
};

const CHORD_PROGRESSIONS: Record<SynthVibe, { bpm: number; chords: number[][] }> = {
  // Fmaj7 -> Em7 -> Dm9 -> Cmaj7 (warm lo-fi)
  lofi: {
    bpm: 76,
    chords: [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
    ],
  },
  // Am7 -> Fmaj7 -> Cmaj7 -> G6 (upbeat synthwave)
  synthwave: {
    bpm: 102,
    chords: [
      [110.0, 220.0, 261.63, 329.63, 392.0],
      [87.31, 174.61, 220.0, 261.63, 329.63],
      [130.81, 261.63, 329.63, 392.0, 493.88],
      [98.0, 196.0, 246.94, 293.66, 329.63],
    ],
  },
  // C Lydian warm editorial ambient plucks
  daylight: {
    bpm: 84,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [293.66, 369.99, 440.0, 587.33],
      [220.0, 261.63, 329.63, 440.0],
      [196.0, 246.94, 329.63, 392.0],
    ],
  },
};

class WrappedSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;
  private vibe: SynthVibe = 'lofi';

  public isPlaying(): boolean {
    return this.playing;
  }

  public getVibe(): SynthVibe {
    return this.vibe;
  }

  public setVibe(next: SynthVibe): void {
    this.vibe = next;
    if (this.playing) {
      this.restartLoop();
    }
  }

  public start(vibe?: SynthVibe): void {
    if (vibe) this.vibe = vibe;
    if (typeof window === 'undefined') return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.16, now + 0.55);
    }

    this.playing = true;
    this.restartLoop();
  }

  public stop(): void {
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    }
  }

  public toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  private restartLoop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const { bpm } = CHORD_PROGRESSIONS[this.vibe];
    const eighthNoteMs = Math.round((60_000 / bpm) / 2);

    this.tick();
    this.timer = window.setInterval(() => this.tick(), eighthNoteMs);
  }

  private tick(): void {
    if (!this.playing || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const prog = CHORD_PROGRESSIONS[this.vibe];
    const barStep = this.step % 8;
    const chordIdx = Math.floor(this.step / 8) % prog.chords.length;
    const chord = prog.chords[chordIdx]!;

    // 1. Warm chord pad on beat 1 of each bar
    if (barStep === 0) {
      for (const freq of chord) {
        this.playPadVoice(freq, now, (60 / prog.bpm) * 3.8);
      }
    }

    // 2. Melodic arp / pluck note
    if (this.vibe === 'synthwave' || barStep % 2 === 0 || barStep === 5) {
      const noteFreq = chord[(this.step + chordIdx) % chord.length]! * (this.vibe === 'daylight' ? 2 : 1);
      this.playPluck(noteFreq, now, this.vibe === 'synthwave' ? 0.28 : 0.45);
    }

    // 3. Soft lo-fi / synth pulse kick on beats 1 & 5
    if (this.vibe !== 'daylight' && (barStep === 0 || barStep === 4)) {
      this.playSoftKick(now);
    }

    this.step += 1;
  }

  private playPadVoice(freq: number, startTime: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = this.vibe === 'synthwave' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.vibe === 'lofi' ? 760 : 1150, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.09, startTime + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  private playPluck(freq: number, startTime: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = this.vibe === 'daylight' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, startTime);
    filter.frequency.exponentialRampToValueAtTime(520, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.085, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.04);
  }

  private playSoftKick(startTime: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);

    gain.gain.setValueAtTime(0.18, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + 0.2);
  }
}

export const synthEngine = new WrappedSynthEngine();

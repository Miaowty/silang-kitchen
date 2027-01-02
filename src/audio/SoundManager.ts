export type SfxKind =
  | 'till'
  | 'water'
  | 'harvest'
  | 'swing'
  | 'hit'
  | 'dash'
  | 'coin'
  | 'ding'
  | 'chop'
  | 'sizzle'
  | 'fanfare'
  | 'click'
  | 'error'
  | 'charge'
  | 'cast'
  | 'splash'
  | 'equip'
  | 'mine';

export type BgmTrack = 'day' | 'wilds' | 'kitchen' | 'none';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private currentTrack: BgmTrack = 'none';
  private bgmTimer: number | null = null;
  private stepIdx = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopBgmLoop();
    } else if (this.currentTrack !== 'none') {
      this.startBgmLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playBgm(track: BgmTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.stepIdx = 0;
    this.stopBgmLoop();
    if (!this.muted && track !== 'none') {
      this.startBgmLoop();
    }
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop(): void {
    if (typeof window === 'undefined') return;
    // Cozy pentatonic island chiptune motifs
    const motifs: Record<Exclude<BgmTrack, 'none'>, { notes: number[]; tempoMs: number; wave: OscillatorType; gain: number }> = {
      day: {
        notes: [261.6, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7, 392.0],
        tempoMs: 420,
        wave: 'triangle',
        gain: 0.025,
      },
      wilds: {
        notes: [220.0, 261.6, 329.6, 293.7, 220.0, 196.0, 261.6, 246.9],
        tempoMs: 360,
        wave: 'triangle',
        gain: 0.022,
      },
      kitchen: {
        notes: [349.2, 440.0, 523.3, 440.0, 392.0, 440.0, 523.3, 587.3],
        tempoMs: 300,
        wave: 'sine',
        gain: 0.026,
      },
    };
    const track = this.currentTrack;
    if (track === 'none') return;
    const m = motifs[track];
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const freq = m.notes[this.stepIdx % m.notes.length];
      this.stepIdx += 1;
      this.tone(freq, 0.22, m.wave, m.gain, freq * 1.005);
    }, m.tempoMs);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    }
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private noise(dur: number, volume = 0.05): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleCount = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  public play(kind: SfxKind): void {
    this.unlock();
    if (this.muted) return;
    switch (kind) {
      case 'till':
        this.tone(130, 0.09, 'square', 0.05, 70);
        this.noise(0.07, 0.03);
        break;
      case 'water':
        this.noise(0.14, 0.04);
        this.tone(440, 0.1, 'sine', 0.04, 720);
        break;
      case 'harvest':
        this.tone(523, 0.08, 'triangle', 0.07, 659);
        setTimeout(() => this.tone(784, 0.11, 'triangle', 0.06), 60);
        break;
      case 'swing':
        this.noise(0.08, 0.05);
        this.tone(280, 0.08, 'sawtooth', 0.035, 110);
        break;
      case 'hit':
        this.tone(180, 0.08, 'square', 0.07, 65);
        this.noise(0.06, 0.05);
        break;
      case 'dash':
        this.noise(0.12, 0.04);
        this.tone(360, 0.11, 'triangle', 0.045, 580);
        break;
      case 'coin':
        this.tone(988, 0.08, 'sine', 0.065);
        setTimeout(() => this.tone(1319, 0.16, 'sine', 0.06), 70);
        break;
      case 'ding':
        this.tone(1046, 0.25, 'sine', 0.07);
        break;
      case 'chop':
        this.noise(0.05, 0.06);
        this.tone(240, 0.04, 'triangle', 0.06, 120);
        break;
      case 'sizzle':
        this.noise(0.22, 0.045);
        break;
      case 'fanfare':
        this.tone(523, 0.12, 'triangle', 0.08);
        setTimeout(() => this.tone(659, 0.12, 'triangle', 0.08), 110);
        setTimeout(() => this.tone(784, 0.12, 'triangle', 0.08), 220);
        setTimeout(() => this.tone(1046, 0.3, 'triangle', 0.09), 340);
        break;
      case 'click':
        this.tone(520, 0.04, 'sine', 0.04, 620);
        break;
      case 'error':
        this.tone(220, 0.12, 'sawtooth', 0.045, 150);
        break;
      case 'charge':
        this.tone(440, 0.08, 'triangle', 0.055, 660);
        setTimeout(() => this.tone(660, 0.09, 'sine', 0.045, 880), 45);
        break;
      case 'cast':
        this.noise(0.11, 0.035);
        this.tone(520, 0.14, 'sine', 0.05, 190);
        break;
      case 'splash':
        this.noise(0.18, 0.055);
        this.tone(320, 0.12, 'sine', 0.05, 680);
        setTimeout(() => this.tone(260, 0.1, 'triangle', 0.035, 140), 70);
        break;
      case 'equip':
        this.tone(587, 0.06, 'triangle', 0.055);
        setTimeout(() => this.tone(880, 0.09, 'triangle', 0.05), 55);
        break;
      case 'mine':
        this.tone(920, 0.05, 'square', 0.045, 420);
        this.noise(0.05, 0.045);
        break;
    }
  }
}

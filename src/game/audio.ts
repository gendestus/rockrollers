/** Small synthesised sound effects, so the game needs no audio files. */
export class GameAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Browsers only allow sound after a user gesture; call this from one. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const length = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private burst(opts: { duration: number; volume: number; filter: BiquadFilterType; from: number; to?: number; delay?: number }): void {
    if (this.muted || !this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.filter;
    filter.frequency.setValueAtTime(opts.from, t);
    if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t + opts.duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(opts.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + opts.duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + opts.duration + 0.02);
  }

  private tone(opts: { type: OscillatorType; from: number; to?: number; duration: number; volume: number; delay?: number }): void {
    if (this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime + (opts.delay ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.from, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + opts.duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(opts.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + opts.duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + opts.duration + 0.02);
  }

  private vary(value: number, spread = 0.25): number {
    return value * (1 - spread + Math.random() * spread * 2);
  }

  launch(power: number): void {
    this.burst({ duration: 0.35, volume: 0.25 + power * 0.35, filter: 'bandpass', from: 300, to: 1800 });
    this.tone({ type: 'sine', from: 110, to: 50, duration: 0.25, volume: 0.5 });
  }

  /** Leaves rustling: shrubs. */
  pop(): void {
    this.burst({ duration: 0.12, volume: 0.3, filter: 'highpass', from: this.vary(2500) });
    this.tone({ type: 'sine', from: this.vary(520), to: 220, duration: 0.1, volume: 0.2 });
  }

  /** Wooden crack: trees. */
  crack(): void {
    this.burst({ duration: 0.09, volume: 0.6, filter: 'bandpass', from: this.vary(1500) });
    this.burst({ duration: 0.25, volume: 0.3, filter: 'bandpass', from: this.vary(600), to: 200, delay: 0.03 });
    this.tone({ type: 'triangle', from: this.vary(240), to: 90, duration: 0.14, volume: 0.3 });
  }

  /** Building collapse. Bigger buildings rumble longer. */
  crash(size: number): void {
    this.burst({ duration: 0.5 + size * 0.5, volume: 0.7, filter: 'lowpass', from: this.vary(1800), to: 200 });
    this.burst({ duration: 0.1, volume: 0.5, filter: 'bandpass', from: this.vary(1100) });
    this.burst({ duration: 0.12, volume: 0.35, filter: 'bandpass', from: this.vary(1600), delay: 0.09 });
    this.tone({ type: 'sine', from: 95, to: 38, duration: 0.4 + size * 0.3, volume: 0.8 });
  }

  thud(impact: number): void {
    const volume = Math.min(0.8, 0.15 + impact * 0.03);
    this.tone({ type: 'sine', from: this.vary(85, 0.15), to: 40, duration: 0.2, volume });
    this.burst({ duration: 0.1, volume: volume * 0.4, filter: 'lowpass', from: 500 });
  }

  bossHit(): void {
    this.crash(1);
    [523, 659, 784, 1047, 1319].forEach((freq, i) => {
      this.tone({ type: 'square', from: freq, duration: 0.22, volume: 0.16, delay: 0.08 + i * 0.09 });
      this.tone({ type: 'triangle', from: freq / 2, duration: 0.22, volume: 0.25, delay: 0.08 + i * 0.09 });
    });
    this.tone({ type: 'sawtooth', from: 900, to: 120, duration: 0.7, volume: 0.15, delay: 0.1 });
  }

  miss(): void {
    this.tone({ type: 'triangle', from: 392, to: 370, duration: 0.22, volume: 0.25 });
    this.tone({ type: 'triangle', from: 294, to: 262, duration: 0.4, volume: 0.25, delay: 0.22 });
  }

  newBest(): void {
    [659, 784, 988, 1319].forEach((freq, i) => this.tone({ type: 'triangle', from: freq, duration: 0.25, volume: 0.25, delay: 0.3 + i * 0.1 }));
  }
}

import type { SimTelemetry } from './types';

export class SimAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windPanner: StereoPannerNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Create shared 2-second pink/white noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.09) * 1.8));
      }

      // 1. Directional Stereo Wind rush layer (pans left/right with apparent wind + drops downwind!)
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.4;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.02;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      if (typeof ctx.createStereoPanner === 'function') {
        const windPanner = ctx.createStereoPanner();
        windPanner.pan.value = 0;
        windGain.connect(windPanner);
        windPanner.connect(master);
        this.windPanner = windPanner;
      } else {
        windGain.connect(master);
        this.windPanner = null;
      }
      windSource.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Tire sand rolling layer
      const rollSource = ctx.createBufferSource();
      rollSource.buffer = noiseBuffer;
      rollSource.loop = true;
      const rollFilter = ctx.createBiquadFilter();
      rollFilter.type = 'lowpass';
      rollFilter.frequency.value = 260;
      const rollGain = ctx.createGain();
      rollGain.gain.value = 0;
      rollSource.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(master);
      rollSource.start();
      this.rollFilter = rollFilter;
      this.rollGain = rollGain;

      // 3. Water splash layer (when crossing bâches)
      const waterSource = ctx.createBufferSource();
      waterSource.buffer = noiseBuffer;
      waterSource.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'highpass';
      waterFilter.frequency.value = 950;
      const waterGain = ctx.createGain();
      waterGain.gain.value = 0;
      waterSource.connect(waterFilter);
      waterFilter.connect(waterGain);
      waterGain.connect(master);
      waterSource.start();
      this.waterGain = waterGain;

      this.initialized = true;
    } catch {
      // Audio unavailable in headless environments
    }
  }

  private modalPaused = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const effectiveMuted = this.muted || this.modalPaused;
      this.masterGain.gain.setTargetAtTime(effectiveMuted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  public setPausedForModal(paused: boolean): void {
    this.modalPaused = paused;
    if (!this.ctx) return;
    if (paused) {
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {
          // ignore
        });
      }
    } else {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // ignore
        });
      }
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playGateChime(finalLap = false): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = finalLap ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  }

  public playCountdownBeep(isGo = false): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = isGo ? [587.33, 880, 1174.66] : [523.25];
    const dur = isGo ? 0.24 : 0.12;
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const t0 = now + (isGo ? idx * 0.02 : 0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(isGo ? 0.17 : 0.15, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    });
  }

  public playSplitChime(ahead: boolean | null): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      ahead === true
        ? [659.25, 880, 1174.66]
        : ahead === false
          ? [659.25, 587.33]
          : [659.25, 880];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t0 = now + idx * 0.065;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  public playTwoWheelRecord(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 739.99, 987.77];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t0 = now + idx * 0.06;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  }

  public playFinishFanfare(medal: 'none' | 'bronze' | 'silver' | 'gold' = 'none'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      medal === 'gold'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : medal === 'silver' || medal === 'bronze'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const t0 = now + idx * 0.085;
      const hold = idx === notes.length - 1 ? 0.34 : 0.18;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + hold);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + hold + 0.03);
    });
  }

  public playBuoyBump(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.13);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.24, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public update(telemetry: SimTelemetry, dt: number): void {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Directional stereo wind sound: pans to windward ear, sharpens head-to-wind, softens downwind (empannage)!
    const awNorm = Math.min(1, telemetry.apparentWindKts / 36);
    const awRelRad = (telemetry.apparentWindRelDeg * Math.PI) / 180;
    const absAwDeg = Math.abs(telemetry.apparentWindRelDeg);
    // Upwind (0°) = bright & crisp (1.18), Beam (90°) = neutral (1.0), Downwind (180°) = noticeably quieter/warmer (0.58)
    const downwindCalm = Math.max(0, Math.min(1, (absAwDeg - 95) / 85));
    const upwindCrisp = Math.max(0, Math.min(1, (55 - absAwDeg) / 55));
    if (this.windGain && this.windFilter) {
      const luffFlutter = telemetry.luffing
        ? (0.045 + awNorm * 0.065) * Math.pow(Math.abs(Math.sin(now * 24)), 1.6)
        : 0;
      const baseGain = (0.028 + awNorm * 0.21) * (1 - downwindCalm * 0.42 + upwindCrisp * 0.14);
      const baseFreq = (240 + awNorm * 720) * (1 - downwindCalm * 0.36 + upwindCrisp * 0.22);
      this.windGain.gain.setTargetAtTime(baseGain + luffFlutter, now, 0.07);
      this.windFilter.frequency.setTargetAtTime(baseFreq, now, 0.07);
      this.windFilter.Q.setTargetAtTime(telemetry.luffing ? 0.95 : 1.35 + upwindCrisp * 0.5, now, 0.08);
    }
    if (this.windPanner) {
      // apparentWindRelDeg < 0 = wind from left (pan negative), > 0 = wind from right (pan positive)
      const targetPan = Math.max(-0.82, Math.min(0.82, Math.sin(awRelRad) * 0.82));
      this.windPanner.pan.setTargetAtTime(targetPan, now, 0.08);
    }

    // Tire rolling on sand
    const spdNorm = Math.min(1, telemetry.speedMs / 20);
    if (this.rollGain && this.rollFilter) {
      const sandMul = telemetry.surface === 'sable_mou' ? 1.35 : 1.0;
      this.rollGain.gain.setTargetAtTime(spdNorm * 0.16 * sandMul, now, 0.08);
      this.rollFilter.frequency.setTargetAtTime(160 + spdNorm * 420, now, 0.08);
    }

    // Tidal pool water spray
    if (this.waterGain) {
      const inWater = telemetry.surface === 'bache' || telemetry.surface === 'mer';
      const spray = inWater ? Math.min(0.28, spdNorm * 0.34) : 0;
      this.waterGain.gain.setTargetAtTime(spray, now, 0.06);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}

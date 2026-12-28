import type { SimTelemetry } from './types';

export class SimAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private waterGain: GainNode | null = null;
  private buzzerOsc: OscillatorNode | null = null;
  private buzzerGain: GainNode | null = null;
  private muted = false;
  private initialized = false;
  private alertTimer = 0;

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

      // 1. Wind rush layer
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
      windGain.connect(master);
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

      // 4. Auto-release piezo buzzer
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 2200;
      const bGain = ctx.createGain();
      bGain.gain.value = 0;
      osc.connect(bGain);
      bGain.connect(master);
      osc.start();
      this.buzzerOsc = osc;
      this.buzzerGain = bGain;

      this.initialized = true;
    } catch {
      // Audio unavailable in headless environments
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playArmingBeeps(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [1560, 2080];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, now + idx * 0.11);
      g.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.085);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.095);
    });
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

    // Wind sound scales with apparent wind
    const awNorm = Math.min(1, telemetry.apparentWindKts / 38);
    if (this.windGain && this.windFilter) {
      const luffAdd = telemetry.luffing ? 0.06 * Math.abs(Math.sin(now * 28)) : 0;
      this.windGain.gain.setTargetAtTime(0.025 + awNorm * 0.2 + luffAdd, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(220 + awNorm * 680, now, 0.08);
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

    // Auto-releaser piezo buzzer
    if (this.buzzerGain && this.buzzerOsc) {
      if (telemetry.autoRelease.released) {
        this.buzzerOsc.frequency.setTargetAtTime(2750, now, 0.02);
        // Short double pulse while released
        this.alertTimer = (this.alertTimer + dt) % 0.9;
        const on = this.alertTimer < 0.14 || (this.alertTimer > 0.22 && this.alertTimer < 0.36);
        this.buzzerGain.gain.setTargetAtTime(on ? 0.07 : 0, now, 0.01);
      } else if (telemetry.autoRelease.alertActive) {
        this.buzzerOsc.frequency.setTargetAtTime(2150, now, 0.02);
        this.alertTimer = (this.alertTimer + dt) % 0.28;
        const on = this.alertTimer < 0.12;
        this.buzzerGain.gain.setTargetAtTime(on ? 0.09 : 0, now, 0.01);
      } else {
        this.alertTimer = 0;
        this.buzzerGain.gain.setTargetAtTime(0, now, 0.02);
      }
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

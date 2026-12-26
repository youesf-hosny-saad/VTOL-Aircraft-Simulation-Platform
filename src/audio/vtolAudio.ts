import { PhysicsOutput } from '../types/physics';

export class VtolAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private liftOsc: OscillatorNode | null = null;
  private liftGain: GainNode | null = null;

  private cruiseOsc: OscillatorNode | null = null;
  private cruiseGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private enabled = false;

  public toggle(enable: boolean): boolean {
    this.enabled = enable;
    if (enable && !this.ctx) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended' && enable) {
      void this.ctx.resume();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enable ? 0.18 : 0.0, this.ctx.currentTime, 0.08);
    }
    return this.enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private init(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Lift rotor low-frequency sawtooth + lowpass
    const liftOsc = ctx.createOscillator();
    liftOsc.type = 'sawtooth';
    liftOsc.frequency.value = 48;
    const liftFilter = ctx.createBiquadFilter();
    liftFilter.type = 'lowpass';
    liftFilter.frequency.value = 210;
    const liftGain = ctx.createGain();
    liftGain.gain.value = 0;
    liftOsc.connect(liftFilter);
    liftFilter.connect(liftGain);
    liftGain.connect(master);
    liftOsc.start();
    this.liftOsc = liftOsc;
    this.liftGain = liftGain;

    // Cruise prop triangle tone
    const cruiseOsc = ctx.createOscillator();
    cruiseOsc.type = 'triangle';
    cruiseOsc.frequency.value = 85;
    const cruiseGain = ctx.createGain();
    cruiseGain.gain.value = 0;
    cruiseOsc.connect(cruiseGain);
    cruiseGain.connect(master);
    cruiseOsc.start();
    this.cruiseOsc = cruiseOsc;
    this.cruiseGain = cruiseGain;

    // Wind white-noise buffer
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 400;
    windFilter.Q.value = 1.2;

    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noiseSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;
  }

  public update(physics: PhysicsOutput, running: boolean): void {
    if (!this.ctx || !this.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (!running || physics.crashed) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    this.masterGain.gain.setTargetAtTime(0.18, now, 0.08);

    // Lift / Tilt rotor acoustic pitch & amplitude
    if (this.liftOsc && this.liftGain) {
      const hasLiftRpm = physics.avgLiftRpm > 20;
      const freq = 36 + (physics.avgLiftRpm / 3500) * 95;
      const amp = hasLiftRpm ? Math.min(0.45, 0.1 + (physics.avgLiftRpm / 3500) * 0.32) : 0;
      this.liftOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.liftGain.gain.setTargetAtTime(amp, now, 0.06);
    }

    // Cruise prop acoustic pitch & amplitude
    if (this.cruiseOsc && this.cruiseGain) {
      const hasCruiseRpm = physics.cruiseRpm > 20;
      const freq = 58 + (physics.cruiseRpm / 3200) * 130;
      const amp = hasCruiseRpm ? Math.min(0.32, 0.08 + (physics.cruiseRpm / 3200) * 0.24) : 0;
      this.cruiseOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.cruiseGain.gain.setTargetAtTime(amp, now, 0.06);
    }

    // Aerodynamic wind & stall buffet
    if (this.windFilter && this.windGain) {
      const speedNorm = Math.min(1, physics.airspeedMs / 60);
      const stallBoost = physics.isStalled ? 0.18 : 0;
      this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 1100 + (physics.isStalled ? 240 : 0), now, 0.08);
      this.windGain.gain.setTargetAtTime(speedNorm * 0.35 + stallBoost, now, 0.08);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

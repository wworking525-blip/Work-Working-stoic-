/**
 * STOIC Studio Speech Clarity & Audibility Audio Engine
 * Implements a 5-stage Broadcast Audio DSP chain using Web Audio API:
 * 1. Subsonic Rumble High-Pass Filter (85 Hz, 12dB/oct)
 * 2. Vocal Warmth Low Shelf Filter (220 Hz, +1.8 dB)
 * 3. Speech Intelligibility Peaking EQ (3,200 Hz, +4.5 dB, Q=1.2) - boosts consonant clarity
 * 4. Broadcast Dynamics Compressor (Threshold -18dB, Ratio 4:1) - ensures crystal-clear audibility
 * 5. Fast-Fourier-Transform (FFT) Analyser for real-time waveform & frequency visualization
 */

export class SpeechClarityEngine {
  private audioCtx: AudioContext | null = null;
  private highPassFilter: BiquadFilterNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private presenceFilter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private gainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private isDspEnabled: boolean = true;
  private currentVolume: number = 1.0;

  constructor() {
    // Lazy initialization on first user interaction
  }

  public init(): boolean {
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      return true;
    }

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return false;

      const ctx = new AudioContextClass();
      this.audioCtx = ctx;

      // 1. High-Pass Filter (Cut subsonic rumble below 85Hz)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(85, ctx.currentTime);
      hp.Q.setValueAtTime(0.7, ctx.currentTime);
      this.highPassFilter = hp;

      // 2. Vocal Warmth Low Shelf (Rich clinical professor resonance at 220Hz)
      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.setValueAtTime(220, ctx.currentTime);
      warmth.gain.setValueAtTime(1.8, ctx.currentTime);
      this.warmthFilter = warmth;

      // 3. Speech Intelligibility Peaking EQ (Consonant articulation at 3.2kHz)
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.setValueAtTime(3200, ctx.currentTime);
      presence.Q.setValueAtTime(1.2, ctx.currentTime);
      presence.gain.setValueAtTime(4.5, ctx.currentTime);
      this.presenceFilter = presence;

      // 4. Vocal Air & Crisp Sheen (High Shelf at 8kHz)
      const air = ctx.createBiquadFilter();
      air.type = 'highshelf';
      air.frequency.setValueAtTime(8000, ctx.currentTime);
      air.gain.setValueAtTime(2.0, ctx.currentTime);
      this.airFilter = air;

      // 5. Broadcast Dynamics Compressor (Keeps speech punchy, audible, and consistent)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-18, ctx.currentTime);
      comp.knee.setValueAtTime(12, ctx.currentTime);
      comp.ratio.setValueAtTime(4.0, ctx.currentTime);
      comp.attack.setValueAtTime(0.003, ctx.currentTime);
      comp.release.setValueAtTime(0.15, ctx.currentTime);
      this.compressor = comp;

      // 6. Master Output Gain
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.currentVolume, ctx.currentTime);
      this.gainNode = gain;

      // 7. Spectrum Analyser for real-time waveform visualization
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      this.analyser = analyser;

      // Wire standard DSP pipeline: hp -> warmth -> presence -> air -> comp -> gain -> analyser -> destination
      hp.connect(warmth);
      warmth.connect(presence);
      presence.connect(air);
      air.connect(comp);
      comp.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      return true;
    } catch (err) {
      console.warn('SpeechClarityEngine init failed:', err);
      return false;
    }
  }

  public getAudioContext(): AudioContext | null {
    if (!this.audioCtx) this.init();
    return this.audioCtx;
  }

  public getInputNode(): AudioNode | null {
    if (!this.audioCtx) this.init();
    return this.highPassFilter;
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1.5, volume));
    this.currentVolume = clamped;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setValueAtTime(clamped, this.audioCtx.currentTime);
    }
  }

  public setDspEnabled(enabled: boolean): void {
    this.isDspEnabled = enabled;
    if (!this.audioCtx) return;

    if (this.presenceFilter) {
      this.presenceFilter.gain.setValueAtTime(enabled ? 4.5 : 0, this.audioCtx.currentTime);
    }
    if (this.warmthFilter) {
      this.warmthFilter.gain.setValueAtTime(enabled ? 1.8 : 0, this.audioCtx.currentTime);
    }
    if (this.airFilter) {
      this.airFilter.gain.setValueAtTime(enabled ? 2.0 : 0, this.audioCtx.currentTime);
    }
  }

  public getIsDspEnabled(): boolean {
    return this.isDspEnabled;
  }

  /**
   * Returns an array of normalized audio frequency magnitudes (0 to 1) for visualization
   */
  public getFrequencyData(binCount: number = 16): number[] {
    if (!this.analyser) {
      return new Array(binCount).fill(0);
    }

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);

    const step = Math.max(1, Math.floor(dataArray.length / binCount));
    const result: number[] = [];

    for (let i = 0; i < binCount; i++) {
      const idx = Math.min(i * step, dataArray.length - 1);
      result.push(dataArray[idx] / 255.0);
    }

    return result;
  }

  public close(): void {
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}

// Global singleton instance for clean audio routing
export const globalSpeechClarityEngine = new SpeechClarityEngine();

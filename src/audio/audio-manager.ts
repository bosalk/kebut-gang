import type { AudioSfxKey, GameConfig } from '../core/types';

export class AudioManager {
  private readonly config: GameConfig;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private muted = false;
  private bgmRunning = false;
  private synthLoopTimer: number | null = null;
  private synthStep = 0;
  private preloaded = false;

  constructor(config: GameConfig) {
    this.config = config;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore browser autoplay rejection until next gesture
      });
    }
    if (!this.preloaded) {
      this.preloaded = true;
      void this.preloadExternalFiles();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private applyVolumes(): void {
    if (!this.masterGain || !this.bgmGain || !this.sfxGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.config.audio.masterVolume, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.config.audio.bgmVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.config.audio.sfxVolume, now, 0.02);
  }

  private async preloadExternalFiles(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(this.config.audio.files);
    await Promise.allSettled(
      entries.map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const contentType = resp.headers.get('content-type') ?? '';
          if (contentType.includes('text/html')) return;
          const arr = await resp.arrayBuffer();
          if (!this.ctx || arr.byteLength < 128) return;
          const decoded = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, decoded);
        } catch {
          // Graceful fallback to synthetic Web Audio API sound
        }
      }),
    );
  }

  startBgm(): void {
    this.unlock();
    if (!this.ctx || !this.bgmGain || this.bgmRunning) return;
    this.bgmRunning = true;

    const externalBgm = this.buffers.get('bgm');
    if (externalBgm) {
      const src = this.ctx.createBufferSource();
      src.buffer = externalBgm;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start();
      this.bgmSource = src;
      return;
    }

    // Playful upbeat Indonesian-street-inspired synthetic pentatonic groove fallback
    this.synthStep = 0;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    const bassPattern = [130.81, 0, 146.83, 0, 164.81, 0, 196.0, 146.83];
    const melodyPattern = [0, 2, 3, 2, 4, 3, 2, 1];
    this.synthLoopTimer = window.setInterval(() => {
      if (!this.bgmRunning || !this.ctx || !this.bgmGain || this.muted || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.synthStep % 8;

      // Soft bass bounce
      const bassFreq = bassPattern[step] ?? 0;
      if (bassFreq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bassFreq, now);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      // Plucked offbeat melody
      if (step % 2 === 1) {
        const mIdx = melodyPattern[step] ?? 0;
        const mFreq = scale[mIdx] ?? 329.63;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(mFreq, now);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 0.18);
      }

      // Crisp shaker tick
      this.playNoiseTick(now, 0.04, 5200, this.bgmGain, 0.04);
      this.synthStep += 1;
    }, 190);
  }

  stopBgm(): void {
    this.bgmRunning = false;
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // Ignore already-stopped source
      }
      this.bgmSource.disconnect();
      this.bgmSource = null;
    }
    if (this.synthLoopTimer !== null) {
      window.clearInterval(this.synthLoopTimer);
      this.synthLoopTimer = null;
    }
  }

  playSfx(key: AudioSfxKey, pitchFactor = 1): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;

    const buffer = this.buffers.get(key);
    if (buffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = pitchFactor;
      src.connect(this.sfxGain);
      src.start();
      return;
    }

    const now = this.ctx.currentTime;
    switch (key) {
      case 'lane':
        this.playTone(now, 'triangle', 260, 420, 0.08, 0.22);
        break;
      case 'jump':
        this.playTone(now, 'sine', 210, 560, 0.18, 0.3);
        this.playNoiseTick(now, 0.09, 1400, this.sfxGain, 0.1);
        break;
      case 'slide':
        this.playNoiseTick(now, 0.22, 950, this.sfxGain, 0.26);
        this.playTone(now, 'sawtooth', 220, 95, 0.18, 0.08);
        break;
      case 'pickup':
        this.playTone(now, 'sine', 580 * pitchFactor, 920 * pitchFactor, 0.11, 0.28);
        this.playTone(now + 0.055, 'triangle', 870 * pitchFactor, 1180 * pitchFactor, 0.12, 0.16);
        break;
      case 'boost':
        this.playTone(now, 'sawtooth', 180, 740, 0.42, 0.2);
        this.playTone(now + 0.08, 'triangle', 360, 980, 0.38, 0.22);
        this.playNoiseTick(now, 0.32, 2600, this.sfxGain, 0.18);
        break;
      case 'bash':
        this.playTone(now, 'square', 190, 62, 0.16, 0.24);
        this.playNoiseTick(now, 0.14, 1800, this.sfxGain, 0.25);
        break;
      case 'hit':
        this.playTone(now, 'sawtooth', 165, 42, 0.32, 0.35);
        this.playNoiseTick(now, 0.24, 650, this.sfxGain, 0.34);
        break;
      case 'gameover':
        this.playTone(now, 'triangle', 392, 293.66, 0.18, 0.22);
        this.playTone(now + 0.18, 'triangle', 293.66, 220, 0.22, 0.22);
        this.playTone(now + 0.4, 'sawtooth', 220, 120, 0.42, 0.18);
        break;
    }
  }

  private playTone(
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseTick(
    startTime: number,
    duration: number,
    filterFreq: number,
    target: AudioNode,
    peakGain: number,
  ): void {
    if (!this.ctx) return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.1;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(peakGain, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(target);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  dispose(): void {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // Ignore close error
      });
      this.ctx = null;
    }
  }
}

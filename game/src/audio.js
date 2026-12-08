// Procedural Web Audio stadium soundscape: ambient crowd, attacking swell, kicks, whistles, post clang, goal roar.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.muted = false;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(this.ctx.destination);

    this.#createCrowdAmbience();
    this.initialized = true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateCrowdExcitement(level) {
    if (!this.crowdGain || !this.crowdFilter || !this.ctx) return;
    const clamped = Math.max(0, Math.min(1, level));
    const now = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.045 + clamped * 0.14, now, 0.18);
    this.crowdFilter.frequency.setTargetAtTime(420 + clamped * 960, now, 0.22);
  }

  playKick(power = 0.6, loft = 0) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 128 + power * 78 + loft * 26;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26 + power * 0.24, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);

    this.#playNoiseBurst(0.06, 900 + power * 900, 0.08 + power * 0.09);
  }

  playBounce(intensity = 0.4) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92 + intensity * 35, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.07);
    gain.gain.setValueAtTime(0.08 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPostClang() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [510, 765, 1185, 1690];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      gain.gain.setValueAtTime(0.16 / (i + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42 - i * 0.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  playNetSwish() {
    if (!this.initialized || !this.ctx || this.muted) return;
    this.#playNoiseBurst(0.24, 1850, 0.22);
  }

  playWhistle(style = 'short') {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const pattern = style === 'fulltime'
      ? [[0, 0.2], [0.28, 0.2], [0.56, 0.52]]
      : style === 'halftime'
        ? [[0, 0.22], [0.3, 0.36]]
        : [[0, 0.26]];

    for (const [offset, dur] of pattern) {
      const start = now + offset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2840, start);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(34, start);
      lfoGain.gain.setValueAtTime(85, start);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.02);
      gain.gain.setValueAtTime(0.15, start + Math.max(0.03, dur - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.02);
      lfo.stop(start + dur + 0.02);
    }
  }

  playGoalRoar() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNetSwish();

    // Stadium crowd eruption
    const bufferSize = Math.floor(this.ctx.sampleRate * 2.4);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.9;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.linearRampToValueAtTime(1450, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(520, now + 2.3);
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    // Subtle brass stadium fanfare chord
    const notes = [261.63, 329.63, 392.0, 523.25];
    for (const freq of notes) {
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + 0.08);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, now + 0.08);
      oscGain.gain.setValueAtTime(0.001, now + 0.08);
      oscGain.gain.linearRampToValueAtTime(0.045, now + 0.22);
      oscGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);
      osc.connect(lp);
      lp.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now + 0.08);
      osc.stop(now + 1.2);
    }
  }

  #createCrowdAmbience() {
    const length = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 460;
    this.crowdFilter.Q.value = 0.85;

    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.05;

    src.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    src.start();
  }

  #playNoiseBurst(duration, centerFreq, volume) {
    const samples = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, samples, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerFreq;
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }
}

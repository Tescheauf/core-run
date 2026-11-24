/**
 * Core Run — audio.
 *
 * Every sound in the game is synthesised at runtime with the Web Audio API, so
 * the submitted folder contains no third-party audio files and needs no
 * network access. A small ambient bed and a proximity "danger" hum are mixed
 * under the one-shot effects.
 *
 * The context is created lazily on the first user gesture (browser autoplay
 * policy), and the master gain follows the volume slider / mute button.
 */

const STORAGE_KEY = 'coreRun.volume';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.muted = false;
    this.ready = false;
    this.ambient = null;
    this.danger = null;
    this.noiseBuffer = null;
    this._lastStep = 0;
    this._lastBeep = 0;
    this._readVolume();
  }

  /* ------------------------------------------------------------ settings */

  _readVolume() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored !== null) {
        const value = Number.parseFloat(stored);
        if (Number.isFinite(value)) this.volume = Math.min(1, Math.max(0, value));
      }
    } catch {
      /* localStorage can be unavailable (file://, private mode) — defaults are fine */
    }
  }

  _writeVolume() {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(this.volume));
    } catch {
      /* ignore */
    }
  }

  /** Master gain for the current volume/mute state. */
  get gain() {
    if (this.muted || this.volume <= 0) return 0;
    // Slight exponential curve: quieter at low slider values, still audible.
    return Math.pow(this.volume, 1.5) * 0.9;
  }

  setVolume(value) {
    this.volume = Math.min(1, Math.max(0, value));
    if (this.volume > 0) this.muted = false;
    this._applyGain();
    this._writeVolume();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyGain();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _applyGain() {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.gain, this.ctx.currentTime, 0.05);
  }

  /* --------------------------------------------------------------- setup */

  /** Must be called from a click/keypress handler. */
  async unlock() {
    try {
      if (!this.ctx) this._build();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.ready = this.ctx.state === 'running';
      if (this.ready && this.ambient) this.ambient.start();
    } catch (error) {
      console.warn('[audio] unavailable:', error);
    }
  }

  _build() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;

    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.gain;

    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 18;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.22;

    this.master.connect(limiter);
    limiter.connect(this.ctx.destination);

    this.noiseBuffer = this._makeNoise(1.2);
    this.ambient = new AmbientBed(this);
    this.danger = new DangerHum(this);
  }

  _makeNoise(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  _noiseSource(offset = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.loopStart = 0;
    src.start(this.ctx.currentTime, offset % this.noiseBuffer.duration);
    return src;
  }

  /* ----------------------------------------------------------- primitives */

  _tone({ freq, endFreq, type = 'sine', dur = 0.2, level = 0.2, delay = 0, attack = 0.006, filter = null }) {
    if (!this.ready || this.gain === 0) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    let node = osc;
    if (filter) {
      const biquad = ctx.createBiquadFilter();
      biquad.type = filter.type || 'lowpass';
      biquad.frequency.value = filter.freq || 1200;
      biquad.Q.value = filter.q ?? 1;
      node.connect(biquad);
      node = biquad;
    }
    node.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noiseHit({ dur = 0.12, level = 0.2, freq = 900, q = 1, type = 'bandpass', delay = 0, endFreq = null }) {
    if (!this.ready || this.gain === 0) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = this._noiseSource(Math.random());
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    filter.Q.value = q;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.stop(t0 + dur + 0.05);
  }

  /* ---------------------------------------------------------------- sfx */

  footstep(speed = 6) {
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (now - this._lastStep < 0.18) return;
    this._lastStep = now;
    this._noiseHit({ dur: 0.07, level: 0.1 + Math.min(0.08, speed * 0.01), freq: 1100, q: 0.9 });
    this._tone({ freq: 150, endFreq: 90, type: 'sine', dur: 0.08, level: 0.07 });
  }

  jump() {
    this._tone({ freq: 320, endFreq: 660, type: 'triangle', dur: 0.16, level: 0.16 });
    this._noiseHit({ dur: 0.1, level: 0.06, freq: 1800, q: 0.7, type: 'highpass' });
  }

  land() {
    this._noiseHit({ dur: 0.1, level: 0.12, freq: 380, q: 0.8, type: 'lowpass' });
    this._tone({ freq: 120, endFreq: 70, type: 'sine', dur: 0.12, level: 0.1 });
  }

  collect(index = 0) {
    const base = 523.25 * Math.pow(2, Math.min(6, index) / 12);
    [0, 4, 7, 12].forEach((semi, i) => {
      this._tone({
        freq: base * Math.pow(2, semi / 12),
        type: 'triangle',
        dur: 0.34,
        level: 0.14,
        delay: i * 0.055,
      });
    });
    this._noiseHit({ dur: 0.18, level: 0.05, freq: 5200, q: 2, type: 'highpass' });
  }

  beaconOnline() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this._tone({ freq, type: 'sine', dur: 0.9, level: 0.11, delay: i * 0.09, attack: 0.02 });
    });
    this._noiseHit({ dur: 0.5, level: 0.05, freq: 2600, q: 1.4, type: 'bandpass', endFreq: 700 });
  }

  hit() {
    this._noiseHit({ dur: 0.28, level: 0.28, freq: 1400, q: 0.6, type: 'lowpass', endFreq: 160 });
    this._tone({ freq: 220, endFreq: 55, type: 'sawtooth', dur: 0.32, level: 0.18, filter: { type: 'lowpass', freq: 900, q: 2 } });
  }

  fall() {
    this._tone({ freq: 420, endFreq: 90, type: 'sine', dur: 0.6, level: 0.16 });
    this._noiseHit({ dur: 0.45, level: 0.1, freq: 900, q: 0.8, type: 'bandpass', endFreq: 200 });
  }

  lowBattery() {
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (now - this._lastBeep < 1.15) return;
    this._lastBeep = now;
    this._tone({ freq: 880, type: 'square', dur: 0.09, level: 0.06, filter: { type: 'lowpass', freq: 2200, q: 1 } });
    this._tone({ freq: 660, type: 'square', dur: 0.09, level: 0.05, delay: 0.12, filter: { type: 'lowpass', freq: 1800, q: 1 } });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      this._tone({ freq, type: 'triangle', dur: 0.7, level: 0.13, delay: i * 0.11, attack: 0.01 });
      this._tone({ freq: freq / 2, type: 'sine', dur: 0.9, level: 0.08, delay: i * 0.11 });
    });
    this._noiseHit({ dur: 0.9, level: 0.06, freq: 4200, q: 1.2, type: 'highpass' });
  }

  fail() {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        type: 'sawtooth',
        dur: 0.5,
        level: 0.11,
        delay: i * 0.16,
        filter: { type: 'lowpass', freq: 900, q: 1.4 },
      });
    });
    this._tone({ freq: 90, endFreq: 40, type: 'sine', dur: 1.2, level: 0.12, delay: 0.5 });
  }

  uiClick() {
    this._tone({ freq: 720, endFreq: 980, type: 'square', dur: 0.06, level: 0.05, filter: { type: 'lowpass', freq: 2600 } });
  }

  /** 0 = nothing near, 1 = sentry right on top of the player. */
  setDanger(level) {
    if (!this.danger) return;
    this.danger.set(level);
  }
}

/* --------------------------------------------------------------- ambient */

class AmbientBed {
  constructor(engine) {
    this.engine = engine;
    this.started = false;
    this.nodes = [];
  }

  start() {
    if (this.started || !this.engine.ctx) return;
    const ctx = this.engine.ctx;
    this.started = true;

    // Slow pad: three detuned sines through a low-pass and a breathing LFO.
    const padGain = ctx.createGain();
    padGain.gain.value = 0;
    padGain.connect(this.engine.master);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.7;
    filter.connect(padGain);

    [55, 82.41, 110, 164.81].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = i === 3 ? 0.16 : 0.3;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      this.nodes.push(osc);
    });

    // Wind: filtered noise with a drifting band.
    const wind = ctx.createBufferSource();
    wind.buffer = this.engine.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.5;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.09;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.engine.master);
    wind.start();
    this.nodes.push(wind);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();
    this.nodes.push(lfo);

    padGain.gain.setTargetAtTime(0.16, ctx.currentTime, 2.4);
    this.padGain = padGain;
  }
}

/* ------------------------------------------------------------ danger hum */

class DangerHum {
  constructor(engine) {
    this.engine = engine;
    this.level = 0;
    this.target = 0;
    if (!engine.ctx) return;
    const ctx = engine.ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    filter.connect(this.gain);
    this.gain.connect(engine.master);

    this.osc = ctx.createOscillator();
    this.osc.type = 'sawtooth';
    this.osc.frequency.value = 58;
    this.osc.connect(filter);
    this.osc.start();
  }

  set(value) {
    this.target = Math.min(1, Math.max(0, value));
  }

  /** Called by the game loop so the hum fades rather than snapping. */
  update(dt) {
    if (!this.gain) return;
    this.level += (this.target - this.level) * Math.min(1, dt * 6);
    this.gain.gain.setTargetAtTime(this.level * 0.12, this.engine.ctx.currentTime, 0.08);
    if (this.osc) this.osc.frequency.setTargetAtTime(52 + this.level * 26, this.engine.ctx.currentTime, 0.1);
  }
}

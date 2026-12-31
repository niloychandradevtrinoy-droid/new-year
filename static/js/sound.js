// Procedural soundscape (Web Audio API) — no audio files needed
export class Soundscape {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.dayAmt = 1;
    this.speaking = false;
    this.hummingWanted = false;
    this._currentAudio = null;
    this._ttsCache = new Map();
    this._humIdx = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    // generated impulse reverb — open-air feel
    this.reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 3;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.reverb.buffer = ir;
    const rg = ctx.createGain();
    rg.gain.value = 0.35;
    this.reverb.connect(rg).connect(this.master);

    this._ambient();
    this._music();
    this._initHumming();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.2);
    if (this._currentAudio) this._currentAudio.muted = !on;
    if (!on && window.speechSynthesis) window.speechSynthesis.cancel();
  }

  _noise(sec, brown = false) {
    const ctx = this.ctx;
    const n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return b;
  }

  _loop(buffer, filterType, freq, q = 1) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.master);
    s.start();
    return { g, f };
  }

  _ambient() {
    const ctx = this.ctx;
    const wind = this._loop(this._noise(6, true), "lowpass", 500);
    this.windGain = wind.g;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 250;
    lfo.connect(lfoG).connect(wind.f.frequency);
    lfo.start();

    // crickets
    const n = ctx.sampleRate * 2;
    const cb = ctx.createBuffer(1, n, ctx.sampleRate);
    const cd = cb.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      const pulse = t % 0.66 < 0.18 && t % 0.06 < 0.032 ? 1 : 0;
      cd[i] = Math.sin(2 * Math.PI * 4400 * t) * pulse * 0.3;
    }
    this.cricketGain = ctx.createGain();
    this.cricketGain.gain.value = 0;
    [0.97, 1.05, 1.12].forEach((rate, i) => {
      const s = ctx.createBufferSource();
      s.buffer = cb;
      s.loop = true;
      s.playbackRate.value = rate;
      const p = ctx.createStereoPanner();
      p.pan.value = i - 1;
      s.connect(p).connect(this.cricketGain);
      s.start(ctx.currentTime + i * 0.23);
    });
    this.cricketGain.connect(this.master);

    this.waterGain = this._loop(this._noise(5), "bandpass", 700, 0.8).g;
    this.tyreGain = this._loop(this._noise(3, true), "bandpass", 260).g;
    this.birdTimer = setInterval(() => this._bird(), 2300);
  }

  _bird() {
    if (!this.ctx || !this.enabled || this.dayAmt < 0.3 || Math.random() < 0.35) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const base = 2200 + Math.random() * 1800;
    const notes = 2 + Math.floor(Math.random() * 4);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    pan.connect(this.master);
    pan.connect(this.reverb);
    for (let i = 0; i < notes; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const st = t + i * 0.13;
      o.frequency.setValueAtTime(base, st);
      o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), st + 0.07);
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.035 * this.dayAmt, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.1);
      o.connect(g).connect(pan);
      o.start(st);
      o.stop(st + 0.12);
    }
  }

  _music() {
    const ctx = this.ctx;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    this.musicGain.connect(lp);
    lp.connect(this.master);
    lp.connect(this.reverb);
    const chords = [
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [130.81, 196.0, 261.63, 329.63],
      [196.0, 246.94, 293.66],
    ];
    let idx = 0;
    const play = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      const ch = chords[idx++ % chords.length];
      ch.forEach((f, i) => {
        [1, 1.004].forEach((det) => {
          const o = ctx.createOscillator();
          o.type = i === 0 ? "triangle" : "sine";
          o.frequency.value = f * det;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.25, t + 1.6);
          g.gain.linearRampToValueAtTime(0.18, t + 3.6);
          g.gain.linearRampToValueAtTime(0, t + 5.2);
          o.connect(g).connect(this.musicGain);
          o.start(t);
          o.stop(t + 5.3);
        });
      });
      const mel = ch[ch.length - 1] * 2 * (Math.random() < 0.5 ? 1 : 1.122);
      [0, 1.2, 2.4].forEach((off, k) => {
        if (Math.random() < 0.35) return;
        const o = ctx.createOscillator();
        o.frequency.value = mel * (k === 1 ? 0.89 : 1);
        const vib = ctx.createOscillator();
        vib.frequency.value = 5;
        const vg = ctx.createGain();
        vg.gain.value = 3;
        vib.connect(vg).connect(o.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t + off);
        g.gain.linearRampToValueAtTime(0.12, t + off + 0.15);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + 1.3);
        o.connect(g).connect(this.musicGain);
        o.start(t + off);
        vib.start(t + off);
        o.stop(t + off + 1.4);
        vib.stop(t + off + 1.4);
      });
    };
    play();
    this.musicTimer = setInterval(play, 4800);
  }

  setMix({ night = 0, speed = 0, nearWater = 0, music = 0.05 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.dayAmt = 1 - night;
    this.cricketGain.gain.setTargetAtTime(night * 0.05, t, 0.5);
    this.windGain.gain.setTargetAtTime(0.16 + (1 - night) * 0.08, t, 0.5);
    this.waterGain.gain.setTargetAtTime(nearWater * 0.06, t, 0.5);
    this.tyreGain.gain.setTargetAtTime(Math.min(speed / 6, 1) * 0.12, t, 0.15);
    this.musicGain.gain.setTargetAtTime(music, t, 1.2);
  }

  _tone(freqs, { type = "sine", gain = 0.1, dur = 1, delayStep = 0, wet = true } = {}) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => {
      const t = t0 + i * delayStep;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      if (wet) g.connect(this.reverb);
      o.start(t);
      o.stop(t + dur + 0.05);
    });
  }

  bell() {
    this._tone([2350, 3120, 4830], { gain: 0.12, dur: 1.1 });
    setTimeout(() => this._tone([2350, 3120, 4830], { gain: 0.12, dur: 1.2 }), 220);
  }

  chime(pitch = 1) {
    this._tone([880 * pitch, 1318.5 * pitch, 1760 * pitch], { gain: 0.08, dur: 1.2, delayStep: 0.06 });
  }

  tick(final = false) {
    this._tone([final ? 523 : 1046], { type: "triangle", gain: 0.16, dur: final ? 1.6 : 0.25 });
  }

  growl() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(58, t);
    o.frequency.linearRampToValueAtTime(74, t + 0.8);
    o.frequency.linearRampToValueAtTime(52, t + 2.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.5);
    g.gain.linearRampToValueAtTime(0, t + 2.4);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 320;
    o.connect(lp).connect(g);
    g.connect(this.master);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 2.5);
  }

  rustle() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this._noise(1.6);
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 1800;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    s.connect(f).connect(g).connect(this.master);
    s.start();
  }

  launch() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(600, t);
    o.frequency.exponentialRampToValueAtTime(2400, t + 1.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.025, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1.5);
  }

  boom(distance = 60) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    if (!this._boomBuf) {
      this._boomBuf = this._noise(2.5);
      this._crackBuf = this._noise(0.03);
    }
    const t = ctx.currentTime + Math.min(distance / 340, 0.4);
    const s = ctx.createBufferSource();
    s.buffer = this._boomBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.8, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    s.connect(lp).connect(g);
    g.connect(this.master);
    g.connect(this.reverb);
    s.start(t);
    for (let i = 0; i < 12; i++) {
      const c = ctx.createBufferSource();
      c.buffer = this._crackBuf;
      const cg = ctx.createGain();
      cg.gain.value = 0.06 + Math.random() * 0.08;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2500;
      c.connect(hp).connect(cg).connect(this.master);
      c.start(t + 0.5 + Math.random() * 1.4);
    }
  }

  /* ---- Warm acoustic bamboo flute / soft breathy hum ---- */
  _initHumming() {
    const ctx = this.ctx;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;

    // Warm low-pass filter to keep the melody organic and gentle
    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.value = 1100;
    warmth.Q.value = 0.7;

    // Subtle breathy air band-pass for natural Bansuri character
    const breathNoise = ctx.createBufferSource();
    breathNoise.buffer = this._noise(4);
    breathNoise.loop = true;
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = "bandpass";
    breathFilter.frequency.value = 900;
    breathFilter.Q.value = 1.6;
    this.breathGain = ctx.createGain();
    this.breathGain.gain.value = 0;
    breathNoise.connect(breathFilter).connect(this.breathGain).connect(warmth);
    breathNoise.start();

    this.humInput = ctx.createGain();
    this.humInput.gain.value = 1;
    this.humInput.connect(warmth);
    warmth.connect(this.humGain);
    this.humGain.connect(this.master);
    this.humGain.connect(this.reverb);

    // Soulful Bengali Bhatiali / folk-inspired flute phrase (warm mid register)
    const melody = [
      [293.66, 0.85], [329.63, 0.65], [392.0, 1.05], [329.63, 0.6],
      [293.66, 0.9], [246.94, 1.2], [0, 0.7],
      [293.66, 0.7], [392.0, 0.85], [440.0, 1.05], [392.0, 0.7],
      [329.63, 0.9], [293.66, 1.25], [0, 0.85],
    ];

    let lastFreq = 293.66;
    const stepHum = () => {
      if (!this.ctx) return;
      const [freq, dur] = melody[this._humIdx++ % melody.length];
      if (this.hummingWanted && !this.speaking && this.enabled && freq > 0) {
        const t = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g1 = ctx.createGain();
        const g2 = ctx.createGain();

        // Pure sine fundamental + soft 2nd harmonic (no harsh sawtooth)
        osc1.type = "sine";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(lastFreq, t);
        osc1.frequency.exponentialRampToValueAtTime(freq, t + 0.12);
        osc2.frequency.setValueAtTime(lastFreq * 2, t);
        osc2.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.12);
        lastFreq = freq;

        // Slow gentle natural vibrato
        const vib = ctx.createOscillator();
        vib.frequency.value = 4.6;
        const vibG = ctx.createGain();
        vibG.gain.value = 1.8;
        vib.connect(vibG).connect(osc1.frequency);
        const vibG2 = ctx.createGain();
        vibG2.gain.value = 3.6;
        vib.connect(vibG2).connect(osc2.frequency);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.24, t + 0.18);
        env.gain.setValueAtTime(0.2, t + dur * 0.65);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);

        g1.gain.value = 1.0;
        g2.gain.value = 0.18;

        osc1.connect(g1).connect(env);
        osc2.connect(g2).connect(env);
        env.connect(this.humInput);

        // Gentle breath whisper synced with note
        this.breathGain.gain.cancelScheduledValues(t);
        this.breathGain.gain.setValueAtTime(0.0001, t);
        this.breathGain.gain.linearRampToValueAtTime(0.015, t + 0.15);
        this.breathGain.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);

        osc1.start(t);
        osc2.start(t);
        vib.start(t);
        osc1.stop(t + dur + 0.18);
        osc2.stop(t + dur + 0.18);
        vib.stop(t + dur + 0.18);
      }
      this._humTimer = setTimeout(stepHum, dur * 1000);
    };
    stepHum();
  }

  setHumming(on) {
    this.hummingWanted = on;
    if (this.ctx && this.humGain) {
      const target = on && !this.speaking ? 0.22 : 0;
      this.humGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
    }
  }

  /* ---- Background preloader for instant natural Bengali voice ---- */
  async preloadBangla(lines = []) {
    if (!Array.isArray(lines) || !lines.length) return;
    const queue = lines.filter((line) => line && !this._ttsCache.has(line));
    const worker = async () => {
      while (queue.length > 0) {
        const text = queue.shift();
        if (!text || this._ttsCache.has(text)) continue;
        try {
          const ctrl = new AbortController();
          const to = setTimeout(() => ctrl.abort(), 8000);
          const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}`, { signal: ctrl.signal });
          clearTimeout(to);
          if (!res.ok) continue;
          const blob = await res.blob();
          if (blob.size > 0) {
            this._ttsCache.set(text, URL.createObjectURL(blob));
          }
        } catch (_) {
          // Silently skip; speakBangla will retry or fall back
        }
      }
    };
    await Promise.all([worker(), worker()]);
  }

  /* ---- Realistic Bengali human voice via /api/tts + cached playback ---- */
  async speakBangla(text, { onStart, onEnd } = {}) {
    if (!text) return;
    if (this._currentAudio) {
      this._currentAudio.pause();
      this._currentAudio = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();

    this.speaking = true;
    if (this.ctx && this.humGain) this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    if (this.ctx && this.musicGain) this.musicGain.gain.setTargetAtTime(0.018, this.ctx.currentTime, 0.2);
    onStart && onStart();

    const finish = () => {
      this.speaking = false;
      if (this.ctx && this.humGain && this.hummingWanted) {
        this.humGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.45);
      }
      if (this.ctx && this.musicGain) {
        this.musicGain.gain.setTargetAtTime(0.05, this.ctx.currentTime, 0.5);
      }
      onEnd && onEnd();
    };

    if (!this.enabled) {
      finish();
      return;
    }

    try {
      let url = this._ttsCache.get(text);
      if (!url) {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}`, { signal: ctrl.signal });
        clearTimeout(to);
        if (!res.ok) throw new Error("tts unavailable");
        const blob = await res.blob();
        if (!blob.size) throw new Error("empty audio");
        url = URL.createObjectURL(blob);
        this._ttsCache.set(text, url);
      }
      const audio = new Audio(url);
      audio.volume = 0.96;
      audio.muted = !this.enabled;
      this._currentAudio = audio;
      audio.onended = finish;
      audio.onerror = finish;
      await audio.play();
    } catch (_) {
      // Last-resort browser SpeechSynthesis fallback in Bengali
      if (window.speechSynthesis) {
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = "bn-BD";
        utt.rate = 0.94;
        utt.pitch = 0.96;
        const voices = window.speechSynthesis.getVoices();
        const bn = voices.find((v) => /bn[-_]?BD/i.test(v.lang)) || voices.find((v) => /^bn/i.test(v.lang));
        if (bn) utt.voice = bn;
        utt.onend = finish;
        utt.onerror = finish;
        window.speechSynthesis.speak(utt);
      } else {
        finish();
      }
    }
  }

  /* ---- Fire Falcon cry ---- */
  falconCry() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(2450, t);
    o.frequency.exponentialRampToValueAtTime(3100, t + 0.14);
    o.frequency.exponentialRampToValueAtTime(1450, t + 0.9);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2300;
    bp.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    o.connect(bp).connect(g);
    g.connect(this.master);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 1.0);
  }

  /* ---- Mythical Unicorn shimmer ---- */
  unicornShimmer() {
    if (!this.ctx || !this.enabled) return;
    this._tone([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0], {
      type: "sine",
      gain: 0.07,
      dur: 1.4,
      delayStep: 0.065,
    });
  }
}

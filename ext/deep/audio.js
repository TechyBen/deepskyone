// Sound: all synthesised with Web Audio, no samples. Only while you're
// diving (behind the feed it's silent), and only after a click or a key
// (browsers don't allow sound before that).
//
// On deck: the sea, the wind, gulls, the ship's engine, the winch. Going in:
// a splash and the whole mix going under. Below: a low rumble, bubbles near
// the top, the cable, the hull creaking and groaning more the deeper you
// go, the scrubber fan inside the sphere, and each lamp's own hum. The music
// (music.js) sits under all of it.

import { Music } from './music.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Audio {
  constructor() {
    this.ctx = null;
    this.cfg = { on: true, vol: 0.6, music: 0.5 };
    this.active = false;
    this.music = null;
    this.creakT = 2;
    this.gullT = 3;
    this.bubbleT = 0;
  }

  start() {
    if (!this.cfg.on) return;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.master = ctx.createGain(); this.master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
      this.master.connect(comp).connect(ctx.destination);
      this.sfx = ctx.createGain(); this.sfx.connect(this.master);
      // Under water: one lowpass on the effects (not on the music).
      this.under = ctx.createBiquadFilter(); this.under.type = 'lowpass'; this.under.frequency.value = 18000;
      this.under.connect(this.sfx);
      this.musicGain = ctx.createGain(); this.musicGain.connect(this.master);
      this.music = new Music(ctx, this.musicGain);
      this.buildBeds();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.apply();
  }

  set({ on, vol, music }) {
    Object.assign(this.cfg, { on, vol, music });
    this.apply();
  }

  setActive(on) { this.active = on; this.apply(); }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = this.cfg.on && this.active;
    this.master.gain.setTargetAtTime(on ? this.cfg.vol : 0, t, 0.4);
    this.musicGain.gain.setTargetAtTime(this.cfg.music * 1.6, t, 0.3);
    this.music.playing = on;
  }

  noiseBuf() {
    if (this.nb) return this.nb;
    const ctx = this.ctx, b = this.nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  loopNoise(type, f, q, dest) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf(); s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    s.connect(fl).connect(g).connect(dest); s.start();
    return { g, fl };
  }

  // Constant beds, faded in and out by update().
  buildBeds() {
    const ctx = this.ctx;
    this.waves = this.loopNoise('lowpass', 700, 0.5, this.under);
    this.wind = this.loopNoise('bandpass', 900, 0.6, this.sfx);
    this.rumble = this.loopNoise('lowpass', 160, 0.8, this.sfx);
    this.fan = this.loopNoise('bandpass', 420, 2, this.sfx);
    this.hiss = this.loopNoise('highpass', 6000, 0.5, this.sfx);
    // Water past the hull while the sphere moves.
    this.flow = this.loopNoise('bandpass', 260, 0.7, this.sfx);
    // The engine and the winch motor.
    const o = this.engine = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 46;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 180;
    this.engineG = ctx.createGain(); this.engineG.gain.value = 0;
    o.connect(ef).connect(this.engineG).connect(this.under); o.start();
    const w = this.winch = ctx.createOscillator(); w.type = 'sawtooth'; w.frequency.value = 220;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 2;
    this.winchG = ctx.createGain(); this.winchG.gain.value = 0;
    w.connect(wf).connect(this.winchG).connect(this.under); w.start();
    // The lamp hum: a mains-like buzz, retuned per lamp.
    const h = this.hum = ctx.createOscillator(); h.type = 'square'; h.frequency.value = 100;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 400;
    this.humG = ctx.createGain(); this.humG.gain.value = 0;
    h.connect(hf).connect(this.humG).connect(this.sfx); h.start();
    this.humF = hf;
  }

  // s: deck, under, depth, winch (m/s), light (id), level, dome (in the
  // sphere's view), alt, creatures (for the music)
  update(dt, s) {
    if (!this.ctx || !this.music) return;
    const t = this.ctx.currentTime, on = this.cfg.on && this.active;
    this.music.update(dt, s);
    if (!on) return;
    const surf = s.under ? clamp(1 - s.depth / 30, 0, 1) : 1;
    this.under.frequency.setTargetAtTime(s.under ? 500 : 18000, t, 0.1);
    this.waves.g.gain.setTargetAtTime(s.under ? 0.25 * surf : 0.35, t, 0.4);
    this.waves.fl.frequency.setTargetAtTime(500 + 400 * Math.sin(t * 0.3) ** 2, t, 0.5);
    this.wind.g.gain.setTargetAtTime(s.under ? 0 : 0.07 + 0.04 * Math.sin(t * 0.17) ** 2, t, 0.5);
    this.engineG.gain.setTargetAtTime(s.under ? 0.05 * surf : 0.05, t, 0.5);
    this.rumble.g.gain.setTargetAtTime(s.under ? 0.12 + clamp(s.depth / 6000, 0, 1) * 0.12 : 0, t, 0.8);
    this.fan.g.gain.setTargetAtTime(s.dome ? 0.012 : 0, t, 0.5);
    const ws = Math.abs(s.winch);
    this.winchG.gain.setTargetAtTime(clamp(ws / 10, 0, 1) * (s.under ? 0.012 : 0.04), t, 0.2);
    this.winch.frequency.setTargetAtTime(160 + clamp(ws, 0, 80) * 6, t, 0.3);
    // Lamp hums.
    const hum = { off: [0, 100], halogen: [0.012, 100], led: [0.004, 240], red: [0.008, 120], uv: [0.014, 120], ir: [0.006, 60] }[s.light] || [0, 100];
    this.humG.gain.setTargetAtTime(hum[0] * s.level * (s.dome ? 1 : 0.4), t, 0.3);
    this.hum.frequency.setTargetAtTime(hum[1], t, 0.1);
    this.hiss.g.gain.setTargetAtTime(s.light === 'ir' ? 0.008 : 0, t, 0.3);
    // Gulls on deck.
    if (!s.under && (this.gullT -= dt) < 0) { this.gullT = 3 + Math.random() * 7; this.gull(); }
    // Bubbles near the top, and while moving fast.
    if (s.under && s.depth < 60 && (this.bubbleT -= dt) < 0) { this.bubbleT = 0.05 + Math.random() * 0.4 / (1 + ws * 0.2); this.bubble(); }
    // Moving: water rushing past, louder and higher the faster you go.
    this.flow.g.gain.setTargetAtTime(s.under ? clamp(ws / 25, 0, 1) * 0.09 : 0, t, 0.3);
    this.flow.fl.frequency.setTargetAtTime(200 + clamp(ws, 0, 110) * 6, t, 0.4);
    // Starting, stopping or changing speed jerks the cable: a groan from
    // the shackle and a creak from the hull.
    const acc = Math.abs(ws - (this.lastWs ?? ws)) / Math.max(dt, 1e-3);
    this.lastWs = ws;
    this.strainT = (this.strainT ?? 0) - dt;
    if (s.under && s.depth > 3 && acc > 2.5 && this.strainT < 0) {
      this.strainT = 0.9 + Math.random() * 0.6;
      this.strain(clamp(acc / 20, 0.25, 1));
    }
    // The hull complains under pressure, and more while it's on the move.
    const moving = s.under && ws > 0.4;
    if (s.under && (s.depth > 150 || moving) && (this.creakT -= dt * (1 + clamp(ws, 0, 40) * 0.12)) < 0) {
      this.creakT = 4 + Math.random() * 14 * (1 - clamp(s.depth / 11000, 0, 0.8));
      this.creak(clamp(s.depth / 11000, moving ? 0.2 : 0.1, 1));
    }
  }

  tone(f, dur, { type = 'sine', vol = 0.1, at = 0, to = null, pan = 0, dest = this.sfx } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    p.pan.value = pan;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(p).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  burst(dur, { f = 1000, type = 'bandpass', q = 1, vol = 0.2, at = 0, to = null, dest = this.sfx } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + at, s = ctx.createBufferSource();
    s.buffer = this.noiseBuf();
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  gull() {
    const p = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
      const f = 1500 + Math.random() * 500;
      this.tone(f, 0.22, { type: 'triangle', vol: 0.025, at: i * 0.26, to: f * 0.62, pan: p });
    }
  }
  bubble() { const f = 400 + Math.random() * 900; this.tone(f, 0.06, { vol: 0.02, to: f * 2.2, pan: Math.random() * 2 - 1 }); }
  creak(k) {
    const f = 70 + Math.random() * 60;
    this.burst(1.2 + k, { f, q: 12, vol: 0.35 * k, to: f * 0.7 });
    if (Math.random() < 0.4) this.tone(900 + Math.random() * 1400, 0.6, { type: 'sine', vol: 0.012, pan: Math.random() - 0.5 });
  }
  // The cable snatching: a low groan, a metallic tick or two up at the shackle.
  strain(k) {
    const f = 55 + Math.random() * 30;
    this.burst(0.9 + k * 0.6, { f, q: 9, vol: 0.28 * k, to: f * (Math.random() < 0.5 ? 0.8 : 1.25) });
    this.tone(f * 2, 0.5, { type: 'triangle', vol: 0.03 * k, to: f * 1.7 });
    for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) this.tone(1800 + Math.random() * 1800, 0.08, { type: 'square', vol: 0.006 + 0.008 * k, at: 0.05 + i * (0.06 + Math.random() * 0.1), pan: Math.random() * 0.6 - 0.3 });
  }
  splash() {
    this.burst(1.4, { f: 2000, type: 'lowpass', vol: 0.5, to: 200 });
    this.tone(80, 0.5, { vol: 0.25, to: 40 });
    this.music?.splash();
  }
  clunk() {
    this.tone(160, 0.12, { type: 'square', vol: 0.05, to: 60 });
    this.burst(0.05, { f: 3000, vol: 0.06 });
  }
  shutter() { this.burst(0.03, { f: 5000, vol: 0.08 }); this.burst(0.05, { f: 2500, vol: 0.06, at: 0.07 }); }
  latch() { this.tone(300, 0.3, { type: 'square', vol: 0.03, to: 120 }); this.burst(0.2, { f: 600, vol: 0.08 }); }
}

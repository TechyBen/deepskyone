// The music: a spectral score, generated live with Web Audio (no samples).
//
// The idea: the music is made of the same light as the picture.
//  - The pad is six voices, one per light band (optics.js), stacked as one
//    big chord: the highest voice is red, the lowest is blue. Each voice is
//    as loud as its band's daylight at your depth, so as you sink the music
//    loses its top the way the water loses its red, then orange, yellow,
//    green... until only a low blue hum is left, and then not even that.
//  - The rhythm is sunlight too: the hats go with the red, the soft kick and
//    the arpeggio with the orange and yellow. By the twilight zone they're
//    gone.
//  - Past the light, the sonar takes over the beat. It pings on each bar,
//    and its echo comes back after the real round trip to the seabed (sound
//    at 1500 m/s), so the echo closes in on the ping as the bottom comes up.
//    The delay sliding is what you hear as the floor approaching.
//  - Then the animals are the music: everything glowing or lit near you
//    plays its own instrument and rhythm, and flashes its light on its notes
//    (main.js passes the flashes on), so you see the music too. More life
//    in view, more music. Posts play a marimba, each author on their own note.
//  - The harmony darkens with depth through the modes: Lydian on deck,
//    Ionian, Mixolydian, Dorian, Aeolian, Phrygian, Locrian in the trenches.
//    The tempo slows from 88 to 48. A deep drone comes up below 300 m and
//    sags in pitch under the trench's pressure.
//  - Your light changes the mix: off opens the reverb (the dark gets big);
//    red hushes everything; UV plays each animal's note again a fourth lower
//    (a Stokes shift: fluorescence gives light back at a longer wavelength);
//    IR goes thermal: a band-limited, heartbeat-driven mix.
//  - Finds play a stinger by rarity; a legendary one lifts the key for a
//    while.

import { band } from './optics.js';

const MODES = {
  lydian: [0, 2, 4, 6, 7, 9, 11],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};
function modeAt(depth, deck) {
  if (deck) return 'lydian';
  if (depth < 60) return 'ionian';
  if (depth < 200) return 'mixolydian';
  if (depth < 600) return 'dorian';
  if (depth < 1000) return 'aeolian';
  if (depth < 4000) return 'phrygian';
  return 'locrian';
}
const ROOT = 50;   // D3
const hz = m => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Where each instrument plays: [steps per bar it may play on, chance].
const RHYTHM = {
  glass: [[0, 8], 0.45], twinkle: [[0, 2, 3, 5, 6, 8, 10, 11, 13, 14], 0.22], harp: [[0, 8], 0.4],
  sparkle: [[1, 3, 5, 7, 9, 11, 13, 15], 0.3], flute: [[0, 6, 12], 0.25], chain: [[0], 0.6],
  lure: [[0, 8], 0.8], breath: [[4, 12], 0.25], alarm: [[0, 8], 0.18], low: [[0], 0.35],
  pluck: [[2, 6, 10, 14], 0.3], whale: [[0], 0.35], clicks: [[0, 1, 2, 3, 4, 6, 8, 9, 10, 12, 14], 0.55],
  choir: [[0], 0.5], soft: [[0, 4, 8, 12], 0.22], tick: [[3, 7, 11, 15], 0.25], reed: [[0, 4, 10], 0.3],
  post: [[0, 4, 8, 12], 0.35],
};

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    // Bus: everything → tone (light-dependent lowpass) → dry + reverb → out.
    this.bus = ctx.createGain();
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 12000; this.tone.Q.value = 0.4;
    this.thermal = ctx.createBiquadFilter(); this.thermal.type = 'highpass'; this.thermal.frequency.value = 20;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain(); this.wet.gain.value = 0.3;
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(4.5);
    this.bus.connect(this.tone).connect(this.thermal);
    this.thermal.connect(this.dry).connect(out);
    this.thermal.connect(this.wet).connect(this.verb).connect(out);
    // The sonar has its own echo: a delay whose time is the round trip.
    this.sonar = ctx.createGain();
    this.echo = ctx.createDelay(8); this.echo.delayTime.value = 2;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1800;
    this.echoGain = ctx.createGain(); this.echoGain.gain.value = 0.5;
    this.sonar.connect(this.bus);
    this.sonar.connect(this.echo).connect(elp).connect(this.echoGain).connect(this.bus);
    elp.connect(fb).connect(this.echo);
    this.buildPad();
    this.buildDrone();
    // State from the game, each frame (see update()).
    this.s = { depth: 0, deck: true, under: false, light: 'off', alt: 4000, creatures: [], warm: 0 };
    this.mode = 'lydian';
    this.degree = 0;
    this.chord = this.makeChord(0);
    this.lift = 0;               // semitones up (a legendary find)
    this.liftBars = 0;
    this.step = 0; this.bar = 0;
    this.next = 0;
    this.playing = false;
    this.flashes = [];           // [time, creature, amount] for main.js
    this.pending = [];           // stingers waiting for the next step
    this.zone = 0;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    return b;
  }

  // ------------------------------------------------------------ the pad
  // Six voices (0 = lowest, blue ... 5 = highest, red), each two detuned
  // oscillators, gliding to the new chord on each change.
  buildPad() {
    const ctx = this.ctx;
    this.padFilter = ctx.createBiquadFilter(); this.padFilter.type = 'lowpass'; this.padFilter.frequency.value = 2600; this.padFilter.Q.value = 0.7;
    this.padOut = ctx.createGain(); this.padOut.gain.value = 0.11;
    this.padFilter.connect(this.padOut).connect(this.bus);
    this.voices = [];
    for (let v = 0; v < 6; v++) {
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner(); pan.pan.value = (v % 2 ? 1 : -1) * (0.15 + v * 0.1);
      const shimmer = ctx.createGain(); shimmer.gain.value = 1;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + v * 0.031;
      const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.25;
      lfo.connect(lfoAmt).connect(shimmer.gain); lfo.start();
      const oscs = [];
      for (const [type, det] of [['sawtooth', -7], ['triangle', 6]]) {
        const o = ctx.createOscillator(); o.type = type; o.detune.value = det; o.frequency.value = 220;
        const og = ctx.createGain(); og.gain.value = type === 'sawtooth' ? 0.35 : 0.8;
        o.connect(og).connect(shimmer); o.start(); oscs.push(o);
      }
      shimmer.connect(g).connect(pan).connect(this.padFilter);
      this.voices.push({ g, oscs, level: 0 });
    }
  }

  buildDrone() {
    const ctx = this.ctx;
    this.drone = ctx.createGain(); this.drone.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 3;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const la = ctx.createGain(); la.gain.value = 120;
    lfo.connect(la).connect(f.frequency); lfo.start();
    this.droneOsc = [];
    for (const [m, type, g] of [[0, 'sawtooth', 0.4], [12, 'sine', 0.6], [7, 'triangle', 0.25]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(ROOT - 12 + m);
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(f); o.start();
      this.droneOsc.push([o, m]);
    }
    f.connect(this.drone).connect(this.bus);
  }

  // ------------------------------------------------------------ harmony
  scale() { return MODES[this.lift ? 'lydian' : this.mode]; }
  // MIDI note for a scale degree (any integer; 7 = an octave up).
  note(deg, octave = 0) {
    const sc = this.scale(), o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
    return ROOT + this.lift + sc[d] + 12 * (o + octave);
  }
  makeChord(deg) {
    // Stacked thirds: root, 3rd, 5th, 7th, 9th, 11th, spread upwards.
    return [0, 2, 4, 6, 8, 10].map((k, v) => this.note(deg + k, v < 2 ? -1 : 0));
  }
  nextChord() {
    const moves = { 0: [3, 5, 4, 6, 2], 1: [4, 6, 0], 2: [5, 3, 0], 3: [0, 4, 6, 1], 4: [0, 5, 3], 5: [3, 1, 6, 0], 6: [0, 4, 2] };
    const opts = moves[this.degree] || [0];
    this.degree = opts[Math.floor(Math.random() * opts.length)];
    this.mode = modeAt(this.s.depth, this.s.deck);
    this.chord = this.makeChord(this.degree);
    const t = this.ctx.currentTime;
    for (let v = 0; v < 6; v++) for (const o of this.voices[v].oscs) o.frequency.setTargetAtTime(hz(this.chord[v]), t, 0.6);
  }

  // ------------------------------------------------------------ per frame
  // s: depth, deck (on the ship), under (below the surface), light (id),
  // alt (metres to the seabed), creatures [{ voice, dist, lit, pan, warm,
  // pitch, ref }], level (lamp level)
  update(dt, s) {
    Object.assign(this.s, s);
    if (!this.tuned) { this.tuned = true; this.mode = modeAt(s.depth, s.deck); this.degree = 6; this.nextChord(); }
    const t = this.ctx.currentTime, d = s.deck ? 0 : s.depth;
    // The pad: each voice its band's light (highest = red = band 0).
    for (let v = 0; v < 6; v++) {
      const b = band(5 - v, d);
      const lvl = s.deck ? 0.85 : clamp(b * 1.25, 0, 1);
      this.voices[v].g.gain.setTargetAtTime(lvl * (s.light === 'red' ? 0.6 : 1), t, 0.4);
    }
    // The drone under the dark, sagging in pitch in the trenches.
    this.drone.gain.setTargetAtTime(smooth(d, 250, 1600) * 0.16 * (s.light === 'ir' ? 0.5 : 1), t, 0.8);
    const sag = -smooth(d, 4000, 11000) * 100;
    for (const [o, m] of this.droneOsc) o.frequency.setTargetAtTime(hz(ROOT - 12 + m + this.lift) * 2 ** (sag / 1200), t, 1.5);
    // The light's mix.
    const L = s.light, open = L === 'off';
    const toneHz = s.deck ? 14000 : L === 'red' ? 900 : L === 'halogen' ? 3800 : L === 'led' ? 9000 : L === 'ir' ? 2200 : L === 'uv' ? 6500 : 6000;
    this.tone.frequency.setTargetAtTime(toneHz, t, 0.5);
    this.thermal.frequency.setTargetAtTime(L === 'ir' ? 260 : 20, t, 0.5);
    this.wet.gain.setTargetAtTime(s.deck ? 0.18 : clamp(0.25 + d / 4000 * 0.3 + (open ? 0.25 : 0), 0, 0.8), t, 1);
    this.padFilter.frequency.setTargetAtTime(s.deck ? 3200 : 900 + 2400 * band(1, d), t, 0.6);
    // The sonar's echo: the round trip to the bottom, slid smoothly.
    const rt = clamp(2 * Math.max(1, s.alt) / 1500, 0.06, 7.5);
    this.echo.delayTime.setTargetAtTime(rt, t, 0.8);
  }

  // ------------------------------------------------------------ scheduling
  tempo() { return 88 - 40 * smooth(this.s.deck ? 0 : Math.log10(1 + this.s.depth), 1, 4); }

  schedule() {
    const ctx = this.ctx;
    if (!this.playing || ctx.state !== 'running') { this.next = 0; return; }
    if (!this.next || this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.12) {
      this.play(this.step % 16, this.next);
      this.step++;
      if (this.step % 16 === 0) {
        this.bar++;
        const bars = this.s.depth < 200 || this.s.deck ? 2 : 4;
        if (this.bar % bars === 0) this.nextChord();
        if (this.liftBars > 0 && --this.liftBars === 0) { this.lift = 0; this.chord = this.makeChord(this.degree); }
      }
      this.next += 60 / this.tempo() / 4;
    }
  }

  play(st, t) {
    const s = this.s, d = s.deck ? 0 : s.depth;
    const red = s.deck ? 1 : band(0, d), orange = s.deck ? 1 : band(1, d), yellow = s.deck ? 1 : band(2, d);
    const L = s.light;
    // Stingers wait for the next step.
    for (const p of this.pending.splice(0)) p(t);
    // Sunlight rhythm: hats (red), kick (yellow), arpeggio (orange).
    if (red > 0.04 && st % 2 === 0) this.hat(t, red * (st % 4 === 2 ? 0.5 : 0.25));
    if (yellow > 0.05 && (st === 0 || st === 10)) this.kick(t, yellow * 0.5);
    if (orange > 0.04 && st % 2 === 0) {
      const pat = [0, 2, 1, 3, 2, 4, 3, 1];
      const deg = this.degree + [0, 2, 4, 7, 9][pat[(st / 2) % 8] % 5];
      this.pluck(t, hz(this.note(deg, 1)), orange * 0.09, 'reed');
    }
    // Sonar: the first beat of every bar once the light's mostly gone.
    if (st === 0 && s.under && d > 40) this.ping(t, smooth(d, 40, 160) * (L === 'red' ? 0.6 : 1));
    // IR: a thermal heartbeat.
    if (L === 'ir' && s.under && (st === 0 || st === 3)) this.thump(t, st ? 0.25 : 0.4);
    // The animals.
    let n = 0;
    const cs = s.creatures;
    for (const c of cs) {
      if (n >= 3) break;
      const r = RHYTHM[c.voice];
      if (!r || !r[0].includes(st)) continue;
      // Red light hushes them (fewer notes); off lets them sing.
      const p = r[1] * (L === 'red' ? 0.6 : L === 'off' ? 1.25 : 1);
      if (Math.random() > p) continue;
      const vol = clamp(1 - c.dist / 48, 0, 1) * (0.35 + 0.65 * c.lit) * (L === 'off' ? 1.25 : 1) * (L === 'ir' && !c.warm ? 0.4 : 1);
      if (vol < 0.05) continue;
      this.voice(c, t, vol, st);
      n++;
    }
  }

  // ------------------------------------------------------------ instruments
  env(g, t, a, peak, dec, end = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + dec);
  }
  osc(type, f, t, dur, peak, { a = 0.005, pan = 0, dest = this.bus, detune = 0 } = {}) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    p.pan.value = clamp(pan, -1, 1);
    this.env(g, t, a, peak, dur);
    o.connect(g).connect(p).connect(dest);
    o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  noise(t, dur, peak, { type = 'bandpass', f = 6000, q = 1, pan = 0, a = 0.002 } = {}) {
    const ctx = this.ctx;
    if (!this.nbuf) {
      this.nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const dd = this.nbuf.getChannelData(0);
      for (let i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource(); src.buffer = this.nbuf; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    this.env(g, t, a, peak, dur);
    src.connect(fl).connect(g).connect(p).connect(this.bus);
    src.start(t, Math.random()); src.stop(t + a + dur + 0.05);
  }
  hat(t, v) { this.noise(t, 0.05, v * 0.12, { type: 'highpass', f: 8000 }); }
  kick(t, v) {
    const o = this.osc('sine', 110, t, 0.35, v * 0.5);
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
  }
  thump(t, v) {
    const o = this.osc('sine', 70, t, 0.3, v * 0.45);
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.2);
  }
  pluck(t, f, v, kind = 'tri', pan = 0) {
    if (kind === 'reed') {
      this.osc('square', f, t, 0.35, v * 0.5, { a: 0.02, pan, detune: -4 });
      this.osc('sawtooth', f, t, 0.3, v * 0.3, { a: 0.02, pan, detune: 5 });
    } else this.osc('triangle', f, t, 0.4, v, { pan });
  }
  bell(t, f, v, pan = 0, dur = 2.2) {
    this.osc('sine', f, t, dur, v, { pan });
    this.osc('sine', f * 2.76, t, dur * 0.4, v * 0.35, { pan });
    this.osc('sine', f * 5.4, t, dur * 0.15, v * 0.15, { pan });
  }
  ping(t, v) {
    this.onPing?.(Math.max(0, t - this.ctx.currentTime), v);
    const f = hz(this.note(this.degree, 2));
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    o.frequency.setValueAtTime(f * 1.01, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.3);
    this.env(g, t, 0.004, 0.11 * v, 1.6);
    o.connect(g).connect(this.sonar);
    o.start(t); o.stop(t + 1.7);
  }
  // Ping now (Space): a manual sonar sweep.
  pingNow() { if (this.playing) this.ping(this.ctx.currentTime + 0.01, 1.2); }

  // One animal's note. Flashes go out to main.js at the note's time.
  voice(c, t, vol, st) {
    const deg = this.degree, pan = c.pan || 0;
    const chordTone = k => this.note(deg + [0, 2, 4, 7, 9, 11][k % 6], 0);
    const flash = (at, amt = 1) => this.flashes.push([at, c.ref, amt]);
    const uv = this.s.light === 'uv';
    const echo = (f, at, v2) => { if (uv) this.osc('sine', f * 2 ** (-5 / 12), at + 0.18, 0.8, v2 * 0.4, { pan: -pan * 0.5, a: 0.02 }); };
    let f;
    switch (c.voice) {
      case 'glass': f = hz(chordTone(Math.floor(Math.random() * 4)) + 24); this.bell(t, f, vol * 0.08, pan); flash(t); break;
      case 'twinkle': f = hz(chordTone(Math.floor(Math.random() * 6)) + 24); this.osc('triangle', f, t, 0.18, vol * 0.05, { pan }); flash(t, 0.6); break;
      case 'harp':
        for (let i = 0; i < 4; i++) { const ff = hz(chordTone(i) + 12); this.osc('triangle', ff, t + i * 0.09, 0.9, vol * 0.06, { pan }); flash(t + i * 0.09, 0.5); echo(ff, t + i * 0.09, vol * 0.06); }
        f = 0; break;
      case 'sparkle':
        for (let i = 0; i < 3; i++) { const ff = hz(chordTone(Math.floor(Math.random() * 6)) + 36); this.osc('sine', ff, t + i * 0.04, 0.08, vol * 0.035, { pan: pan + (Math.random() - 0.5) * 0.3 }); }
        flash(t, 1); f = 0; break;
      case 'flute':
        f = hz(chordTone(Math.floor(Math.random() * 3) + 1) + 12);
        this.osc('sine', f, t, 1.2, vol * 0.07, { a: 0.12, pan });
        this.noise(t, 0.9, vol * 0.025, { f, q: 8, pan, a: 0.1 }); flash(t, 0.7); break;
      case 'chain':
        for (let i = 0; i < 6; i++) { const ff = hz(chordTone(5 - i) + 12); this.bell(t + i * 0.16, ff, vol * 0.05, pan, 1.2); flash(t + i * 0.16, 0.8); echo(ff, t + i * 0.16, vol * 0.05); }
        f = 0; break;
      case 'lure': f = hz(this.note(deg, -1)); this.osc('sine', f, t, 0.5, vol * 0.14, { a: 0.03, pan }); flash(t, 1.2); break;
      case 'breath':
        f = hz(chordTone(2));
        this.noise(t, 1.4, vol * 0.04, { type: 'bandpass', f: f * 2, q: 3, pan, a: 0.5 });
        this.osc('sine', f, t, 1.6, vol * 0.05, { a: 0.5, pan }); flash(t + 0.4, 0.6); break;
      case 'alarm':
        for (let i = 0; i < 8; i++) { const ff = hz(chordTone(i % 2 ? 4 : 2) + 12); this.osc('sine', ff, t + i * 0.06, 0.08, vol * 0.05, { pan: Math.sin(i) * 0.6 + pan * 0.4 }); }
        flash(t, 1.3); f = 0; break;
      case 'low': f = hz(this.note(deg, -2)); this.osc('sine', f, t, 2.5, vol * 0.12, { a: 0.3, pan }); flash(t, 0.5); break;
      case 'pluck': f = hz(chordTone(Math.floor(Math.random() * 4))); this.osc('triangle', f, t, 0.3, vol * 0.08, { pan }); flash(t, 0.8); break;
      case 'whale': {
        const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
        f = hz(this.note(deg + 4, -1));
        o.type = 'sine'; p.pan.value = pan;
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.66, t + 2.2);
        this.env(g, t, 0.6, vol * 0.12, 2.2);
        o.connect(g).connect(p).connect(this.bus); o.start(t); o.stop(t + 3);
        flash(t + 0.5, 0.4); break;
      }
      case 'clicks': this.noise(t, 0.015, vol * 0.25, { type: 'bandpass', f: 3500, q: 4, pan }); f = 0; break;
      case 'choir':
        for (let k = 0; k < 4; k++) {
          const ff = hz(chordTone(k));
          this.osc('sawtooth', ff, t, 3.5, vol * 0.025, { a: 1.2, pan: (k - 1.5) * 0.3, detune: (k - 1.5) * 4 });
          this.osc('sawtooth', ff, t, 3.5, vol * 0.02, { a: 1.2, pan: (k - 1.5) * -0.3, detune: (1.5 - k) * 6 });
        }
        flash(t, 1); flash(t + 1.2, 1.4); f = 0; break;
      case 'soft': f = hz(chordTone(Math.floor(Math.random() * 3)) + 12); this.osc('triangle', f, t, 0.8, vol * 0.06, { a: 0.05, pan }); flash(t, 0.6); break;
      case 'tick': this.osc('sine', 1400 + Math.random() * 300, t, 0.04, vol * 0.05, { pan }); this.noise(t, 0.02, vol * 0.03, { f: 3000, q: 5, pan }); f = 0; break;
      case 'reed': f = hz(chordTone(Math.floor(Math.random() * 4))); this.pluck(t, f, vol * 0.08, 'reed', pan); flash(t, 0.4); break;
      case 'post': {
        // A marimba, each author on their own degree of the scale.
        f = hz(this.note(deg + (c.pitch ?? 0), 1));
        this.osc('sine', f, t, 0.5, vol * 0.1, { pan });
        this.osc('sine', f * 4, t, 0.08, vol * 0.04, { pan });
        flash(t, 1);
        break;
      }
      default: return;
    }
    if (f) echo(f, t, vol * 0.07);
  }

  // ------------------------------------------------------------ events
  stinger(rank) {
    this.pending.push(t => {
      const d = this.degree, n = k => hz(this.note(d + k, 2));
      if (rank === 0) this.bell(t, n(4), 0.06);
      else if (rank === 1) { this.bell(t, n(2), 0.06); this.bell(t + 0.18, n(4), 0.07); }
      else if (rank === 2) [0, 2, 4, 7].forEach((k, i) => this.bell(t + i * 0.13, n(k), 0.07));
      else if (rank === 3) {
        for (const k of [0, 2, 4, 6, 8]) this.osc('sawtooth', n(k) / 2, t, 3, 0.012, { a: 0.8, pan: (k - 4) / 6 });
        [0, 2, 4, 7, 9, 11].forEach((k, i) => this.bell(t + 0.4 + i * 0.12, n(k), 0.06));
      } else {
        // Legendary: the key lifts a minor third for a while, a choir swells.
        this.lift = 3; this.liftBars = 16;
        this.chord = this.makeChord(this.degree);
        for (let v = 0; v < 6; v++) for (const o of this.voices[v].oscs) o.frequency.setTargetAtTime(hz(this.chord[v]), t, 1.2);
        for (const k of [0, 2, 4, 6]) {
          this.osc('sawtooth', hz(this.note(this.degree + k, 0)), t, 6, 0.02, { a: 2, pan: (k - 3) / 4, detune: -6 });
          this.osc('sawtooth', hz(this.note(this.degree + k, 0)), t, 6, 0.02, { a: 2, pan: (3 - k) / 4, detune: 6 });
        }
        [0, 4, 7, 9, 11, 14].forEach((k, i) => this.bell(t + 1 + i * 0.2, n(k), 0.07));
      }
    });
  }

  // A new zone: one deep bell toll (and the mode follows at the next chord).
  toll() {
    this.pending.push(t => {
      const f = hz(this.note(this.degree, -1));
      this.bell(t, f, 0.12, 0, 5);
      this.osc('sine', f / 2, t, 5, 0.1, { a: 0.02 });
    });
  }

  // Through the surface: everything goes under.
  splash() {
    const t = this.ctx.currentTime;
    this.tone.frequency.cancelScheduledValues(t);
    this.tone.frequency.setValueAtTime(14000, t);
    this.tone.frequency.exponentialRampToValueAtTime(900, t + 0.25);
    this.tone.frequency.setTargetAtTime(6000, t + 0.6, 1.5);
  }

  // Flashes due by now, for main.js to light.
  takeFlashes() {
    const now = this.ctx.currentTime, out = [];
    this.flashes = this.flashes.filter(f => { if (f[0] <= now) { out.push(f); return false; } return f[0] < now + 10; });
    return out;
  }
}

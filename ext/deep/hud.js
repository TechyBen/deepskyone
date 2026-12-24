// The HUD, crisp at screen resolution over the chunky view: the dome's rim
// and the sphere's gauges (depth, pressure, temperature, cable, the lamps,
// a sonar), zone banners, finds, labels, and the cards (a post, a specimen,
// the log). Only while diving: behind the feed nothing shows.

import * as THREE from './vendor/three.module.js';
import { ZONES, pressure, temperature } from './optics.js';
import { LIGHTS } from './sub.js';
import { SPECIES, RARITY, NEEDS, SPOT_TIME } from './creatures.js';

const INK = '#cfe9ff', DIM = 'rgba(207, 233, 255, 0.55)', AMBER = '#ffcf73';
const FONT = 'ui-monospace, "Cascadia Mono", Consolas, monospace';

const css = `
  #hud { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; display: none; }
  body.dive #hud { display: block; }
  .tag { position: fixed; left: 0; top: 0; display: none; align-items: center; gap: 8px; padding: 4px 10px 4px 4px;
    border-radius: 999px; background: rgba(4, 10, 18, .62); backdrop-filter: blur(4px); color: ${INK};
    font: 12px/1.25 system-ui, -apple-system, "Segoe UI", sans-serif; pointer-events: none; white-space: nowrap;
    border: 1px solid rgba(160, 210, 255, .3); transform: translate(-50%, -140%); }
  .tag.on { display: flex; }
  .tag.plain { padding: 3px 10px; }
  .tag img, .card .av { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; background: #234; flex: none; }
  .tag b { color: #fff; font-weight: 650; }
  .tag span { opacity: .75; }
  .card, .log { position: fixed; left: 50%; bottom: 26px; width: min(500px, calc(100vw - 32px)); box-sizing: border-box;
    padding: 14px 16px 12px; border-radius: 18px; background: rgba(6, 12, 22, .88); backdrop-filter: blur(10px);
    color: #e6eef8; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
    box-shadow: 0 0 0 1px rgba(140, 200, 255, .12), 0 10px 40px rgba(0, 0, 0, .5); pointer-events: auto; transform: translate(-50%, 0); }
  .card.glow { animation: glow 1.6s ease-out; }
  @keyframes glow { 0% { box-shadow: 0 0 0 2px var(--gc, #8cf), 0 0 70px 26px var(--gc, #8cf); } 100% { box-shadow: 0 0 0 1px rgba(140, 200, 255, .12), 0 10px 40px rgba(0, 0, 0, .5); } }
  .card .head { display: flex; align-items: center; gap: 10px; }
  .card .av { width: 38px; height: 38px; }
  .card .who { flex: 1; min-width: 0; }
  .card .who b { display: block; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card .who span { opacity: .6; font-size: 12.5px; }
  .card .x, .log .x { border: 0; background: rgba(255, 255, 255, .08); color: inherit; width: 28px; height: 28px; border-radius: 50%;
    cursor: pointer; font: 16px/1 system-ui; flex: none; }
  .card .x:hover, .log .x:hover { background: rgba(255, 255, 255, .16); }
  .card p { margin: 10px 0 8px; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 22vh; overflow: auto; }
  .card .media { display: grid; gap: 4px; margin: 8px 0; border-radius: 12px; overflow: hidden; }
  .card .media.n2, .card .media.n3, .card .media.n4 { grid-template-columns: 1fr 1fr; }
  .card .media img { width: 100%; height: 120px; object-fit: cover; display: block; background: #123; }
  .card .media.n1 img { height: auto; max-height: 200px; }
  .card .link { display: flex; gap: 10px; align-items: center; margin: 8px 0; padding: 8px; border-radius: 12px; background: rgba(255, 255, 255, .06); font-size: 13px; }
  .card .link img { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; }
  .card .note { font-size: 12px; opacity: .6; margin: 4px 0; }
  .card .hint, .log .hint { font-size: 11.5px; opacity: .55; margin-top: 6px; }
  .card kbd, .log kbd { font: inherit; padding: 0 4px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 4px; }
  .chip { display: inline-block; font-size: 11px; padding: 1px 7px; border-radius: 6px; margin-left: 6px; vertical-align: 1px; font-weight: 600; }
  .card .sci { font-style: italic; opacity: .7; font-size: 13px; }
  .card .facts { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; font-size: 12.5px; margin: 8px 0 2px; opacity: .85; }
  .card .facts dt { opacity: .6; }
  .card .facts dd { margin: 0; }
  .log { bottom: auto; top: 50%; transform: translate(-50%, -50%); width: min(760px, calc(100vw - 32px)); max-height: 82vh; overflow: auto; }
  .log h2 { margin: 0; font-size: 16px; font-weight: 650; flex: 1; }
  .log .top { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
  .log .resets { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .log .resets button { border: 1px solid rgba(255, 150, 130, .35); background: rgba(255, 120, 100, .08); color: #ffc8bc; font: inherit; font-size: 11.5px;
    padding: 5px 10px; border-radius: 8px; cursor: pointer; }
  .log .resets button:hover { background: rgba(255, 120, 100, .18); }
  .log .resets button.sure { background: rgba(255, 110, 90, .35); color: #fff; }
  .log h3 { margin: 12px 0 4px; font-size: 12px; letter-spacing: .12em; text-transform: uppercase; opacity: .6; font-weight: 600; }
  .log ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 4px 12px; }
  .log li { font-size: 13px; padding: 3px 0; border-bottom: 1px solid rgba(255, 255, 255, .05); }
  .log li.unknown { opacity: .55; }
  .log li small { display: block; opacity: .6; font-size: 11.5px; }
  .demo { display: inline-block; font-size: 11px; padding: 1px 6px; border-radius: 6px; background: rgba(255, 207, 115, .18); color: ${AMBER}; margin-left: 6px; }
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function ago(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
const num = n => Math.round(n).toLocaleString('en-GB');

export class Hud {
  constructor({ onClose }) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    this.canvas = el('canvas'); this.canvas.id = 'hud';
    this.g = this.canvas.getContext('2d');
    this.tag = el('div', 'tag');
    this.tagImg = el('img'); this.tagImg.alt = '';
    this.tagText = el('div');
    this.tag.append(this.tagImg, this.tagText);
    document.body.append(this.canvas, this.tag);
    this.card = null; this.cardPost = null; this.cardSpec = null;
    this.logEl = null;
    this.onClose = onClose;
    this.banner = null;      // { title, sub, t }
    this.toasts = [];        // { title, sub, col, t }
    this.status = '';
    this.rim = null;
    this.v = new THREE.Vector3();
    this.rings = []; this.echoes = new Map(); this.wallEchoes = [];
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.dpr = dpr;
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    this.rim = null;
  }

  project(p, camera) {
    const v = this.v.copy(p).project(camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }

  showBanner(title, sub) { this.banner = { title, sub, t: 0 }; }
  toast(title, sub, col) { this.toasts.push({ title, sub, col, t: 0 }); if (this.toasts.length > 3) this.toasts.shift(); }

  // ------------------------------------------------------------ the dome rim
  // Drawn once per size: the steel ring round the window and the dark
  // inside of the sphere past it, with bolts.
  drawRim() {
    const W = this.canvas.width, H = this.canvas.height, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d'), cx = W / 2, cy = H / 2;
    const R = Math.max(H * 0.6, W * 0.43), ring = Math.max(26, R * 0.05);
    // The inside of the sphere: dark, a little light catching the curve.
    const ig = g.createRadialGradient(cx, cy, R, cx, cy, Math.hypot(W, H) * 0.6);
    ig.addColorStop(0, '#1a2026'); ig.addColorStop(0.25, '#0c1014'); ig.addColorStop(1, '#040506');
    g.fillStyle = ig; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(cx, cy, R + ring, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'source-over';
    // The ring: brushed steel, darker inner lip.
    const rg = g.createRadialGradient(cx, cy, R - 2, cx, cy, R + ring);
    rg.addColorStop(0, '#05080a'); rg.addColorStop(0.12, '#3a434c'); rg.addColorStop(0.45, '#8a949e'); rg.addColorStop(0.7, '#4a535c'); rg.addColorStop(1, '#14191e');
    g.beginPath(); g.arc(cx, cy, R + ring, 0, Math.PI * 2); g.arc(cx, cy, R, 0, Math.PI * 2, true);
    g.fillStyle = rg; g.fill('evenodd');
    // A highlight across the top left.
    g.strokeStyle = 'rgba(255, 255, 255, 0.18)'; g.lineWidth = ring * 0.15;
    g.beginPath(); g.arc(cx, cy, R + ring * 0.45, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
    // Bolts.
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, x = cx + Math.cos(a) * (R + ring * 0.5), y = cy + Math.sin(a) * (R + ring * 0.5);
      g.fillStyle = '#20262c'; g.beginPath(); g.arc(x, y, ring * 0.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#9aa4ae'; g.beginPath(); g.arc(x - ring * 0.04, y - ring * 0.04, ring * 0.12, 0, Math.PI * 2); g.fill();
    }
    // A faint reflection on the glass.
    g.strokeStyle = 'rgba(200, 230, 255, 0.05)'; g.lineWidth = R * 0.05;
    g.beginPath(); g.arc(cx - R * 0.12, cy - R * 0.1, R * 0.82, Math.PI * 1.12, Math.PI * 1.38); g.stroke();
    this.rim = c;
  }

  // ------------------------------------------------------------ per frame
  // s: dive (diving at all), dome, phase, depth, rate, cable, light, level,
  // zone, alt, sub (yaw for the sonar), creatures, hover, camera, logCount,
  // site, sky, prompt
  draw(s, dt) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height, k = this.dpr;
    g.clearRect(0, 0, W, H);
    this.placeTag(s);
    if (!s.dive) return;
    if (s.dome) {
      if (!this.rim) this.drawRim();
      g.drawImage(this.rim, 0, 0);
    }
    g.save();
    g.scale(k, k);
    const w = innerWidth, h = innerHeight, pad = 18;
    g.textBaseline = 'top';
    if (s.phase === 'deck') {
      this.text(g, 'deepskyone', w / 2, h * 0.2, 30, '#ffffff', 'center', 0.3);
      this.text(g, `${s.site.name} · ${num(s.site.depth)} m to the bottom · ${s.sky.name}`, w / 2, h * 0.2 + 42, 14, '#eaf4ff', 'center');
      this.text(g, s.prompt, w / 2, h * 0.2 + 66, 13, AMBER, 'center');
    } else {
      // Top left: depth and the zone.
      const zone = ZONES[s.zone];
      this.text(g, `${num(s.depth)} m`, pad + 8, pad + 6, 28, INK);
      this.text(g, `${zone.name.toUpperCase()}`, pad + 8, pad + 42, 11, DIM, 'left', 0.2);
      const rate = s.rate;
      this.text(g, `${rate > 0.05 ? '▼' : rate < -0.05 ? '▲' : '■'} ${Math.abs(rate).toFixed(1)} m/s`, pad + 8, pad + 58, 12, INK);
      // Top right: pressure, temperature, cable, the log.
      const rx = w - pad - 8;
      this.text(g, `${pressure(s.depth).toFixed(1)} atm`, rx, pad + 6, 16, INK, 'right');
      this.text(g, `${temperature(s.depth).toFixed(1)} °C`, rx, pad + 28, 13, DIM, 'right');
      this.text(g, `cable ${num(s.cable)} m`, rx, pad + 46, 12, DIM, 'right');
      this.text(g, `log ${s.logCount}/${SPECIES.length}  (J · Q)`, rx, pad + 64, 12, DIM, 'right');
      // Bottom left: the lamps.
      this.lamps(g, pad + 8, h - pad - 30, s);
      // Bottom right: the sonar.
      this.sonar(g, w - pad - 70, h - pad - 70, 62, s, dt);
      // Bottom centre: hints.
      if (this.status) this.hints(g, w, h, pad);
    }
    // Banner and finds.
    if (this.banner) {
      const b = this.banner;
      b.t += dt;
      const a = Math.min(1, b.t / 1.2, Math.max(0, (6 - b.t) / 1.5));
      if (b.t > 6) this.banner = null;
      g.globalAlpha = a;
      this.text(g, b.title, w / 2, h * 0.16, 24, '#ffffff', 'center', 0.45);
      this.text(g, b.sub, w / 2, h * 0.16 + 34, 12.5, INK, 'center', 0.15);
      g.globalAlpha = 1;
    }
    let ty = h * 0.7;
    for (const t of this.toasts) {
      t.t += dt;
      const a = Math.min(1, t.t / 0.4, Math.max(0, (5.5 - t.t) / 1));
      g.globalAlpha = a;
      this.text(g, t.title, w / 2, ty, 15, t.col, 'center', 0.1);
      this.text(g, t.sub, w / 2, ty + 20, 12, INK, 'center');
      g.globalAlpha = 1;
      ty += 48;
    }
    this.toasts = this.toasts.filter(t => t.t < 5.5);
    g.restore();
  }

  text(g, str, x, y, size, col, align = 'left', spacing = 0) {
    g.font = `${size >= 20 ? 600 : 500} ${size}px ${FONT}`;
    g.textAlign = align;
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}em`;
    g.fillStyle = 'rgba(0, 0, 0, 0.55)';
    g.fillText(str, x + 1, y + 1);
    g.fillStyle = col;
    g.fillText(str, x, y);
    if ('letterSpacing' in g) g.letterSpacing = '0em';
  }

  // The controls line, fitted into the gap between the lamps and the sonar,
  // wrapped at its ' · ' breaks. If the gap is too narrow it goes above the
  // lamps instead, still clear of the sonar.
  hints(g, w, h, pad) {
    const size = 11.5, lh = 15;
    const left = pad + 8 + LIGHTS.length * 44 + 14, right = w - pad - 150;
    let x0 = left, x1 = right, bottom = h - pad - 14;
    if (x1 - x0 < 240) { x0 = pad + 8; bottom = h - pad - 30 - 18 - lh - 4; }
    g.font = `500 ${size}px ${FONT}`;
    const parts = this.status.split(' · '), lines = [];
    let cur = '';
    for (const p of parts) {
      const next = cur ? cur + ' · ' + p : p;
      if (cur && g.measureText(next).width > x1 - x0) { lines.push(cur); cur = p; } else cur = next;
    }
    if (cur) lines.push(cur);
    const cx = (x0 + x1) / 2;
    lines.forEach((l, i) => this.text(g, l, cx, bottom - (lines.length - 1 - i) * lh, size, DIM, 'center'));
  }

  lamps(g, x, y, s) {
    const bw = 40, gap = 4;
    for (const [i, L] of LIGHTS.entries()) {
      const on = s.light === L, bx = x + i * (bw + gap);
      g.fillStyle = on ? 'rgba(10, 20, 30, 0.85)' : 'rgba(10, 20, 30, 0.45)';
      g.strokeStyle = on ? L.ui : 'rgba(160, 200, 240, 0.25)';
      g.lineWidth = on ? 2 : 1;
      g.beginPath(); g.roundRect(bx, y, bw, 26, 6); g.fill(); g.stroke();
      g.font = `600 10px ${FONT}`; g.textAlign = 'center';
      g.fillStyle = on ? L.ui : DIM;
      g.fillText(L.short, bx + bw / 2, y + 5);
      g.font = `500 8px ${FONT}`;
      g.fillText(L.key, bx + bw / 2, y + 16);
    }
    this.text(g, s.light.name + (s.level < 1 ? ' …' : ''), x, y - 18, 12, s.light.ui);
  }

  // The sonar: heading-up, so the top of the screen is always where the
  // sphere is looking, and the world turns round you as you turn (the N
  // on the rim shows where north has gone). Nothing shows until a ping
  // finds it: each ping is a ring running out from the middle, and what it
  // passes (animals, the canyon walls) lights up where it was, then fades.
  // The music pings softly once a bar; Space sends a strong ping that
  // reaches further and lasts longer, then needs a few seconds to recharge.
  ping(strong, walls = []) {
    this.rings.push({ t: 0, strong, walls, hit: new Set() });
    if (this.rings.length > 4) this.rings.shift();
  }

  sonar(g, cx, cy, r, s, dt) {
    const RANGE = 60, now = performance.now() / 1000;
    // Heading-up frame: forward is the way you're looking, flattened.
    const fx = s.fwd.x, fz = s.fwd.z, fl = Math.hypot(fx, fz) || 1, Fx = fx / fl, Fz = fz / fl;
    const toScreen = (wx, wz) => {
      const dx = wx - s.eye.x, dz = wz - s.eye.z;
      // Right of forward (y up) is (-Fz, Fx); screen y runs down.
      return [(dx * -Fz + dz * Fx) / RANGE * r, -(dx * Fx + dz * Fz) / RANGE * r, Math.hypot(dx, dz)];
    };
    g.fillStyle = 'rgba(4, 16, 22, 0.78)';
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120, 255, 200, 0.22)'; g.lineWidth = 1;
    for (const f of [0.33, 0.66, 1]) { g.beginPath(); g.arc(cx, cy, r * f, 0, Math.PI * 2); g.stroke(); }
    // Where you're looking: a faint wedge up the screen.
    g.fillStyle = 'rgba(120, 255, 200, 0.06)';
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); g.fill();
    // North on the rim.
    const [nx, ny] = toScreen(s.eye.x, s.eye.z - RANGE), nl = Math.hypot(nx, ny) || 1;
    this.text(g, 'N', cx + nx / nl * (r - 8), cy + ny / nl * (r - 8) - 5, 9, 'rgba(160, 255, 210, 0.7)', 'center');
    // The rings, and what they find.
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    for (const ring of this.rings) {
      ring.t += dt;
      const T = ring.strong ? 1.3 : 1.6, R = ring.t / T * RANGE;
      if (R < RANGE * 1.05) {
        g.strokeStyle = `rgba(150, 255, 210, ${(ring.strong ? 0.7 : 0.35) * (1 - R / RANGE * 0.6)})`;
        g.lineWidth = ring.strong ? 2 : 1;
        g.beginPath(); g.arc(cx, cy, R / RANGE * r, 0, Math.PI * 2); g.stroke();
      }
      for (const c of s.creatures) {
        if (ring.hit.has(c)) continue;
        const d = Math.hypot(c.group.position.x - s.eye.x, c.group.position.z - s.eye.z);
        if (d <= R && d < RANGE) { ring.hit.add(c); this.echoes.set(c, { x: c.group.position.x, z: c.group.position.z, t: now, life: ring.strong ? 7 : 3.5 }); }
      }
      for (const w of ring.walls) if (!w.shown && w.d <= R) { w.shown = true; this.wallEchoes.push({ x: w.x, z: w.z, t: now, life: ring.strong ? 8 : 4 }); }
    }
    this.rings = this.rings.filter(x => x.t < 8);
    // The canyon walls: short dashes.
    this.wallEchoes = this.wallEchoes.filter(w => now - w.t < w.life);
    for (const w of this.wallEchoes) {
      const [x, y] = toScreen(w.x, w.z), a = 1 - (now - w.t) / w.life;
      g.fillStyle = `rgba(120, 220, 190, ${0.55 * a})`;
      g.fillRect(cx + x - 1.5, cy + y - 1.5, 3, 3);
    }
    // Animals: dots where the ping found them (they've moved on since).
    for (const [c, e] of this.echoes) {
      const age = now - e.t;
      if (age > e.life || c.dead) { this.echoes.delete(c); continue; }
      const [x, y] = toScreen(e.x, e.z), a = 1 - age / e.life;
      const big = Math.min(4, 1.5 + (c.radius || 0.5) * 0.4);
      g.fillStyle = c.post ? `rgba(255, 210, 122, ${a})` : `rgba(140, 255, 200, ${a * (c.logged ? 0.95 : 0.6)})`;
      g.beginPath(); g.arc(cx + x, cy + y, big * (1 + (1 - Math.min(1, age * 3)) * 0.8), 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // You, pointing up.
    g.fillStyle = '#e6fff4';
    g.beginPath(); g.moveTo(cx, cy - 5); g.lineTo(cx + 4, cy + 4); g.lineTo(cx - 4, cy + 4); g.fill();
    // The strong ping recharging: an arc round the rim.
    const cd = s.pingCD || 0;
    if (cd > 0) {
      g.strokeStyle = 'rgba(255, 211, 138, 0.8)'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd / s.pingMax)); g.stroke();
    }
    this.text(g, cd > 0 ? 'PING …' : 'SPACE · PING', cx, cy - r - 16, 9.5, cd > 0 ? 'rgba(255, 211, 138, 0.8)' : DIM, 'center');
    const alt = s.alt;
    this.text(g, alt < 2000 ? `ALT ${num(alt)} m` : 'ALT ----', cx, cy + r + 4, 10.5, alt < 100 ? AMBER : DIM, 'center');
  }

  // A name tag over the animal under the cursor: who posted it, or what it is.
  placeTag(s) {
    // What you clicked to spot comes first; else a known animal or a post
    // under the cursor. Unknown animals get no tag until you click them.
    const sp = s.dive ? s.spotting : null;
    let c = sp || (s.dive ? s.hover : null);
    if (c && !sp && !c.post && !s.log[c.spec.id]) c = null;
    if (!c || this.card) { this.tag.classList.remove('on'); return; }
    const p = this.project(c.group.position, s.camera);
    if (!p) { this.tag.classList.remove('on'); return; }
    this.tag.style.left = `${p.x}px`;
    this.tag.style.top = `${p.y}px`;
    this.tag.classList.add('on');
    if (c.post) {
      const [handle, name, avatar] = s.people[c.post.did] || [c.post.did, '', ''];
      this.tag.classList.remove('plain');
      this.tagImg.style.display = avatar ? '' : 'none';
      if (avatar && this.tagImg.src !== avatar) this.tagImg.src = avatar;
      this.tagText.innerHTML = '';
      this.tagText.append(el('b', '', name || handle), el('span', '', ` @${handle}`));
    } else if (sp) {
      this.tag.classList.add('plain');
      this.tagImg.style.display = 'none';
      const k = Math.min(1, c.seen / SPOT_TIME), n = 10, done = Math.round(k * n);
      this.tagText.innerHTML = '';
      this.tagText.append(el('b', '', 'Spotting '), el('span', '', `${'▮'.repeat(done)}${'▯'.repeat(n - done)}${c.lost > 0.3 ? '  keep it in view' : ''}`));
    } else {
      this.tag.classList.add('plain');
      this.tagImg.style.display = 'none';
      this.tagText.innerHTML = '';
      this.tagText.append(el('b', '', c.spec.name));
    }
  }

  // ------------------------------------------------------------ cards
  closeCard(quick = false) {
    const c = this.card;
    if (!c) return;
    this.card = null; this.cardPost = null; this.cardSpec = null;
    if (quick) { c.remove(); return; }
    c.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 20px) scale(0.96)' }], { duration: 220 }).onfinish = () => c.remove();
    this.onClose?.();
  }

  bloom(card, from, col) {
    document.body.append(card);
    card.style.setProperty('--gc', col);
    const r = card.getBoundingClientRect();
    const dx = from.x - (r.left + r.width / 2), dy = from.y - (r.top + r.height / 2);
    card.animate([
      { transform: `translate(calc(-50% + ${dx}px), ${dy}px) scale(0.04)`, opacity: 0.2, borderRadius: '50%' },
      { transform: `translate(calc(-50% + ${dx * 0.7}px), ${dy * 0.7}px) scale(0.5)`, opacity: 1, borderRadius: '40px', offset: 0.3 },
      { transform: 'translate(-50%, 0) scale(1.03)', offset: 0.8 },
      { transform: 'translate(-50%, 0) scale(1)', opacity: 1, borderRadius: '18px' },
    ], { duration: 700, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    card.classList.add('glow');
    this.card = card;
  }

  showPost(post, people, from, col) {
    this.closeCard(true);
    const [handle, name, avatar] = people[post.did] || [post.did, '', ''];
    const card = el('div', 'card'), head = el('div', 'head'), av = el('img', 'av');
    av.alt = '';
    if (avatar) av.src = avatar; else av.style.display = 'none';
    const who = el('div', 'who'), nameEl = el('b', '', name || handle);
    if (post.demo) nameEl.append(el('span', 'demo', 'demo'));
    who.append(nameEl, el('span', '', `@${handle} · ${ago(post.at)}`));
    const x = el('button', 'x', '×'); x.title = 'Close (C)';
    x.addEventListener('click', e => { e.stopPropagation(); this.closeCard(); });
    head.append(av, who, x);
    card.append(head);
    if (post.text) card.append(el('p', '', post.text));
    const m = post.media;
    if (m?.images?.length) {
      const box = el('div', `media n${m.images.length}`);
      for (const im of m.images) { const i = el('img'); i.src = im.src; i.alt = im.alt; box.append(i); }
      card.append(box);
      if (m.video) card.append(el('div', 'note', 'video'));
    }
    if (m?.link) {
      const l = el('div', 'link');
      if (m.link.thumb) { const i = el('img'); i.src = m.link.thumb; i.alt = ''; l.append(i); }
      l.append(el('div', '', m.link.title));
      card.append(l);
    }
    if (m?.quote) card.append(el('div', 'note', 'quotes another post'));
    const hint = el('div', 'hint');
    hint.innerHTML = '<kbd>Enter</kbd> open the thread · <kbd>C</kbd> close · <kbd>Esc</kbd> back to the feed';
    if (post.demo) hint.textContent = 'A demo post: no thread to open. C to close.';
    card.append(hint);
    this.bloom(card, from, col);
    this.cardPost = post;
  }

  showSpecimen(spec, entry, from, depth) {
    this.closeCard(true);
    const r = RARITY[spec.rarity];
    const card = el('div', 'card'), head = el('div', 'head'), who = el('div', 'who');
    const nm = el('b', '', spec.name);
    const chip = el('span', 'chip', r.label); chip.style.background = `${r.col}33`; chip.style.color = r.col;
    nm.append(chip);
    who.append(nm, el('span', 'sci', spec.sci));
    const x = el('button', 'x', '×'); x.title = 'Close (C)';
    x.addEventListener('click', e => { e.stopPropagation(); this.closeCard(); });
    head.append(who, x);
    card.append(head, el('p', '', spec.note));
    const facts = el('dl', 'facts');
    const add = (k, v) => facts.append(el('dt', '', k), el('dd', '', v));
    add('Lives', spec.floor ? `on the bottom, ${num(spec.d[0])}–${num(spec.d[1])} m` : `${num(spec.d[0])}–${num(spec.d[1])} m`);
    add('Best seen with', NEEDS[spec.needs]);
    if (entry) add('Logged', `first at ${num(entry.depth)} m, seen ${entry.n}×`);
    else add('Here', `${num(depth)} m`);
    card.append(facts);
    const hint = el('div', 'hint'); hint.innerHTML = '<kbd>C</kbd> close · <kbd>J</kbd> the log · <kbd>Q</kbd> the viewer';
    card.append(hint);
    this.bloom(card, from, r.col);
    this.cardSpec = spec;
  }

  toggleLog(log) {
    if (this.logEl) { this.logEl.remove(); this.logEl = null; return false; }
    this.closeCard(true);
    const box = el('div', 'log'), top = el('div', 'top');
    const n = SPECIES.filter(s => log[s.id]).length;
    top.append(el('h2', '', `Specimen log · ${n} of ${SPECIES.length}`));
    const x = el('button', 'x', '×'); x.addEventListener('click', () => this.toggleLog(log));
    top.append(x);
    box.append(top);
    for (const z of ZONES) {
      const list = SPECIES.filter(s => !s.floor && s.d[0] >= z.from && s.d[0] < z.to);
      if (!list.length) continue;
      box.append(el('h3', '', `${z.name} · ${z.sci}`));
      box.append(this.logList(list, log));
    }
    box.append(el('h3', '', 'On the bottom'));
    box.append(this.logList(SPECIES.filter(s => s.floor), log));
    const hint = el('div', 'hint');
    hint.innerHTML = 'Rarer animals turn up less often, and each has a light it shows best in. Click one you’ve found to see it in the viewer (<kbd>Q</kbd>). <kbd>J</kbd> or <kbd>Esc</kbd> close.';
    box.append(hint);
    // Starting over: each button asks once more before it acts.
    const resets = el('div', 'resets');
    const reset = (label, sure, kind) => {
      const b = el('button', '', label);
      let armed = 0;
      b.addEventListener('click', () => {
        if (!armed) { armed = setTimeout(() => { armed = 0; b.textContent = label; b.classList.remove('sure'); }, 3000); b.textContent = sure; b.classList.add('sure'); return; }
        clearTimeout(armed);
        this.onReset?.(kind);
        this.toggleLog(log); this.toggleLog(log);
      });
      resets.append(b);
    };
    reset('Reset stats', 'Sure? Clears counts and dive records', 'stats');
    reset('Reset creatures', 'Sure? Forgets everything you’ve found', 'creatures');
    box.append(resets);
    document.body.append(box);
    this.logEl = box;
    return true;
  }

  logList(list, log) {
    const ul = el('ul');
    for (const s of list) {
      const e = log[s.id], r = RARITY[s.rarity];
      const li = el('li', e ? '' : 'unknown');
      const chip = el('span', 'chip', r.label); chip.style.background = `${r.col}26`; chip.style.color = r.col;
      li.append(document.createTextNode(e ? s.name : '???'), chip);
      li.append(el('small', '', e ? `${s.sci} · seen ${e.n}×` : `${num(s.d[0])}–${num(s.d[1])} m · try ${NEEDS[s.needs].split(':')[0]}`));
      if (e) { li.style.cursor = 'pointer'; li.title = 'Look at it in the viewer (Q)'; li.addEventListener('click', () => this.onPick?.(s.id)); }
      ul.append(li);
    }
    return ul;
  }
}

// The specimen viewer (Q): everything you've found, one at a time, turning
// slowly in a tank of its own water. The tank is lit by the sphere's lamps
// (pick any; the one it shows best in is starred and comes first), and its
// water is the colour of the depth it lives at, with that depth's daylight.
// Drag to turn it. Beside it: its card and your log of it, and the sites
// you've dived.
//
// It draws with its own small renderer, borrowing the shared lighting
// uniforms (G) for its frame and putting them back afterwards.

import * as THREE from './vendor/three.module.js';
import { G } from './shaders.js';
import { waterColour, ZONES, SITES } from './optics.js';
import { LIGHTS } from './sub.js';
import { SPECIES, RARITY, NEEDS, specimen } from './creatures.js';

const css = `
  .viewer { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(920px, calc(100vw - 24px));
    height: min(600px, calc(100vh - 24px)); display: grid; grid-template-columns: 230px minmax(0, 1fr); border-radius: 18px; overflow: hidden;
    background: rgba(5, 11, 20, .93); backdrop-filter: blur(10px); color: #e6eef8; pointer-events: auto;
    font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; box-shadow: 0 0 0 1px rgba(140, 200, 255, .14), 0 12px 50px rgba(0, 0, 0, .6); }
  .viewer .list { overflow: auto; padding: 12px 8px 12px 12px; border-right: 1px solid rgba(140, 200, 255, .1); }
  .viewer h3 { margin: 12px 4px 4px; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; opacity: .55; font-weight: 600; }
  .viewer h3:first-child { margin-top: 2px; }
  .viewer .item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 5px 8px; border: 0; border-radius: 8px; background: none;
    color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
  .viewer .item:hover { background: rgba(255, 255, 255, .06); }
  .viewer .item.on { background: rgba(120, 190, 255, .16); }
  .viewer .item i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .viewer .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .viewer .more, .viewer .site { font-size: 12px; opacity: .55; padding: 4px 8px; }
  .viewer .site b { font-weight: 600; opacity: 1; color: #cfe9ff; }
  .viewer .main { display: grid; grid-template-rows: minmax(0, 1fr) auto; min-height: 0; }
  .viewer .tank { position: relative; min-height: 0; background: #020810; cursor: grab; }
  .viewer .tank:active { cursor: grabbing; }
  .viewer canvas { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; display: block; }
  .viewer .lamps { position: absolute; left: 10px; bottom: 10px; display: flex; gap: 4px; flex-wrap: wrap; }
  .viewer .lamps button { min-width: 44px; height: 30px; border-radius: 7px; border: 1px solid rgba(160, 200, 240, .3); background: rgba(5, 12, 20, .75);
    color: #b9cbe0; font: 600 11px ui-monospace, Consolas, monospace; cursor: pointer; }
  .viewer .lamps button.on { border-color: var(--c); color: var(--c); border-width: 2px; }
  .viewer .x { position: absolute; right: 10px; top: 10px; border: 0; background: rgba(255, 255, 255, .1); color: inherit; width: 30px; height: 30px;
    border-radius: 50%; cursor: pointer; font: 17px/1 system-ui; }
  .viewer .x:hover { background: rgba(255, 255, 255, .2); }
  .viewer .info { padding: 12px 16px 14px; border-top: 1px solid rgba(140, 200, 255, .1); }
  .viewer .info b { font-size: 16px; font-weight: 650; }
  .viewer .info .sci { font-style: italic; opacity: .7; margin-left: 8px; font-size: 13px; }
  .viewer .info p { margin: 6px 0; }
  .viewer .info dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 12px; margin: 6px 0 0; font-size: 12.5px; }
  .viewer .info dt { opacity: .55; }
  .viewer .info dd { margin: 0; }
  .viewer .hint { font-size: 11.5px; opacity: .5; margin-top: 6px; }
  .viewer kbd { font: inherit; padding: 0 4px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 4px; }
  .viewer .empty { display: grid; place-items: center; height: 100%; padding: 20px; text-align: center; opacity: .7; }
  @media (max-width: 640px) { .viewer { grid-template-columns: 1fr; grid-template-rows: 150px minmax(0, 1fr); } .viewer .list { border-right: 0; border-bottom: 1px solid rgba(140, 200, 255, .1); } }
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = n => Math.round(n).toLocaleString('en-GB');
// The light each species shows best in, for the tank.
const BEST = { any: 'halogen', white: 'led', dark: 'off', red: 'red', uv: 'uv', ir: 'ir' };
const SAVE = ['uCamPos', 'uFogCol', 'uFogK', 'uLampDir', 'uLampCol', 'uLampPow', 'uLampCos', 'uLampUV', 'uLampIR', 'uIR', 'uRes', 'uAmbFloor'];

export class Viewer {
  constructor() {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    this.open = false;
    this.el = null;
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 4 / 3, 0.05, 400);
    this.spec = null; this.model = null;
    this.light = LIGHTS[1];
    this.turn = 0; this.tilt = 0.25; this.drag = null; this.spin = true;
    this.saved = {};
    this.list = [];
  }

  toggle(log, sites) { if (this.open) this.close(); else this.show(log, sites); return this.open; }

  show(log, sites, id) {
    this.close();
    this.open = true;
    this.log = log;
    const box = this.el = el('div', 'viewer');
    const list = el('div', 'list'), main = el('div', 'main');
    // The found animals, by zone, then the floor, then the sites.
    this.list = SPECIES.filter(s => log[s.id]);
    const groups = [...ZONES.map(z => [z.name, s => !s.floor && s.d[0] >= z.from && s.d[0] < z.to]), ['On the bottom', s => s.floor]];
    this.buttons = new Map();
    for (const [name, test] of groups) {
      const found = this.list.filter(test), all = SPECIES.filter(test);
      if (!all.length) continue;
      list.append(el('h3', '', `${name} · ${found.length}/${all.length}`));
      for (const s of found) {
        const b = el('button', 'item');
        const dot = el('i'); dot.style.background = RARITY[s.rarity].col;
        b.append(dot, el('span', '', s.name));
        b.title = `${s.name} · ${RARITY[s.rarity].label}`;
        b.addEventListener('click', () => this.select(s));
        list.append(b);
        this.buttons.set(s, b);
      }
      if (found.length < all.length) list.append(el('div', 'more', `${all.length - found.length} still to find`));
    }
    list.append(el('h3', '', 'Sites dived'));
    const visited = SITES.filter(s => sites[s.id]);
    if (!visited.length) list.append(el('div', 'more', 'none yet'));
    for (const s of visited) {
      const d = el('div', 'site');
      d.append(el('b', '', s.name), document.createTextNode(` · deepest ${num(sites[s.id].deepest)} of ${num(s.depth)} m`));
      list.append(d);
    }
    // The tank.
    const tank = el('div', 'tank');
    this.canvas = el('canvas');
    tank.append(this.canvas);
    const x = el('button', 'x', '×'); x.title = 'Close (Q)';
    x.addEventListener('click', () => this.close());
    this.lampBox = el('div', 'lamps');
    for (const L of LIGHTS) {
      const b = el('button', '', L.short);
      b.style.setProperty('--c', L.ui);
      b.title = `${L.name} (${L.key})`;
      b.addEventListener('click', () => this.setLight(L));
      this.lampBox.append(b);
    }
    tank.append(this.lampBox, x);
    tank.addEventListener('pointerdown', e => { if (e.target === this.canvas) { this.drag = { x: e.clientX, y: e.clientY, turn: this.turn, tilt: this.tilt }; this.spin = false; tank.setPointerCapture(e.pointerId); } });
    tank.addEventListener('pointermove', e => {
      if (!this.drag) return;
      this.turn = this.drag.turn + (e.clientX - this.drag.x) * 0.01;
      this.tilt = THREE.MathUtils.clamp(this.drag.tilt + (e.clientY - this.drag.y) * 0.006, -1.2, 1.2);
    });
    tank.addEventListener('pointerup', () => { this.drag = null; });
    tank.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); this.zoom = THREE.MathUtils.clamp((this.zoom || 1) * (e.deltaY > 0 ? 1.1 : 0.9), 0.5, 2.5); }, { passive: false });
    this.info = el('div', 'info');
    main.append(tank, this.info);
    box.append(list, main);
    document.body.append(box);
    if (!this.list.length) {
      tank.replaceChildren(el('div', 'empty', 'Nothing logged yet. Keep an animal in view, lit the way it likes, or click it, and it goes in the log and in here.'), x);
      this.info.innerHTML = '<div class="hint"><kbd>Q</kbd> or <kbd>Esc</kbd> close</div>';
      return;
    }
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false });
      this.renderer.setPixelRatio(1);
    } else {
      // The canvas is new each time: a fresh renderer on it.
      this.renderer.dispose();
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false });
      this.renderer.setPixelRatio(1);
    }
    this.select(this.list.find(s => s.id === id) || this.list[0]);
  }

  close() {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    this.open = false;
    this.renderer?.dispose();
    this.renderer = null;
  }

  select(s) {
    this.spec = s;
    for (const [sp, b] of this.buttons) b.classList.toggle('on', sp === s);
    this.buttons.get(s)?.scrollIntoView({ block: 'nearest' });
    if (this.model) { this.scene.remove(this.model.group); this.model.mat.dispose(); }
    this.model = specimen(s);
    // It lives in the middle of its range: the tank sits at that depth, so
    // the daylight on it and the water round it are that depth's.
    this.depth = Math.min(s.d[1], Math.max(s.d[0], Math.sqrt(Math.max(1, s.d[0]) * s.d[1])));
    this.model.group.position.set(0, -this.depth, 0);
    this.scene.add(this.model.group);
    this.zoom = 1;
    this.turn = 0.6; this.spin = true;
    this.setLight(LIGHTS.find(L => L.id === BEST[s.needs]) || LIGHTS[1]);
    // Its card.
    const e = this.log[s.id], r = RARITY[s.rarity];
    this.info.innerHTML = '';
    const head = el('div');
    const nm = el('b', '', s.name);
    const chip = el('span', 'chip', r.label); chip.style.background = `${r.col}33`; chip.style.color = r.col;
    head.append(nm, chip, el('span', 'sci', s.sci));
    const dl = el('dl');
    const add = (k, v) => dl.append(el('dt', '', k), el('dd', '', v));
    add('Lives', s.floor ? `on the bottom, ${num(s.d[0])}–${num(s.d[1])} m` : `${num(s.d[0])}–${num(s.d[1])} m`);
    add('Best seen with', `${NEEDS[s.needs]} ★`);
    if (e) add('Your log', `first at ${num(e.depth)} m, ${new Date(e.at).toLocaleDateString()} · seen ${e.n}×`);
    const hint = el('div', 'hint');
    hint.innerHTML = 'Drag to turn · wheel to zoom · <kbd>↑</kbd><kbd>↓</kbd> next · <kbd>0</kbd>–<kbd>5</kbd> lamps · <kbd>Q</kbd> close';
    this.info.append(head, el('p', '', s.note), dl, hint);
  }

  setLight(L) {
    this.light = L;
    // IR in the tank: the same green night vision as through the dome.
    this.canvas.style.filter = L.id === 'ir' ? 'sepia(1) hue-rotate(70deg) saturate(2.6) brightness(1.15)' : '';
    for (const [i, b] of [...this.lampBox.children].entries()) {
      b.classList.toggle('on', LIGHTS[i] === L);
      b.textContent = LIGHTS[i].short + (this.spec && LIGHTS[i].id === BEST[this.spec.needs] ? '★' : '');
    }
  }

  // Keys while open. Returns true if it used the key.
  key(e) {
    const c = e.code;
    if (c === 'Escape' || c === 'KeyQ') { this.close(); return true; }
    if (!this.list.length) return true;
    const i = this.list.indexOf(this.spec);
    if (c === 'ArrowDown' || c === 'KeyS' || c === 'ArrowRight') { this.select(this.list[(i + 1) % this.list.length]); return true; }
    if (c === 'ArrowUp' || c === 'KeyW' || c === 'ArrowLeft') { this.select(this.list[(i - 1 + this.list.length) % this.list.length]); return true; }
    const dg = /^(Digit|Numpad)([0-5])$/.exec(c);
    if (dg) { this.setLight(LIGHTS[+dg[2]]); return true; }
    return true;
  }

  // Draw the tank (after the main view, so G can be put back).
  render(dt) {
    if (!this.open || !this.renderer || !this.model) return;
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    if (!cw || !ch) return;
    const H = 260, W = Math.round(H * cw / ch);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.renderer.setSize(W, H, false); this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); }
    if (this.spin) this.turn += dt * 0.35;
    const s = this.spec, L = this.light, m = this.model;
    const dist = m.radius / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.35 * this.zoom + 0.3;
    const centre = m.group.position;
    this.camera.position.set(centre.x + Math.sin(this.turn) * Math.cos(this.tilt) * dist, centre.y + Math.sin(this.tilt) * dist, centre.z + Math.cos(this.turn) * Math.cos(this.tilt) * dist);
    this.camera.lookAt(centre);
    // The animal's own behaviour in this light.
    const u = m.mat.uniforms, dark = L.id === 'off' || L.id === 'red' || L.id === 'ir';
    if (s.needs === 'dark') u.uGlow.value = (s.mat?.glow ?? 1) * (dark ? 1 : 0.12);
    if (s.needs === 'uv') u.uAlpha.value = Math.min(1, (s.mat?.alpha ?? 1) + (L.id === 'uv' ? 0.8 : 0));
    // Borrow the shared lighting for this frame.
    for (const k of SAVE) this.saved[k] = G[k].value.clone ? G[k].value.clone() : G[k].value;
    const lp = G.uLampPos.value.map(v => v.clone());
    G.uCamPos.value.copy(this.camera.position);
    const water = waterColour(this.depth).multiplyScalar(L.id === 'ir' ? 0 : 1);
    G.uFogCol.value.copy(water);
    G.uFogK.value.set(0.02, 0.015, 0.012);
    G.uAmbFloor.value.setRGB(0.02, 0.025, 0.035);
    const dir = new THREE.Vector3().subVectors(centre, this.camera.position).normalize();
    const side = new THREE.Vector3().crossVectors(dir, THREE.Object3D.DEFAULT_UP).normalize().multiplyScalar(dist * 0.25);
    G.uLampPos.value[0].copy(this.camera.position).add(side);
    G.uLampPos.value[1].copy(this.camera.position).sub(side);
    G.uLampDir.value.copy(dir);
    G.uLampCol.value.set(L.col);
    G.uLampPow.value = L.pow;
    G.uLampCos.value.set(0.9, 0.6);
    G.uLampUV.value = L.uv;
    G.uLampIR.value = L.ir;
    G.uIR.value = L.id === 'ir' ? 1 : 0;
    G.uRes.value.set(this.canvas.width, this.canvas.height);
    this.renderer.setClearColor(water);
    this.renderer.render(this.scene, this.camera);
    for (const k of SAVE) { if (G[k].value.copy) G[k].value.copy(this.saved[k]); else G[k].value = this.saved[k]; }
    G.uLampPos.value.forEach((v, i) => v.copy(lp[i]));
  }
}

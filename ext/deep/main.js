// deepskyone: the sea page. Behind bsky.app it's a quiet dive on its own (a
// ship, the sphere going over the stern on its cable, down through the
// colours of the water into the dark, lamps on, animals); in dive mode it
// takes the mouse and keyboard and the sound comes on.
//
// Query options (set by the content script, or by hand for testing):
//   saver                  run as the background (no input until 'deepsky:dive')
//   px=240 fps=30          render height and frame cap (diving runs uncapped)
//   posts=1 me=<did|handle> posts from the people `me` follows become animals
//   demo=1                 made-up demo posts instead (and separate storage)
//   parent=<origin>        the Bluesky page, for open/leave messages
//   dive=1                 start straight in dive mode (testing)
//   site=<id> sky=<id>     pick the dive site and time of day
//   depth=<m> light=<id>   start already down there, with a lamp on (testing)
//   find=<species id>      that animal turns up next (testing)
//   standalone             not inside the extension's iframe (the example page)

import * as THREE from './vendor/three.module.js';
import { G, makeLineMat } from './shaders.js';
import { Pipeline } from './post.js';
import { waterColour, daylight, band, zoneAt, ZONES, SITES, SKIES } from './optics.js';
import { Surface } from './surface.js';
import { Seabed } from './seabed.js';
import { Snow, Puffs } from './particles.js';
import { Sub, LIGHTS, lightById } from './sub.js';
import { Fauna, RARITY, speciesById } from './creatures.js';
import { Hud } from './hud.js';
import { Viewer } from './viewer.js';
import { Audio } from './audio.js';
import { loadFollows, listen, demoFeed, avatarColour } from './feed.js';

// A host page can set its own defaults (the standalone example does).
const q = new URLSearchParams(location.search.length > 1 ? location.search : (window.DEEPSKY_QUERY || ''));
const PX = +q.get('px') || 240;
const FPS = +q.get('fps') || 30;
const DEMO = q.get('demo') === '1';
const ME = (q.get('me') || '').trim();
const POSTS = DEMO || (q.get('posts') === '1' && !!ME);
const PARENT = q.get('parent') || 'https://bsky.app';
const EMBEDDED = window.parent !== window && !q.has('standalone');
const PREFIX = DEMO ? 'deepsky:demo:' : 'deepsky:';
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
let diving = false;   // dive mode: you have the controls

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
const post = new Pipeline(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 6000);

const surface = new Surface(scene);
const ship = surface.ship;
const seabed = new Seabed(scene);
const snow = new Snow(scene);
const bubbles = new Puffs(scene, 300, { lit: 0, scale: 30 });
const spray = new Puffs(scene, 300, { lit: 0, scale: 50 });
const smoke = new Puffs(scene, 400, { lit: 1, scale: 120 });
const sub = new Sub(scene);
const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
const cable = new THREE.Line(cableGeo, makeLineMat('#2a2e33'));
cable.frustumCulled = false;
scene.add(cable);

// The log: what you've found, kept in this browser.
let log = {};
try { log = JSON.parse(localStorage.getItem(`${PREFIX}log`)) || {}; } catch { /* none yet */ }
let logTimer = 0;
const saveLog = () => { clearTimeout(logTimer); logTimer = setTimeout(() => { try { localStorage.setItem(`${PREFIX}log`, JSON.stringify(log)); } catch { /* full */ } }, 500); };
let marks = {};
try { marks = JSON.parse(localStorage.getItem(`${PREFIX}marks`)) || {}; } catch { /* none */ }
const saveMarks = () => {
  const keys = Object.keys(marks);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete marks[k];
  try { localStorage.setItem(`${PREFIX}marks`, JSON.stringify(marks)); } catch { /* full */ }
};

// The sites you've dived, and the deepest you got at each.
let sites = {};
try { sites = JSON.parse(localStorage.getItem(`${PREFIX}sites`)) || {}; } catch { /* none yet */ }
let sitesT = 0;
function noteSite(dt) {
  if ((sitesT -= dt) > 0) return;
  sitesT = 2;
  const e = sites[site.id] || (sites[site.id] = { at: Date.now(), deepest: 0 });
  if (depthNow > e.deepest + 1) {
    e.deepest = Math.round(depthNow);
    try { localStorage.setItem(`${PREFIX}sites`, JSON.stringify(sites)); } catch { /* full */ }
  }
}
const viewer = new Viewer();

const audio = new Audio();
audio.set({ on: q.get('sound') !== '0', vol: (+(q.get('vol') ?? 60)) / 100, music: (+(q.get('music') ?? 55)) / 100 });
const hud = new Hud({});
// Soft resets from the log: 'stats' clears the seen counts (to 1) and the
// dive records; 'creatures' forgets every animal found.
hud.onReset = kind => {
  if (kind === 'stats') {
    for (const e of Object.values(log)) e.n = 1;
    for (const k of Object.keys(sites)) delete sites[k];
    try { localStorage.setItem(`${PREFIX}sites`, JSON.stringify(sites)); } catch { /* full */ }
  } else {
    for (const k of Object.keys(log)) delete log[k];
    for (const c of fauna.list) c.logged = false;
    fauna.spotting = null;
  }
  try { localStorage.setItem(`${PREFIX}log`, JSON.stringify(log)); } catch { /* full */ }
  hud.toast(kind === 'stats' ? 'STATS RESET' : 'LOG CLEARED', kind === 'stats' ? 'counts and dive records start again' : 'everything is new to find again', '#ffc8bc');
};
hud.onPick = id => { if (hud.logEl) hud.toggleLog(log); viewer.show(log, sites, id); };
const fauna = new Fauna(scene, {
  log, saveLog,
  onDiscover: (s, first) => {
    const r = RARITY[s.rarity];
    if (first) {
      hud.toast(`NEW · ${r.label.toUpperCase()}`, `${s.name} · ${s.sci}`, r.col);
      audio.music?.stinger(r.rank);
    } else if (r.rank >= 2) {
      hud.toast(`${r.label} · seen again`, `${s.name} (${log[s.id].n}×)`, r.col);
      audio.music?.stinger(Math.max(0, r.rank - 2));
    }
  },
});
fauna.seabed = seabed;
// Spotted: the card blooms out of it.
fauna.onSpotted = c => {
  const at = hud.project(c.group.position, camera) || { x: innerWidth / 2, y: innerHeight / 2 };
  audio.shutter();
  hud.showSpecimen(c.spec, log[c.spec.id], at, depthNow);
};
fauna.onLost = () => hud.toast('LOST IT', 'it slipped out of view', '#9fb8c8');
fauna.marks = marks;
if (q.get('find')) fauna.forced = q.get('find');

// ---------------------------------------------------------------- feed
let people = {};
const colours = {};
fauna.colours = colours;
let status = DEMO ? 'demo posts' : POSTS ? 'finding who you follow…' : 'sign in to bsky.app for posts';
function arrive(p) {
  const av = people[p.did]?.[2];
  if (av && !colours[p.did]) avatarColour(av).then(rgb => { colours[p.did] = rgb; }).catch(() => {});
  fauna.arrive(p);
}
if (DEMO) {
  const d = demoFeed(arrive);
  people = d.people;
  Object.assign(colours, d.colours);
  d.start();
} else if (POSTS) {
  loadFollows(ME, PREFIX)
    .then(c => {
      people = c.people;
      const dids = Object.keys(c.people);
      if (!dids.length) { status = 'you don’t follow anyone yet'; return; }
      listen(dids, arrive, s => { status = s; });
    })
    .catch(err => { status = `couldn’t load who you follow (${err.message})`; });
}

// ---------------------------------------------------------------- the dive
// phase: deck → swing (A-frame out) → lower (to the water and in) → dive
// → (surfacing) → deck again with a new site.
let site = SITES.find(s => s.id === q.get('site')) || SITES[Math.floor(Math.random() * SITES.length)];
let sky = SKIES.find(s => s.id === q.get('sky')) || SKIES[Math.floor(Math.random() * SKIES.length)];
let phase = 'deck', phaseT = 0;
let cableLen = 2.2;          // from the sheave to the sphere's top
let winch = 0, winchLevel = 0, brake = 0, tipY = 10;
const LEVELS = [-40, -12, -3, 0, 2, 6, 15, 40, 110];   // m/s, index 3 = stop
let lastZone = -1, lightsPrompted = false, viewDome = false, manualView = false;
let fade = 1, fadeDir = -1, fadeThen = null;
let wobble = 0, lastCamY = 10, seed = 1 + Math.floor(Math.random() * 1000);
let deckOrbit = Math.random() * 6.28;
const subPos = new THREE.Vector3(), swingVel = new THREE.Vector2(), swingOff = new THREE.Vector2();
const driftV = new THREE.Vector3();
let ledgeIdx = -1;      // the last canyon ledge announced

function newDive(keepSite = false) {
  if (!keepSite) {
    const others = SITES.filter(s => s !== site);
    site = others[Math.floor(Math.random() * others.length)];
    sky = SKIES[Math.floor(Math.random() * SKIES.length)];
  }
  seed++;
  surface.setSky(sky);
  // Where the sheave will be with the A-frame out: the canyon lines up
  // under it.
  const out0 = ship.out;
  ship.out = 1; ship.update(0, 0);
  const tipOut = ship.tip.clone();
  ship.out = out0; ship.update(0, 0);
  seabed.build(site, seed, tipOut);
  ledgeIdx = -1;
  fauna.site = site;
  fauna.clear();
  phase = 'deck'; phaseT = 0;
  cableLen = 2.2; winch = 0; winchLevel = 3;
  ship.swing = 0; ship.out = 0;
  sub.setLight(LIGHTS[0]);
  sub.yaw = Math.PI; sub.look.set(0, 0);
  lightsPrompted = false; lastZone = -1;
  if (!manualView) viewDome = false;
}
newDive(true);

// Start already down there (testing).
if (q.get('depth')) {
  ship.swing = ship.out = 1;
  ship.update(0, 0);
  cableLen = Math.min(+q.get('depth'), site.depth - 8) + ship.tip.y + 1.4;
  phase = 'dive'; winchLevel = 3;
  subPos.set(ship.tip.x, -Math.min(+q.get('depth'), site.depth - 8), ship.tip.z);
  sub.group.position.copy(subPos);
}
if (q.get('light')) sub.setLight(lightById(q.get('light')));

function launch() {
  if (phase !== 'deck') return;
  phase = 'swing'; phaseT = 0;
  ship.swing = 1;
  audio.latch();
}

// ---------------------------------------------------------------- size
let W = 0, H = 0;
function resize() {
  H = PX;
  W = Math.max(1, Math.round(PX * innerWidth / Math.max(1, innerHeight)));
  renderer.setSize(W, H, false);
  post.setSize(W, H);
  G.uRes.value.set(W, H);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  hud.resize();
}
addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- input
const keys = new Set();
const mouse = { x: innerWidth / 2, y: innerHeight / 2, in: false };
let hover = null, idle = 0;

function setDive(on) {
  if (on === diving) return;
  diving = on;
  keys.clear();
  document.body.classList.toggle('dive', on);
  if (on) {
    window.focus();
    if (phase !== 'deck') hud.showBanner(site.name.toUpperCase(), `${sky.name} · ${site.depth.toLocaleString('en-GB')} m to the bottom`);
  } else {
    hud.closeCard(true);
    if (hud.logEl) hud.toggleLog(log);
    viewer.close();
  }
  audio.setActive(on);
}
function leave() {
  setDive(false);
  if (EMBEDDED) parent.postMessage({ type: 'deepsky:leave' }, PARENT);
}
function openCard() {
  const p = hud.cardPost;
  if (!p || p.demo) return;
  const handle = people[p.did]?.[0] || '';
  setDive(false);
  if (EMBEDDED) parent.postMessage({ type: 'deepsky:open', did: p.did, rkey: p.rkey, handle }, PARENT);
  else open(`https://bsky.app/profile/${p.did}/post/${p.rkey}`, '_blank', 'noopener');
}
function setLight(L) {
  if (L === sub.light) return;
  sub.setLight(L);
  audio.clunk();
  hud.toast(L.name.toUpperCase(), {
    off: 'only the animals’ own light', halogen: 'warm and wide', led: 'bright and far; shy animals flee it',
    red: 'most deep-sea eyes can’t see red', uv: 'fluorescent animals glow back', ir: 'night vision: nothing down here sees it',
  }[L.id], L.ui);
}

addEventListener('message', e => {
  if (e.source !== parent || e.source === window) return;
  if (e.data === 'deepsky:dive') setDive(true);
  else if (e.data === 'deepsky:calm') setDive(false);
  else if (e.data?.type === 'deepsky:sound') audio.set({ on: !!e.data.on, vol: e.data.vol / 100, music: e.data.music / 100 });
});

addEventListener('keydown', e => {
  if (!diving || e.target.closest?.('input, textarea')) return;
  audio.start();
  idle = 0;
  const c = e.code;
  if (viewer.open) { e.preventDefault(); viewer.key(e); return; }
  if (c === 'KeyQ') { e.preventDefault(); hud.closeCard(true); if (hud.logEl) hud.toggleLog(log); viewer.show(log, sites); return; }
  if (c === 'Escape') { e.preventDefault(); if (hud.logEl) hud.toggleLog(log); else if (hud.card) hud.closeCard(); else leave(); return; }
  if (c === 'Enter') { e.preventDefault(); openCard(); return; }
  if (c === 'KeyC') { hud.closeCard(); return; }
  if (c === 'KeyJ' || c === 'Tab') { e.preventDefault(); hud.toggleLog(log); return; }
  if (c === 'Space') { e.preventDefault(); if (phase === 'deck') launch(); else strongPing(); return; }
  if (c === 'KeyV') { viewDome = !viewDome; manualView = true; return; }
  if (c === 'KeyN') { fadeTo(() => newDive()); return; }
  if (c === 'KeyE' || c === 'KeyX') {
    // Winch stop: the brake bites hard, so even at full speed it holds in a second or two.
    if (phase === 'dive' && (winchLevel !== 3 || Math.abs(winch) > 0.1)) {
      winchLevel = 3; brake = 1;
      audio.latch();
      hud.toast('WINCH STOP', `holding at ${Math.round(depthNow).toLocaleString('en-GB')} m`, '#ffcf73');
    }
    return;
  }
  if (c === 'KeyL') { setLight(sub.light.id === 'off' ? (sub.prevLight && sub.prevLight.id !== 'off' ? sub.prevLight : LIGHTS[1]) : LIGHTS[0]); return; }
  if (c === 'KeyF') {
    const i = LIGHTS.indexOf(sub.light), n = LIGHTS.length;
    setLight(LIGHTS[(i + (e.shiftKey ? n - 1 : 1)) % n]);
    return;
  }
  const dg = /^(Digit|Numpad)([0-5])$/.exec(c);
  // A lamp's key again turns it off.
  if (dg) { const L = LIGHTS[+dg[2]]; setLight(L === sub.light && L.id !== 'off' ? LIGHTS[0] : L); return; }
  if (c === 'KeyW' || c === 'ArrowUp' || c === 'KeyS' || c === 'ArrowDown') {
    e.preventDefault();
    if (phase === 'deck' && (c === 'KeyS' || c === 'ArrowDown')) { launch(); return; }
    const up = c === 'KeyW' || c === 'ArrowUp';   // W hauls in (up), S pays out (down)
    winchLevel = e.shiftKey ? (up ? 0 : LEVELS.length - 1) : clamp(winchLevel + (up ? -1 : 1), 0, LEVELS.length - 1);
    return;
  }
  keys.add(c);
}, true);
addEventListener('keyup', e => keys.delete(e.code), true);
addEventListener('blur', () => keys.clear());
addEventListener('wheel', e => {
  if (!diving || hud.logEl || viewer.open || e.target.closest?.('.card')) return;
  winchLevel = clamp(winchLevel + (e.deltaY > 0 ? 1 : -1), 0, LEVELS.length - 1);
}, { passive: true });

addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; idle = 0; });
document.addEventListener('pointerleave', () => { mouse.in = false; });
addEventListener('pointerdown', e => {
  if (!diving) return;
  audio.start();
  if (e.button !== 0 || viewer.open || e.target.closest?.('.card, .log, .viewer')) return;
  if (phase === 'deck') { launch(); return; }
  if (hover) inspect(hover);
});

function inspect(c) {
  const at = hud.project(c.group.position, camera) || { x: innerWidth / 2, y: innerHeight / 2 };
  audio.shutter();
  if (c.post) {
    hud.showPost(c.post, people, at, `#${c.mat.uniforms.uGlowCol.value.getHexString()}`);
    if (!c.post.demo) { marks[c.post.rkey] = 1; saveMarks(); }
    c.mat.uniforms.uGlow.value = c.baseGlow = 0.35;
    c.flash = 2;
  } else if (log[c.spec.id]) {
    // Known already: you know it when you see it.
    if (!c.logged && c.lit > 0.12) fauna.discover(c);
    hud.showSpecimen(c.spec, log[c.spec.id], at, depthNow);
  } else if (c.lit < 0.12) {
    hud.toast('TOO DARK TO MAKE OUT', `try another lamp: ${['white', 'dark', 'red', 'uv', 'ir'].includes(c.spec.needs) ? NEEDS_HINT[c.spec.needs] : 'any will do, closer'}`, '#9fb8c8');
  } else {
    // Something new: spotting it takes keeping it in view a moment.
    fauna.spot(c);
  }
}
const NEEDS_HINT = { white: 'white light (1 or 2)', dark: 'lamps off, or red', red: 'red (3) or IR (5)', uv: 'UV (4)', ir: 'IR (5)' };

// Sonar. Space sends a strong ping (then it recharges); the music's soft
// once-a-bar pings show on the screen too, when they sound.
const PING_MAX = 4;
let pingCD = 0, softT = 2;
function strongPing() {
  if (pingCD > 0 || phase === 'deck') return;
  pingCD = PING_MAX;
  hud.ping(true, seabed.ravine.sonarWalls(subPos, 60));
  if (audio.music?.playing) audio.music.pingNow();
}
function softPing(delay) {
  setTimeout(() => { if (phase === 'dive' && pingCD < PING_MAX - 1) hud.ping(false, seabed.ravine.sonarWalls(subPos, 60)); }, delay * 1000);
}

function fadeTo(then) { fadeDir = 1; fadeThen = then; }

// ---------------------------------------------------------------- autopilot
// Behind the feed (and when you leave the controls alone on deck) the dive
// runs itself: launch, sink at an easy pace, lamps on in the dark and
// changed now and then, a look round at the bottom, then a new dive.
const auto = { lightT: 30, lookT: 0, yawTarget: Math.PI, lookTarget: new THREE.Vector2(), bottomT: 0 };
function autopilot(dt) {
  if (phase === 'deck' && phaseT > (diving ? 1e9 : 10)) launch();
  if (phase !== 'dive') return;
  const alt = altitude();
  const want = alt < 30 ? 0 : clamp(3 + depthNow / 45, 3, 70) * smooth(alt, 30, 160);
  winch += (want - winch) * Math.min(1, dt * 0.4);
  if (depthNow > 180 && sub.light.id === 'off' && !auto.lit) { auto.lit = true; sub.setLight(LIGHTS[1]); auto.lightT = 40; }
  if (depthNow > 200 && (auto.lightT -= dt) < 0) {
    auto.lightT = 30 + Math.random() * 30;
    const pick = ['halogen', 'led', 'off', 'uv', 'red', 'halogen', 'ir', 'off'][Math.floor(Math.random() * 8)];
    sub.setLight(lightById(pick));
  }
  if ((auto.lookT -= dt) < 0) {
    auto.lookT = 6 + Math.random() * 8;
    auto.lookTarget.set((Math.random() - 0.5) * 1.2, alt < 40 ? -0.35 - Math.random() * 0.25 : (Math.random() - 0.6) * 0.5);
    if (Math.random() < 0.3) auto.yawTarget = sub.yaw + (Math.random() - 0.5) * 2;
  }
  sub.look.lerp(auto.lookTarget, Math.min(1, dt * 0.3));
  sub.yaw += (auto.yawTarget - sub.yaw) * Math.min(1, dt * 0.08);
  if (alt < 32) {
    auto.bottomT += dt;
    if (auto.bottomT > 100 && fadeDir === 0) { auto.bottomT = 0; auto.lit = false; fadeTo(() => newDive()); }
  }
}

// ---------------------------------------------------------------- per frame
let depthNow = 0;
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const frustum = new THREE.Frustum(), projView = new THREE.Matrix4();
function altitude() { return subPos.y - 1.4 - seabed.bottomAt(subPos.x, subPos.z); }

function updateDive(dt, t) {
  phaseT += dt;
  idle += dt;
  ship.update(dt, t);
  const tip = ship.tip;
  if (phase === 'swing' && phaseT > 4.5) { phase = 'lower'; phaseT = 0; }
  if (phase === 'lower') {
    winch = 1.6;
    if (subPos.y < -14) {
      phase = 'dive'; phaseT = 0; winchLevel = diving ? 5 : 3;
      if (diving) hud.showBanner(site.name.toUpperCase(), `${sky.name} · ${site.depth.toLocaleString('en-GB')} m to the bottom`);
    }
  } else if (phase === 'dive') {
    if (diving) {
      // The winch eases towards the chosen speed; it slows itself near the
      // bottom so the sphere stops a few metres off it.
      const target = LEVELS[winchLevel];
      if (winchLevel !== 3) brake = 0;
      const rate = brake ? 4 : Math.abs(target) > Math.abs(winch) ? 0.6 : 1.5;
      winch += (target - winch) * Math.min(1, dt * rate);
      if (brake && Math.abs(winch) < 0.05) { winch = 0; brake = 0; }
    } else autopilot(dt);
    const alt = altitude();
    if (winch > 0) winch = Math.min(winch, Math.max(0, (alt - 6) * 0.6));
    // Past each of the canyon's ledges it eases off, so you get a look.
    const ln = seabed.ravine.ledgeNear(depthNow, 150);
    if (ln >= 0 && winch > 8) {
      const d = depthNow - seabed.ravine.ledges[ln].d;
      if (d < 10) winch = Math.min(winch, 8 + Math.max(0, -d - 40) * 3);
    }
    // Back at the top: up on deck, and a new dive.
    if (depthNow < 4 && winch < 0 && fadeDir === 0) fadeTo(() => newDive());
  } else if (phase === 'deck' && !diving) autopilot(dt);
  if (phase === 'dive' && diving && idle > 120) autopilot(dt);   // left alone: it carries on by itself
  cableLen = Math.max(2.2, cableLen + winch * dt);
  // The sphere hangs under the sheave, swinging as the A-frame moves.
  const hang = tmpV.set(tip.x, tip.y - cableLen - 1.4, tip.z);
  if (phase === 'swing' || phase === 'lower' || phase === 'deck') {
    const k = 3 / Math.max(2, cableLen), damp = subPos.y < 0 ? 2.5 : 0.25;
    swingVel.x += (-k * swingOff.x - damp * swingVel.x) * dt;
    swingVel.y += (-k * swingOff.y - damp * swingVel.y) * dt;
    if (phase === 'swing') swingVel.y += Math.sin(phaseT * 1.3) * dt * 0.6;
    swingOff.addScaledVector(swingVel, dt);
  } else swingOff.multiplyScalar(Math.exp(-dt));
  hang.x += swingOff.x; hang.z += swingOff.y;
  // Deep down, the ship's heave hardly reaches the sphere: only the heave is
  // smoothed, the cable itself sets the depth.
  tipY += (tip.y - tipY) * (subPos.y < -20 ? Math.min(1, dt * 0.5) : 1);
  subPos.y = hang.y + (tipY - tip.y);
  // Down the canyon the ship creeps along so the sphere clears each ledge.
  seabed.ravine.drift(Math.max(0, -subPos.y), driftV);
  subPos.x = hang.x + driftV.x; subPos.z = hang.z + driftV.z;
  if (phase === 'deck') subPos.copy(hang);
  // Splashdown.
  if (sub.group.position.y > -0.2 && subPos.y <= -0.2) {
    audio.splash();
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.28, r = 1 + Math.random() * 1.5;
      spray.emit(subPos.x + Math.cos(a) * r, 0.2, subPos.z + Math.sin(a) * r, Math.cos(a) * (1 + Math.random() * 3), 2 + Math.random() * 5, Math.sin(a) * (1 + Math.random() * 3), 1.4, 2 + Math.random() * 3, [0.92, 0.96, 1], 1);
    }
    for (let i = 0; i < 160; i++) {
      bubbles.emit(subPos.x + (Math.random() - 0.5) * 3, subPos.y - Math.random() * 3, subPos.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 0.8, Math.random(), (Math.random() - 0.5) * 0.8, 4 + Math.random() * 4, 1 + Math.random() * 2, [0.8, 0.95, 1], 0);
    }
  }
  sub.group.position.copy(subPos);
  depthNow = Math.max(0, -subPos.y);
  // Thrusters: A/D turn the sphere.
  const turn = (keys.has('KeyD') || keys.has('ArrowRight') ? -1 : 0) + (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  sub.thrust = turn * 1.2;
  if (turn && subPos.y < -1) for (const s of [-1, 1]) if (Math.random() < 0.3) {
    tmpV2.set(s * 1.4, -0.2, 0.7).applyQuaternion(sub.group.quaternion).add(subPos);
    bubbles.emit(tmpV2.x, tmpV2.y, tmpV2.z, 0, 0.2, 0, 2.5, 1, [0.7, 0.85, 0.95], 0);
  }
  // Look: the cursor's place on screen, in the dome and outside alike.
  if (diving && mouse.in && !hud.logEl && !viewer.open && phase !== 'deck') {
    const lx = -(mouse.x / innerWidth - 0.5) * 1.6, ly = -(mouse.y / innerHeight - 0.5) * 1.1;
    sub.look.x += (lx - sub.look.x) * Math.min(1, dt * 3);
    sub.look.y += (ly - sub.look.y) * Math.min(1, dt * 3);
    // Holding the cursor near the edge keeps turning the sphere.
    const edge = mouse.x / innerWidth;
    if (edge < 0.08 || edge > 0.92) sub.yawVel += (edge < 0.5 ? 1 : -1) * dt * 0.8;
  }
  sub.update(dt, t);
  // Lamps on by themselves the first time it gets dark (you can change them).
  if (phase === 'dive' && !lightsPrompted && depthNow > 220) {
    lightsPrompted = true;
    if (diving && sub.light.id === 'off') {
      setLight(LIGHTS[1]);
      hud.toast('IT’S GETTING DARK', '1 halogen · 2 LED · 3 red · 4 UV · 5 IR · 0 off', '#ffd38a');
    }
  }
  // Into the sphere's window once you're properly under (unless you chose).
  if (!manualView) viewDome = phase === 'dive' && depthNow > 35;
  // The canyon's ledges, as you come level with each.
  const rv = seabed.ravine;
  if (rv.on && phase === 'dive') {
    while (ledgeIdx + 1 < rv.ledges.length && depthNow > rv.ledges[ledgeIdx + 1].d - 60) {
      const l = rv.ledges[++ledgeIdx];
      if (diving && depthNow < l.d + 20) hud.toast(`${l.name.toUpperCase()} · ${l.d.toLocaleString('en-GB')} m`, l.note, '#bfe6ff');
    }
    while (ledgeIdx >= 0 && depthNow < rv.ledges[ledgeIdx].d - 80) ledgeIdx--;
  }
  // Zones.
  const z = zoneAt(depthNow);
  if (phase === 'dive' && z !== lastZone) {
    if (lastZone >= 0 && diving) {
      hud.showBanner(ZONES[z].name.toUpperCase(), `${ZONES[z].sci} · ${ZONES[z].from.toLocaleString('en-GB')}–${ZONES[z].to.toLocaleString('en-GB')} m`);
      audio.music?.toll();
    }
    lastZone = z;
  }
  // Cable: up from the shackle to the sheave.
  const cp = cableGeo.attributes.position;
  tmpV2.set(0, 1.42, 0).applyQuaternion(sub.group.quaternion).add(subPos);
  cp.setXYZ(0, tmpV2.x, tmpV2.y, tmpV2.z);
  cp.setXYZ(1, tip.x, tip.y, tip.z);
  cp.needsUpdate = true;
}

const camTry = new THREE.Vector3(), camClear = new THREE.Vector3();
let camPull = 1;
function updateCamera(dt, t) {
  const look = sub.lookDir(tmpV);
  if (phase === 'deck' || phase === 'swing' || (phase === 'lower' && subPos.y > -6)) {
    // On deck: a slow circle round the stern, the sphere in the middle.
    deckOrbit += dt * 0.05 + (diving && mouse.in && phase === 'deck' ? (mouse.x / innerWidth - 0.5) * dt * 0.6 : 0);
    const r = phase === 'deck' ? 24 : 16;
    const focus = tmpV2.copy(subPos).lerp(ship.tip, 0.3);
    camera.position.set(focus.x + Math.sin(deckOrbit) * r, Math.max(2.5, focus.y + 5 + Math.sin(t * 0.1) * 2), focus.z + Math.cos(deckOrbit) * r - 6);
    camera.lookAt(focus);
    camera.fov = 55;
  } else if (viewDome) {
    tmpV2.set(0, 0.05, -0.7).applyQuaternion(sub.group.quaternion).add(subPos);
    camera.position.copy(tmpV2);
    camera.lookAt(tmpV2.add(look));
    camera.fov = 72;
  } else {
    // Outside: behind and above the sphere, looking where it looks.
    const back = phase === 'lower' ? 12 : 9;
    tmpV2.set(-look.z, 0, look.x).normalize().multiplyScalar(2.2);   // a little to one side
    camera.position.copy(subPos).addScaledVector(look, -back).add(tmpV2).add(tmpV2.set(0, 3.4, 0));
    if (camera.position.y > -0.8 && subPos.y < -0.5) camera.position.y = Math.min(camera.position.y, -0.8);
    // Don't back into the rock: slide in along the line from the sphere
    // until the camera's clear of the cliffs, ledges and floor.
    let pull = 1;
    for (; pull > 0.2; pull -= 0.08) {
      camTry.copy(subPos).lerp(camera.position, pull);
      camClear.copy(camTry);
      seabed.keepOut(camClear, 1.2);
      if (camClear.distanceToSquared(camTry) < 0.01) break;
    }
    // In at once (never inside), back out gently.
    camPull = pull < camPull ? pull : camPull + (pull - camPull) * Math.min(1, dt * 1.5);
    camera.position.lerpVectors(subPos, camera.position, camPull);
    camera.lookAt(tmpV2.copy(subPos).addScaledVector(look, 6));
    camera.fov = 62;
  }
  camera.updateProjectionMatrix();
  sub.hull.visible = !viewDome || phase !== 'dive';
  for (const m of sub.lampMeshes) m.visible = sub.hull.visible;
  // Crossing the surface: the view swims for a moment.
  if ((lastCamY > 0) !== (camera.position.y > 0)) wobble = 1;
  lastCamY = camera.position.y;
  wobble = Math.max(0, wobble - dt * 0.8);
}

// The water at the camera: its colour, the fog, the daylight shafts.
function updateWater(dt) {
  const cy = camera.position.y, under = cy < 0, d = Math.max(0, -cy);
  G.uCamPos.value.copy(camera.position);
  const ir = sub.light.id === 'ir' ? sub.lightLevel : 0;
  G.uIR.value = ir;
  if (under) {
    waterColour(d, tmpC);
    tmpC.multiplyScalar(0.55 + 0.45 * sky.strength);
    G.uFogCol.value.copy(tmpC).lerp(tmpC2.setRGB(0, 0, 0), ir);
    const k = smooth(d, 0, 300);
    G.uFogK.value.set(THREE.MathUtils.lerp(0.075, 0.045, k), THREE.MathUtils.lerp(0.03, 0.028, k), THREE.MathUtils.lerp(0.022, 0.024, k));
    surface.u.uWaterBelow.value.copy(waterColour(Math.min(d + 20, 80), tmpC2));
    renderer.setClearColor(G.uFogCol.value);
  } else {
    G.uFogCol.value.copy(surface.u.uSkyHorizon.value);
    G.uFogK.value.set(0.0009, 0.0009, 0.0009);
  }
  const pu = post.uniforms;
  pu.uTime.value = G.uTime.value;
  pu.uShaft.value = under ? band(3, d) * sky.strength * (1 - ir) * smooth(sky.elev, 2, 20) : 0;
  pu.uShaftLean.value = Math.cos(THREE.MathUtils.degToRad(sky.az) - sub.yaw) * 0.6;
  pu.uPitch.value = sub.look.y * 0.6;
  pu.uYaw.value = sub.yaw + sub.look.x;
  pu.uDome.value = viewDome && phase === 'dive' ? 1 : 0;
  pu.uIR.value = ir;
  pu.uWobble.value = wobble;
  pu.uBloom.value = under ? 1.2 : 0.5;
  return under;
}

let last = performance.now() / 1000, lastDraw = 0;

let simT = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  const cap = 1 / (diving ? 60 : FPS);
  if (now - lastDraw < cap * 0.95) return;
  lastDraw = now;
  const dt = Math.min(0.1, now - last);
  last = now;
  tick(dt, true);
}

function tick(dt, draw) {
  simT += dt;
  const t = simT;
  G.uTime.value = t;

  if (fadeDir) {
    fade = clamp(fade + fadeDir * dt / 1.6, 0, 1);
    if (fade >= 1 && fadeDir > 0) { fadeThen?.(); fadeThen = null; fadeDir = -1; }
    else if (fade <= 0 && fadeDir < 0) fadeDir = 0;
  }

  updateDive(dt, t);
  if (phase === 'dive') noteSite(dt);
  updateCamera(dt, t);
  const under = updateWater(dt);
  surface.update(dt, t, camera);
  seabed.update(camera.position.y);
  snow.update(dt, camera.position, under);
  // In the dark, the plankton flashes as the sphere stirs the water.
  const dark = sub.light.id === 'off' || sub.light.id === 'red' ? 1 : 0.15;
  snow.points.material.uniforms.uSparkle.value = smooth(depthNow, 150, 600) * dark * (1 + Math.min(2, Math.abs(winch) * 0.2 + Math.abs(sub.yawVel + sub.thrust)));
  bubbles.update(dt, t); spray.update(dt, t); smoke.update(dt, t);
  // Black smoke from the vents when you're near them.
  if (seabed.vents.length && depthNow > seabed.depth - 300) {
    for (const v of seabed.vents) if (Math.random() < 0.5) {
      smoke.emit(v.pos.x + (Math.random() - 0.5) * 0.6, v.pos.y, v.pos.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.3, 1.2 + Math.random(), (Math.random() - 0.5) * 0.3, 7, 3, [0.12, 0.11, 0.1], 2);
    }
  }

  // The animals.
  camera.updateMatrixWorld();
  projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projView);
  const daylum = daylight(depthNow, sky.strength, tmpC).g;
  fauna.update(dt, { eye: camera.position, lookDir: sub.viewDir, depth: depthNow, light: sub.light, level: sub.lightLevel, daylum, camera, frustum, under: under && phase === 'dive' || (under && depthNow > 5) });
  // What's under the cursor.
  hover = null;
  if (diving && mouse.in && phase !== 'deck') {
    let best = 1e9;
    const f = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    for (const c of fauna.list) {
      if (!c.onScreen || c.lit < 0.08 && !c.post) continue;
      const p = hud.project(c.group.position, camera);
      if (!p) continue;
      const r = Math.max(16, c.radius * f / Math.max(1, c.dist)), dd = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (dd < r && c.dist < best) { best = c.dist; hover = c; }
    }
  }
  document.body.style.cursor = hover ? 'pointer' : '';
  // The music: who's singing, and their flashes.
  const singers = [];
  for (const c of fauna.list) {
    if (c.dist > 48 || c.fade < 0.3) continue;
    const vis = c.lit + (c.mat.uniforms.uGlow.value > 0.3 ? 0.4 : 0);
    if (vis < 0.08 && !c.onScreen) continue;
    tmpV.copy(c.group.position).project(camera);
    singers.push({ voice: c.spec.voice, dist: c.dist, lit: clamp(vis, 0, 1), pan: clamp(tmpV.x, -1, 1) * (tmpV.z < 1 ? 1 : -1), warm: c.spec.warm, pitch: c.pitch, ref: c });
  }
  singers.sort((a, b) => a.dist - b.dist);
  const alt = altitude();
  audio.update(dt, { deck: phase === 'deck' || phase === 'swing' || (phase === 'lower' && subPos.y > 0), under, depth: depthNow, winch, light: sub.light.id, level: sub.lightLevel, dome: viewDome && phase === 'dive', alt, creatures: singers });
  if (audio.music) for (const [, c, amt] of audio.music.takeFlashes()) if (c) c.flash = Math.max(c.flash, amt);
  if (audio.music && !audio.music.onPing) audio.music.onPing = (delay, v) => { if (v < 1.1) softPing(delay); };
  pingCD = Math.max(0, pingCD - dt);
  // With the sound off there's no music to keep time: ping by the clock.
  if (!audio.music?.playing && phase === 'dive' && depthNow > 40 && (softT -= dt) <= 0) { softT = 3.5; softPing(0); }

  if (!draw) return;
  // Draw.
  const pu = post.uniforms;
  pu.uFade.value = fade;
  pu.uFadeColor.value.copy(under ? G.uFogCol.value : surface.u.uSkyHorizon.value).multiplyScalar(0.3);
  renderer.setRenderTarget(post.rt);
  renderer.render(scene, camera);
  post.composite();
  viewer.render(dt);

  hud.status = !diving ? '' : phase === 'deck' ? '' : hud.card || hud.logEl || viewer.open ? '' :
    `${fauna.list.length} around · ${status} · S down / W up · E stop · A/D turn · 0-5 lamps (F next) · click to look closer · V view · Space sonar · J log · Q viewer · Esc back`;
  hud.draw({
    dive: diving, dome: viewDome && phase === 'dive', phase: phase === 'deck' ? 'deck' : 'dive', depth: depthNow, rate: winch,
    cable: cableLen, light: sub.light, level: sub.lightLevel, zone: zoneAt(depthNow), alt, fwd: sub.viewDir, eye: subPos, pingCD, pingMax: PING_MAX,
    creatures: fauna.list, hover, spotting: fauna.spotting, camera, people, log, logCount: Object.keys(log).length, site, sky,
    prompt: 'Click or press Space to go over the side',
  }, dt);
}
requestAnimationFrame(frame);

if (q.get('dive') === '1') setDive(true);
if (EMBEDDED) parent.postMessage({ type: 'deepsky:ready' }, PARENT);

// For testing from the devtools console.
window.deepsky = {
  THREE, G, scene, camera, renderer, sub, ship, seabed, fauna, hud, audio, post, setDive, launch, setLight: id => setLight(lightById(id)),
  show: (id, d) => fauna.show(id, d), viewer, newDive, log, state: () => ({ phase, depth: depthNow, cable: cableLen, winch, alt: altitude(), site: site.id, sky: sky.id, light: sub.light.id, n: fauna.list.length }),
  goto: d => { ship.swing = ship.out = 1; phase = 'dive'; cableLen = Math.min(d, site.depth - 8) + ship.tip.y + 1.4; subPos.y = -Math.min(d, site.depth - 8); sub.group.position.copy(subPos); },
  status: () => status,
  // Run the world on by some seconds at once (testing in a throttled tab).
  step: (sec, dt = 1 / 30) => { for (let i = 0; i < sec / dt; i++) tick(dt, i + 1 >= sec / dt); },
};

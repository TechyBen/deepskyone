// Low-poly animal builders. Every model faces +z (head forward), sits round
// its own centre, and is painted per vertex: albedo in `color`, and in
// `mask` how much each part glows (x), fluoresces (y) and shimmers (z).
// Sizes are in metres; the species table (creatures.js) picks the builder and
// its options.

import * as THREE from './vendor/three.module.js';
import { part, merge, paint } from './shaders.js';

const V = (...a) => new THREE.Vector3(...a);

// A body of revolution along z, elliptical in section: rings from the head
// (+z) to the tail (-z) with radius profile r(t), t = 0 head .. 1 tail.
function hull(len, profile, { w = 1, h = 1, sides = 7, rings = 9, col, belly, mask = [0, 0, 0], bellyMask } = {}) {
  const pos = [], cols = [], masks = [];
  const ringPts = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, z = len / 2 - t * len, r = profile(t);
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const a = k / sides * Math.PI * 2;
      ring.push(V(Math.cos(a) * r * w, Math.sin(a) * r * h, z));
    }
    ringPts.push(ring);
  }
  const ca = new THREE.Color(col), cb = new THREE.Color(belly ?? col);
  const push = (p, under) => {
    pos.push(p.x, p.y, p.z);
    (under ? cb : ca).toArray(cols, cols.length);
    masks.push(...(under && bellyMask ? bellyMask : mask));
  };
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < sides; k++) {
      const a = ringPts[i][k], b = ringPts[i][(k + 1) % sides], c = ringPts[i + 1][k], d = ringPts[i + 1][(k + 1) % sides];
      const under = (a.y + b.y + c.y) < 0;
      push(a, under); push(c, under); push(b, under);
      push(b, under); push(c, under); push(d, under);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('mask', new THREE.Float32BufferAttribute(masks, 3));
  return g;
}

// A flat triangle fin from three points.
function tri(a, b, c, col, mask = [0, 0, 0]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.computeVertexNormals();
  return paint(g, col, mask);
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, ws = 6, hs = 4) => new THREE.SphereGeometry(r, ws, hs);

// ---------------------------------------------------------------- fish
// o: len, h (height/len), w (width/len), col, belly, fin, tail ('fork',
// 'round', 'whip', 'fluke'), eye (size), eyeGlow, lure, photophores (count),
// photoCol mask, jaw (gulper), blunt (whale head), tripod
export function fish(o) {
  const L = o.len, P = [];
  const blunt = o.blunt ?? 0;
  const prof = t => {
    const head = Math.min(1, (t + 0.02) / (0.25 - blunt * 0.2));
    return Math.sqrt(Math.max(0, head)) * (1 - Math.pow(t, o.taper ?? 1.6)) * 0.5 * L + 0.004 * L;
  };
  P.push(hull(L, prof, { w: o.w ?? 0.14, h: o.h ?? 0.22, col: o.col, belly: o.belly, mask: o.bodyMask, bellyMask: o.bellyMask, sides: 7, rings: 9 }));
  const H = (o.h ?? 0.22) * L * 0.5, tz = -L / 2;
  const tail = o.tail ?? 'fork', fc = o.fin ?? o.col;
  if (tail === 'fork') {
    P.push(tri([0, 0, tz + 0.02 * L], [0, H * 1.6, tz - 0.2 * L], [0, 0.1 * H, tz - 0.08 * L], fc));
    P.push(tri([0, 0, tz + 0.02 * L], [0, -H * 1.6, tz - 0.2 * L], [0, -0.1 * H, tz - 0.08 * L], fc));
  } else if (tail === 'round') {
    P.push(tri([0, H * 0.9, tz - 0.12 * L], [0, -H * 0.9, tz - 0.12 * L], [0, 0, tz + 0.04 * L], fc));
  } else if (tail === 'fluke') {
    P.push(tri([0, 0, tz + 0.04 * L], [L * 0.16, 0, tz - 0.1 * L], [0, 0, tz - 0.04 * L], fc));
    P.push(tri([0, 0, tz + 0.04 * L], [-L * 0.16, 0, tz - 0.1 * L], [0, 0, tz - 0.04 * L], fc));
  } else if (tail === 'whip') {
    P.push(part(box(0.01 * L, 0.01 * L, L * 0.9), { col: fc, pos: [0, 0, tz - 0.45 * L] }));
    if (o.tailGlow) P.push(part(ball(0.025 * L), { col: '#fff', mask: [1, 0, 0], pos: [0, 0, tz - 0.9 * L] }));
  }
  // Dorsal and pelvic fins.
  if (o.dorsal !== false) P.push(tri([0, H * 0.9, 0.08 * L], [0, H * (o.dorsalH ?? 1.8), -0.08 * L], [0, H * 0.8, -0.18 * L], fc));
  if (o.pectoral !== false) for (const s of [-1, 1]) P.push(tri([s * 0.06 * L, -H * 0.2, 0.18 * L], [s * 0.2 * L, -H * 0.7, 0.02 * L], [s * 0.06 * L, -H * 0.4, 0.06 * L], fc));
  // Eyes.
  const er = (o.eye ?? 0.05) * L;
  for (const s of [-1, 1]) {
    P.push(part(ball(er, 5, 3), { col: o.eyeGlow ? '#fff' : '#0b0b0b', mask: o.eyeGlow ? [1, 0, 0] : [0, 0, 0], pos: [s * (o.w ?? 0.14) * L * 0.42, H * 0.35, L * 0.36] }));
  }
  // Photophores: two rows of little lights set into the skin of the belly
  // and lower flanks (on the body's surface, not hanging off it).
  const ww = o.w ?? 0.14, hh = o.h ?? 0.22;
  for (let i = 0; i < (o.photophores ?? 0); i++) {
    const t = 0.12 + i / (o.photophores) * 0.72, z = L / 2 - t * L, r = prof(t);
    for (const s of [-1, 1]) for (const th of [-1.35, -0.75]) {
      const x = s * Math.cos(th) * r * ww * 2 * 1.02, y = Math.sin(th) * r * hh * 2 * 1.02;
      P.push(part(box(0.011 * L, 0.011 * L, 0.014 * L), { col: '#fff', mask: [1, 0, 0], pos: [x, y, z] }));
    }
  }
  // The angler's lure: a rod over the head and a glowing bulb.
  if (o.lure) {
    P.push(part(box(0.012 * L, 0.012 * L, 0.4 * L), { col: o.col, pos: [0, H * 1.3, L * 0.45], rot: [-0.6, 0, 0] }));
    P.push(part(ball(0.09 * L), { col: '#fff', mask: [1, 0.5, 0], pos: [0, H * 1.75, L * 0.64] }));
  }
  // A great hinged jaw (the gulper), and fangs (angler, loosejaw).
  if (o.jaw) {
    P.push(tri([0, H * 0.2, L * 0.5], [L * o.jaw * 0.5, -H * 2.5, L * 0.3], [-L * o.jaw * 0.5, -H * 2.5, L * 0.3], o.col));
    P.push(tri([0, H * 0.2, L * 0.5], [L * o.jaw * 0.5, -H * 2.5, L * 0.3], [0, -H * 0.5, L * 0.05], o.col));
    P.push(tri([0, H * 0.2, L * 0.5], [-L * o.jaw * 0.5, -H * 2.5, L * 0.3], [0, -H * 0.5, L * 0.05], o.col));
  }
  if (o.fangs) for (let i = 0; i < 4; i++) P.push(part(new THREE.ConeGeometry(0.01 * L, 0.07 * L, 3), { col: '#e8e8e0', pos: [(i - 1.5) * 0.03 * L, -H * 0.3, L * 0.5], rot: [Math.PI, 0, 0] }));
  // The barreleye's clear dome over its head, its eyes inside it, green.
  if (o.dome) {
    P.push(part(ball(0.12 * L, 7, 5), { col: '#9fe8ff', mask: [0, 0.3, 0.2], pos: [0, H * 0.7, L * 0.3], scl: [1, 1.1, 1.6] }));
    for (const s of [-1, 1]) P.push(part(ball(0.035 * L, 5, 3), { col: '#7dff9a', mask: [0.7, 0.5, 0], pos: [s * 0.03 * L, H * 0.85, L * 0.3] }));
  }
  // A light organ under each eye (the loosejaw's red searchlight, and blue).
  if (o.cheek) for (const s of [-1, 1]) {
    P.push(part(box(0.04 * L, 0.03 * L, 0.05 * L), { col: o.cheek, mask: [1, 0, 0], pos: [s * (o.w ?? 0.14) * L * 0.45, H * 0.05, L * 0.34] }));
  }
  // Tripod fish: three long stilts to stand on the bottom.
  if (o.tripod) {
    for (const [x, z] of [[-0.12, 0.12], [0.12, 0.12], [0, -0.42]]) P.push(part(box(0.006 * L, L * 0.55, 0.006 * L), { col: '#d8d0c0', pos: [x * L, -L * 0.28, z * L], rot: [z < 0 ? -0.25 : 0.15, 0, x * 0.8] }));
  }
  // The sperm whale's huge square head.
  if (o.whaleHead) P.push(part(box(L * 0.14, L * 0.16, L * 0.34), { col: o.col, pos: [0, H * 0.15, L * 0.3] }));
  // The sunfish: tall fins top and bottom, no real tail.
  if (o.mola) {
    P.push(tri([0, H * 0.8, -0.1 * L], [0, H * 3.2, -0.35 * L], [0, H * 0.6, -0.4 * L], fc));
    P.push(tri([0, -H * 0.8, -0.1 * L], [0, -H * 3.2, -0.35 * L], [0, -H * 0.6, -0.4 * L], fc));
  }
  return merge(P);
}

// ---------------------------------------------------------------- sunfish
// The ocean sunfish: a tall flat disc that's mostly head, a tall fin above
// and below at the back, and instead of a tail a scalloped frill (the
// clavus). o: len (body, nose to frill), col, belly, fin
export function mola(o) {
  const L = o.len, P = [];
  // Round in side view: as tall as it is long; flat side to side.
  const prof = t => 0.5 * L * Math.sqrt(Math.min(1, t / 0.22 + 0.12)) * (1 - 0.38 * t * t * t) + 0.004 * L;
  P.push(hull(L, prof, { w: 0.2, h: 0.92, col: o.col, belly: o.belly, sides: 10, rings: 10 }));
  const fc = o.fin ?? o.col, rearY = prof(1) * 0.92, tz = -L / 2;
  // The fins: long, swept back, like a pair of blades.
  P.push(tri([0, 0.42 * L, -0.02 * L], [0, 1.08 * L, -0.38 * L], [0, 0.34 * L, -0.3 * L], fc));
  P.push(tri([0, -0.42 * L, -0.02 * L], [0, -1.08 * L, -0.38 * L], [0, -0.34 * L, -0.3 * L], o.belly ?? fc));
  // The clavus: a frill of rounded lobes across the cut-off back.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 2.4, b = ((i + 1) / (n - 1) - 0.5) * 2.4;
    const y0 = Math.sin(a * 0.62) * rearY * 1.05, y1 = Math.sin(Math.min(b, 1.2) * 0.62) * rearY * 1.05;
    const back = 0.11 * L * (1 - Math.abs(a) * 0.25);
    if (i < n - 1) P.push(tri([0, y0, tz + 0.02 * L], [0, y1, tz + 0.02 * L], [0, (y0 + y1) / 2, tz - back], fc));
  }
  // Small pectoral fins, the eye, the little beak of a mouth.
  for (const s of [-1, 1]) {
    P.push(tri([s * 0.1 * L, 0.04 * L, 0.06 * L], [s * 0.17 * L, 0.12 * L, -0.04 * L], [s * 0.1 * L, -0.06 * L, -0.02 * L], fc));
    P.push(part(ball(0.035 * L, 6, 4), { col: '#0c0c0c', pos: [s * 0.095 * L, 0.1 * L, 0.3 * L] }));
    P.push(part(ball(0.05 * L, 6, 4), { col: '#cfd2d4', pos: [s * 0.09 * L, 0.1 * L, 0.29 * L] }));
  }
  P.push(part(ball(0.04 * L, 5, 3), { col: o.belly ?? o.col, pos: [0, -0.02 * L, 0.5 * L], scl: [0.8, 0.7, 1] }));
  return merge(P);
}

// ---------------------------------------------------------------- swimming sea cucumber
// Enypniastes: a fat, see-through pink-red sausage with its gut showing,
// a big webbed veil over the front it swims with (fused tentacles, so it's
// ribbed), a smaller flap at the back, and a fringe of feeding tentacles
// round the mouth underneath. o: len, col, gut, web
export function cucumber(o) {
  const L = o.len, P = [];
  const prof = t => 0.5 * L * 0.34 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.94)))) + 0.004 * L;
  P.push(hull(L, prof, { w: 1, h: 0.85, col: o.col, belly: o.col, sides: 9, rings: 10 }));
  // The gut: a darker coil inside.
  const gut = t => prof(t) * 0.45;
  P.push(hull(L * 0.8, gut, { w: 1, h: 0.8, col: o.gut, sides: 6, rings: 6 }));
  // The veil: a fan of webbing over the head, flaring up and forward.
  const web = o.web ?? o.col, cz = 0.34 * L, cy = 0.1 * L, R = 0.42 * L, n = 12;
  const at = a => [Math.sin(a) * R, cy + Math.cos(a) * R * 0.85, cz + Math.cos(a) * R * 0.38 + 0.08 * L];
  for (let i = 0; i < n; i++) {
    const a = (i / n - 0.5) * 3.4, b = ((i + 1) / n - 0.5) * 3.4;
    P.push(tri([0, cy, cz], at(a), at(b), web, [0.15, 0, 0]));
    // The ribs: the tentacles fused inside the veil.
    const lift = v => [v[0], v[1], v[2] + 0.008 * L];
    P.push(tri(lift([0, cy, cz]), lift(at(a - 0.035)), lift(at(a + 0.035)), o.gut));
  }
  // The rear flap, like a short tail fin.
  const rz = -0.42 * L;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6 - 0.5) * 2.2, b = ((i + 1) / 6 - 0.5) * 2.2, r = 0.2 * L;
    P.push(tri([0, 0.02 * L, rz + 0.04 * L], [Math.sin(a) * r, 0.04 * L + Math.cos(a) * r * 0.25, rz - Math.cos(a) * r], [Math.sin(b) * r, 0.04 * L + Math.cos(b) * r * 0.25, rz - Math.cos(b) * r], web));
  }
  // Feeding tentacles under the mouth.
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    P.push(part(new THREE.ConeGeometry(0.012 * L, 0.09 * L, 3), { col: o.web ?? o.col, pos: [Math.cos(a) * 0.06 * L, -0.07 * L + Math.sin(a) * 0.03 * L, 0.46 * L], rot: [Math.PI * 0.75, 0, 0] }));
  }
  return merge(P);
}

// ---------------------------------------------------------------- jelly
// o: r (bell radius), h (bell height/r), tentacles, tlen, arms (oral arms),
// col, rim (glow ring), spots (glow dots on the bell), fluorRing, red stomach
export function jelly(o) {
  const r = o.r, P = [];
  const bellMask = o.bellMask ?? [0, 0, 0];
  P.push(part(new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), { col: o.col, mask: bellMask, scl: [1, o.h ?? 0.6, 1], pos: [0, 0.02, 0] }));
  if (o.stomach) P.push(part(ball(r * 0.4, 6, 3), { col: o.stomach, mask: o.stomachMask ?? [0, 0, 0], pos: [0, r * 0.15, 0], scl: [1, 0.5, 1] }));
  if (o.rim || o.fluorRing) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      P.push(part(box(r * 0.12, r * 0.06, r * 0.12), { col: '#fff', mask: [o.rim ? 1 : 0, o.fluorRing ? 1 : 0, 0], pos: [Math.cos(a) * r * 0.97, 0.02, Math.sin(a) * r * 0.97] }));
    }
  }
  if (o.spots) for (let i = 0; i < o.spots; i++) {
    const a = i / o.spots * Math.PI * 2, b = 0.5;
    P.push(part(box(r * 0.08, r * 0.08, r * 0.08), { col: '#fff', mask: [1, 0, 0], pos: [Math.cos(a) * r * Math.sin(b + 0.5), r * (o.h ?? 0.6) * Math.cos(b + 0.5), Math.sin(a) * r * Math.sin(b + 0.5)] }));
  }
  const tl = o.tlen ?? r * 3;
  for (let i = 0; i < (o.tentacles ?? 12); i++) {
    const a = i / (o.tentacles ?? 12) * Math.PI * 2;
    P.push(part(box(r * 0.025, tl, r * 0.025), { col: o.tcol ?? o.col, mask: o.tmask ?? [0, 0, 0], pos: [Math.cos(a) * r * 0.9, -tl / 2, Math.sin(a) * r * 0.9] }));
  }
  for (let i = 0; i < (o.arms ?? 4); i++) {
    const a = i / (o.arms ?? 4) * Math.PI * 2 + 0.4, al = o.armLen ?? r * 1.4;
    P.push(part(box(r * 0.14, al, r * 0.05), { col: o.acol ?? o.col, mask: o.amask ?? [0, 0, 0], pos: [Math.cos(a) * r * 0.15, -al / 2, Math.sin(a) * r * 0.15], rot: [0, a, 0] }));
  }
  return merge(P);
}

// ---------------------------------------------------------------- comb jelly
// An egg with eight rows of combs that run with rainbow light.
export function cteno(o) {
  const L = o.len, P = [];
  P.push(part(ball(L * 0.5, 8, 6), { col: o.col, scl: [0.7, 0.7, 1], mask: [0, 0, 0.15] }));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    for (let k = 0; k < 7; k++) {
      const t = (k / 6 - 0.5) * 2.4, z = Math.sin(t) * L * 0.45, rr = Math.cos(t) * L * 0.36;
      P.push(part(box(L * 0.05, L * 0.05, L * 0.08), { col: '#fff', mask: [o.glowRows ? 0.4 : 0, 0, 1], pos: [Math.cos(a) * rr, Math.sin(a) * rr, z] }));
    }
  }
  return merge(P);
}

// ---------------------------------------------------------------- squid
// o: len (mantle), arms, armLen, fins, web (vampire cloak), tips (glowing arm
// tips), col, spots (photophores all over), eye
export function squid(o) {
  const L = o.len, P = [];
  // Mantle: a cone, pointy end behind (-z).
  P.push(hull(L, t => (0.18 - 0.16 * t ** 1.4) * L, { w: 1, h: 1, col: o.col, mask: o.bodyMask ?? [0, 0, 0], rings: 6, sides: 7 }));
  if (o.fins) for (const s of [-1, 1]) P.push(tri([s * 0.08 * L, 0, -0.2 * L], [s * 0.36 * L * o.fins, 0, -0.38 * L], [s * 0.02 * L, 0, -0.5 * L], o.col));
  // Head and eyes.
  P.push(part(ball(0.13 * L, 6, 4), { col: o.col, pos: [0, 0, 0.56 * L] }));
  for (const s of [-1, 1]) P.push(part(ball((o.eye ?? 0.05) * L, 5, 3), { col: o.eyeCol ?? '#101010', mask: o.eyeMask ?? [0, 0, 0], pos: [s * 0.12 * L, 0.03 * L, 0.58 * L] }));
  // Arms trailing forward of the head.
  const n = o.arms ?? 8, al = (o.armLen ?? 0.6) * L;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, sp = o.web ? 0.3 : 0.08;
    const x = Math.cos(a) * sp * L * 0.4, y = Math.sin(a) * sp * L * 0.4;
    P.push(part(box(0.025 * L, 0.025 * L, al), { col: o.armCol ?? o.col, pos: [x + Math.cos(a) * sp * al * 0.5, y + Math.sin(a) * sp * al * 0.5, 0.62 * L + al / 2], rot: [-Math.sin(a) * sp, Math.cos(a) * sp, 0] }));
    if (o.tips) P.push(part(ball(0.03 * L, 4, 3), { col: '#fff', mask: [1, 0, 0], pos: [x + Math.cos(a) * sp * al, y + Math.sin(a) * sp * al, 0.62 * L + al] }));
  }
  // Two long feeding tentacles (the giant squid's are very long).
  if (o.tentacles) for (const s of [-1, 1]) P.push(part(box(0.018 * L, 0.018 * L, o.tentacles * L), { col: o.armCol ?? o.col, pos: [s * 0.03 * L, -0.02 * L, 0.62 * L + o.tentacles * L / 2] }));
  // A cloak of web between the arms (the vampire squid).
  if (o.web) P.push(part(new THREE.ConeGeometry(0.32 * L, al * 0.8, 8, 1, true), { col: o.webCol ?? o.col, pos: [0, 0, 0.62 * L + al * 0.4], rot: [-Math.PI / 2, 0, 0] }));
  // Photophores scattered all over (firefly squid).
  for (let i = 0; i < (o.spots ?? 0); i++) {
    const t = Math.random(), a = Math.random() * Math.PI * 2, r = (0.18 - 0.16 * t ** 1.4) * L;
    P.push(part(box(0.03 * L, 0.03 * L, 0.03 * L), { col: '#fff', mask: [1, 0, 0], pos: [Math.cos(a) * r, Math.sin(a) * r, L / 2 - t * L] }));
  }
  // Squids swim backwards: turn the model so the mantle tip leads.
  const g = merge(P);
  g.rotateY(Math.PI);
  return g;
}

// ---------------------------------------------------------------- ray / turtle
export function ray(o) {
  const S = o.span, L = o.len, P = [];
  const top = o.col, under = o.belly ?? o.col;
  // Wings: two flat diamonds (flap with |x|).
  for (const s of [-1, 1]) {
    P.push(tri([0, 0.04 * L, 0.4 * L], [s * S / 2, 0, -0.05 * L], [0, 0.04 * L, -0.4 * L], top));
    P.push(tri([0, -0.04 * L, 0.4 * L], [0, -0.04 * L, -0.4 * L], [s * S / 2, 0, -0.05 * L], under));
  }
  P.push(hull(L * 0.8, t => (0.14 - 0.1 * t) * L, { w: 1.1, h: 0.45, col: top, belly: under, rings: 5, sides: 6 }));
  if (o.horns) for (const s of [-1, 1]) P.push(part(box(0.06 * L, 0.04 * L, 0.2 * L), { col: top, pos: [s * 0.12 * L, 0, 0.46 * L], rot: [0, -s * 0.3, 0] }));
  if (o.tail) P.push(part(box(0.02 * L, 0.02 * L, o.tail * L), { col: top, pos: [0, 0, -0.4 * L - o.tail * L / 2] }));
  if (o.shell) P.push(part(ball(0.32 * L, 8, 5), { col: o.shell, scl: [1, 0.38, 1.25] }));
  if (o.head) P.push(part(ball(0.11 * L, 6, 4), { col: o.head, pos: [0, 0, 0.5 * L] }));
  return merge(P);
}

// ---------------------------------------------------------------- dumbo
export function octo(o) {
  const L = o.len, P = [];
  P.push(part(ball(0.32 * L, 8, 6), { col: o.col, mask: o.bodyMask ?? [0, 0, 0], pos: [0, 0.15 * L, 0], scl: [1, 1.1, 1] }));
  // Ear fins, flapping (|x|).
  for (const s of [-1, 1]) P.push(part(box(0.38 * L, 0.03 * L, 0.2 * L), { col: o.fin ?? o.col, pos: [s * 0.44 * L, 0.32 * L, 0] }));
  // The webbed skirt of arms below.
  P.push(part(new THREE.ConeGeometry(0.45 * L, 0.45 * L, 8, 1, true), { col: o.col, mask: o.bodyMask ?? [0, 0, 0], pos: [0, -0.2 * L, 0] }));
  for (const s of [-1, 1]) P.push(part(ball(0.05 * L, 5, 3), { col: '#101010', pos: [s * 0.16 * L, 0.22 * L, 0.24 * L] }));
  return merge(P);
}

// ---------------------------------------------------------------- chain
// A siphonophore: a long string of glowing bells and clusters.
export function chain(o) {
  const P = [], n = o.n, sp = o.spacing;
  for (let i = 0; i < n; i++) {
    const z = (n / 2 - i) * sp, big = i < 3;
    P.push(part(ball(big ? o.bead * 1.6 : o.bead, 5, 4), { col: o.col, mask: [big ? 0.6 : 1, o.fluor ? 0.6 : 0, 0.1], pos: [Math.sin(i * 0.6) * sp * 0.15, Math.cos(i * 0.4) * sp * 0.1, z] }));
    if (o.fringe && i % 2 === 0) P.push(part(box(o.bead * 0.15, o.bead * 3, o.bead * 0.15), { col: o.col, mask: [0.5, 0, 0], pos: [0, -o.bead * 1.8, z] }));
  }
  P.push(part(box(o.bead * 0.2, o.bead * 0.2, n * sp), { col: o.col, mask: [0.4, 0, 0] }));
  return merge(P);
}

// ---------------------------------------------------------------- bottom crawlers
// o: len, kind ('pig', 'isopod', 'crab', 'snail', 'amphipod'), col
export function crawler(o) {
  const L = o.len, P = [];
  if (o.kind === 'pig') {
    P.push(part(ball(0.5 * L, 8, 5), { col: o.col, mask: [0, 0, 0.05], scl: [0.55, 0.45, 1] }));
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) P.push(part(box(0.06 * L, 0.2 * L, 0.06 * L), { col: o.col, pos: [s * 0.25 * L, -0.2 * L, (i / 4 - 0.5) * 0.7 * L] }));
    for (let i = 0; i < 4; i++) P.push(part(box(0.05 * L, 0.3 * L, 0.05 * L), { col: o.col, pos: [((i % 2) - 0.5) * 0.15 * L, 0.32 * L, 0.32 * L - Math.floor(i / 2) * 0.08 * L], rot: [0.5, 0, 0] }));
  } else if (o.kind === 'isopod' || o.kind === 'amphipod') {
    const segs = o.kind === 'isopod' ? 8 : 7;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1), z = (0.5 - t) * L * 0.9, w = (o.kind === 'isopod' ? 0.5 : 0.22) * L * (1 - Math.abs(t - 0.4) * 0.6);
      P.push(part(box(w, 0.16 * L * (o.kind === 'amphipod' ? 1.6 : 1), L * 0.13), { col: o.col, mask: o.mask ?? [0, 0, 0], pos: [0, (o.kind === 'amphipod' ? Math.sin(t * 3) * 0.12 * L : 0), z], rot: [o.kind === 'amphipod' ? (t - 0.5) * 0.8 : 0, 0, 0] }));
      for (const s of [-1, 1]) P.push(part(box(0.02 * L, 0.14 * L, 0.02 * L), { col: o.col, pos: [s * w * 0.45, -0.12 * L, z], rot: [0, 0, s * 0.5] }));
    }
    for (const s of [-1, 1]) {
      P.push(part(box(0.015 * L, 0.015 * L, 0.35 * L), { col: o.col, pos: [s * 0.08 * L, 0.04 * L, 0.6 * L], rot: [0, s * 0.3, 0] }));
      P.push(part(ball(0.05 * L, 4, 3), { col: '#1a1a1a', mask: [0, 0, 0.6], pos: [s * 0.14 * L, 0.04 * L, 0.42 * L] }));
    }
  } else if (o.kind === 'crab') {
    P.push(part(ball(0.32 * L, 7, 4), { col: o.col, scl: [1.1, 0.5, 1] }));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) P.push(part(box(0.5 * L, 0.04 * L, 0.04 * L), { col: o.col, pos: [s * 0.45 * L, -0.08 * L, (i - 1) * 0.15 * L], rot: [0, (i - 1) * 0.3 * s, -s * 0.4] }));
      // Hairy arms (the yeti crab farms bacteria in its bristles).
      P.push(part(box(0.12 * L, 0.12 * L, 0.6 * L), { col: o.fur ?? o.col, mask: [0, 0.6, 0], pos: [s * 0.28 * L, 0, 0.45 * L], rot: [0, -s * 0.4, 0] }));
    }
  } else if (o.kind === 'snail') {
    P.push(part(new THREE.ConeGeometry(0.35 * L, 0.6 * L, 7), { col: o.shell ?? o.col, mask: [0, 1, 0.2], pos: [0, 0.2 * L, -0.05 * L], rot: [-0.9, 0, 0] }));
    P.push(part(ball(0.3 * L, 6, 4), { col: o.col, mask: [0, 0.8, 0.3], scl: [1, 0.5, 1.5], pos: [0, -0.05 * L, 0.1 * L] }));
  }
  return merge(P);
}

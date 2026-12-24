// The ravine: the dive goes down beside a canyon wall that steps down in
// ledges, one for each depth band, so on the way down you pass each level of
// the sea in turn: the sunlit shelf, the sponge slope, the coral ledge, the
// sea pen meadow, the sea lily benches, the abyssal plain.
//
// Looking out across the canyon you see the ledge you're level with as a
// floor stretching away, its own animals and growth on it, and the next
// cliff rising at its back. As the sphere nears each ledge it drifts out over
// it and past its edge (the ship creeps along the canyon to keep the sphere
// off the wall), then sinks down the next cliff face.
//
// Local frame: +x points out across the ledges, z runs along the canyon, the
// sphere hangs at x = subX(depth), z = 0. Canyon sites also have a near wall
// behind the sphere; slope sites (the abyssal plains) only the stepped side.
//
// The cliffs are thousands of metres tall, so they're built in bands round
// the camera's depth and rebuilt as it moves; the ledges are built once.

import * as THREE from './vendor/three.module.js';
import { makeMat, part, merge } from './shaders.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s >>>= 0) / 4294967296));
}
function hash(x, z, s) {
  const h = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The ledges, shallow to deep. floor: two sand/mud colours; rock: the cliff
// below it, banded between two.
const LEDGES = [
  { d: 105, kind: 'shelf', name: 'The shelf edge', note: 'sand, sponges and sea fans: the last of the sun', floor: ['#c9b48c', '#a8916c'], rock: ['#bdad9b', '#857c6f'] },
  { d: 430, kind: 'sponge', name: 'The sponge slope', note: 'glass sponges, like lanterns', floor: ['#8a7a62', '#6c604e'], rock: ['#8e8578', '#605953'] },
  { d: 880, kind: 'coral', name: 'The coral ledge', note: 'a cold-water reef, white and bubblegum pink', floor: ['#7a6c58', '#5d5244'], rock: ['#78726c', '#504a47'] },
  { d: 1650, kind: 'seapen', name: 'The sea pen meadow', note: 'sea pens that glow when touched by the dark', floor: ['#6e6452', '#52493c'], rock: ['#69635d', '#413e3a'] },
  { d: 2750, kind: 'crinoid', name: 'The sea lily bench', note: 'crinoids on long stalks, combing the current', floor: ['#9a9282', '#78725f'], rock: ['#605d59', '#3a3937'] },
  { d: 4150, kind: 'nodule', name: 'The abyssal bench', note: 'manganese nodules and glassy silence', floor: ['#a49d8c', '#7f7a6c'], rock: ['#595653', '#343331'] },
  { d: 6300, kind: 'crinoid', name: 'The deep bench', note: 'sea lilies again, three times as old', floor: ['#a8a294', '#86806f'], rock: ['#53504d', '#2e2c2b'] },
  { d: 8700, kind: 'bare', name: 'The hadal step', note: 'bare ooze, amphipod tracks', floor: ['#b0aa9c', '#8e8878'], rock: ['#4d4a4a', '#282626'] },
];
const GAP = 14;        // how far the sphere hangs from the cliff below it
const ZW = 200;        // the cliffs reach this far either way along the canyon
const WIN = 170;       // the cliffs are built this far above and below the camera
const CH = 40;         // in bands this tall

export class Ravine {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.statics = new THREE.Group();
    this.group.add(this.statics);
    this.chunks = new Map();
    this.mat = makeMat({ terrain: 1 });
    this.on = false;
  }

  // site, seed; tip: where the sheave is with the A-frame out (world).
  build(site, seed, tip) {
    for (const c of [...this.statics.children]) { this.statics.remove(c); c.geometry?.dispose(); c.material?.dispose?.(); }
    this.clearChunks();
    const R = rng(seed * 4241 + 17);
    this.site = site;
    this.depth = site.depth;
    this.kind = site.id === 'whalefall' || site.id === 'plain' || site.id === 'shelf' ? 'slope' : 'canyon';
    this.seed = seed;
    // Which ledges: all those comfortably above the bottom. The shallow
    // shelf site gets a single sunlit drop-off of its own.
    let L = site.depth < 400
      ? [{ ...LEDGES[0], d: 80, name: 'The drop-off', note: 'sand, sponges and sea fans in the sun' }]
      : LEDGES.filter(l => l.d < site.depth - 170).map(l => ({ ...l, d: l.kind === 'shelf' ? l.d : Math.round(l.d * (0.92 + R() * 0.16)) }));
    this.on = L.length > 0;
    this.ledges = L;
    this.rockCols = L.map(l => [new THREE.Color(l.rock[0]), new THREE.Color(l.rock[1])]);
    if (!this.on) { this.group.visible = false; return; }
    const N = L.length - 1;
    // Cliff positions: the deepest a little way off the sphere at the
    // bottom, each one up set back by the width of the ledge in front of it.
    for (let k = N; k >= 0; k--) {
      const l = L[k];
      l.x = k === N ? GAP + 2 + R() * 4 : L[k + 1].x + L[k + 1].w;
      l.w = k === 0 ? 320 : (l.d < 1000 ? 36 + R() * 20 : 26 + R() * 14);
    }
    this.theta = R() * Math.PI * 2;
    this.cos = Math.cos(this.theta); this.sin = Math.sin(this.theta);
    this.s0 = this.subX(0);
    // Origin: so that the sphere at the surface is under the sheave.
    this.ox = tip.x - this.cos * this.s0;
    this.oz = tip.z + this.sin * this.s0;
    this.group.position.set(this.ox, 0, this.oz);
    this.group.rotation.set(0, this.theta, 0);
    this.group.updateMatrixWorld(true);
    this.group.visible = true;
    for (let k = 0; k <= N; k++) this.buildLedge(k, rng(seed * 131 + k * 7));
    if (this.kind === 'canyon') this.buildNearShelf();
  }

  // ---------------------------------------------------------------- shape
  // Where the sphere hangs (local x) at a depth: GAP off the cliff below,
  // drifting out over each ledge and past its edge on the way down to it.
  subX(depth) {
    const L = this.ledges;
    let k = -1;
    while (k + 1 < L.length && depth >= L[k + 1].d) k++;
    const at = i => L[Math.max(0, i)].x - GAP;
    let x = at(k);
    if (k + 1 < L.length) {
      const top = k < 0 ? 0 : L[k].d, D = L[k + 1].d, S = Math.min(50, (D - top) * 0.5);
      x += (at(k + 1) - x) * smooth(D - S, D - 3, depth);
    }
    return x;
  }

  // The sphere's offset from under the sheave (world x, z) at a depth.
  drift(depth, out) {
    if (!this.on) return out.set(0, 0, 0);
    const d = this.subX(depth) - this.s0;
    return out.set(this.cos * d, 0, -this.sin * d);
  }

  toLocal(x, z) {
    const dx = x - this.ox, dz = z - this.oz;
    return [dx * this.cos - dz * this.sin, dx * this.sin + dz * this.cos];
  }
  toWorld(lx, lz, out) {
    return out.set(this.ox + lx * this.cos + lz * this.sin, out.y, this.oz - lx * this.sin + lz * this.cos);
  }

  // The rough face of a cliff: wandering in and out, with strata.
  rough(y, z, s) {
    return (vnoise(y * 0.035, z * 0.03, s) - 0.5) * 7 + (vnoise(y * 0.15, z * 0.14, s + 1) - 0.5) * 3.5 + (vnoise(y * 0.5, z * 0.45, s + 3) - 0.5) * 1.2 + Math.sin(y * 0.9 + vnoise(y * 0.02, z * 0.05, s + 2) * 5) * 0.5;
  }
  openX(k, y, z) { return this.ledges[k].x + this.rough(y, z, this.seed + k * 3); }
  // The near wall, behind the sphere: wide near the top, closing in.
  nearOff(depth) { return 15 + 40 * (1 - smooth(this.ledges[0].d, this.ledges[0].d + 700, depth)); }
  nearX(y, z) { const d = -y; return this.subX(d) - this.nearOff(d) + this.rough(y, z, this.seed + 40); }

  // Which cliff faces the canyon at a depth (index), or -1 above the top.
  cliffAt(depth) {
    let k = -1;
    while (k + 1 < this.ledges.length && depth >= this.ledges[k + 1].d) k++;
    return k;
  }

  // The floor height of the ledge under local x (world y), or -Infinity
  // over the canyon itself.
  ledgeAt(lx) {
    const L = this.ledges;
    for (let k = L.length - 1; k >= 0; k--) if (lx >= L[k].x - 1 && (k === 0 || lx < L[k - 1].x)) return k;
    return -1;
  }
  floorY(k, lx, lz) {
    const l = this.ledges[k];
    return -l.d + (vnoise(lx * 0.06, lz * 0.06, this.seed + k) - 0.5) * 1.4 * Math.min(1, Math.max(0, (lx - l.x + 4) / 8));
  }
  topAt(x, z) {
    if (!this.on) return -Infinity;
    const [lx, lz] = this.toLocal(x, z);
    const k = this.ledgeAt(lx);
    if (k >= 0) return this.floorY(k, lx, lz);
    if (this.kind === 'canyon' && lx < this.nearX(-this.ledges[0].d - 1, lz)) return -this.ledges[0].d;
    return -Infinity;
  }

  // Keep a point (world) out of the rock, r metres off it: out to the
  // canyon side, or up onto the ledge if that's nearer.
  keepOut(p, r) {
    if (!this.on) return p;
    let [lx, lz] = this.toLocal(p.x, p.z);
    const depth = -p.y, k = this.cliffAt(depth);
    // Over a ledge, below its floor: lift or push out.
    const lk = this.ledgeAt(lx);
    if (lk >= 0) {
      const fy = this.floorY(lk, lx, lz);
      if (p.y < fy + r) {
        const ox = k >= 0 ? this.openX(k, p.y, lz) - r : -Infinity;
        // (Out past the cliff, under the ledge's lip, it's open water.)
        if (ox === -Infinity || fy + r - p.y < lx - ox) p.y = fy + r;
        else if (lx > ox) lx = ox;
      }
    } else if (k >= 0) {
      const ox = this.openX(k, p.y, lz) - r;
      if (lx > ox) lx = ox;
    }
    if (this.kind === 'canyon') {
      if (k >= 0) { const nx = this.nearX(p.y, lz) + r; if (lx < nx) lx = nx; }
      else if (lx < this.nearX(-this.ledges[0].d - 1, lz)) p.y = Math.max(p.y, -this.ledges[0].d + r);
    }
    const y = p.y;
    this.toWorld(lx, lz, p);
    p.y = y;
    return p;
  }

  // The ledge within `range` metres of a depth, or -1.
  ledgeNear(depth, range = 45) {
    if (!this.on) return -1;
    let best = -1, bd = range;
    for (const [k, l] of this.ledges.entries()) { const d = Math.abs(l.d - depth); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  // A spot on ledge k, near the sphere along the canyon.
  spotOn(k, eye, out) {
    const l = this.ledges[k], [, ez] = this.toLocal(eye.x, eye.z);
    const lz = ez + (Math.random() - 0.5) * 36, lx = this.edgeX(k, lz) + 4.5 + Math.random() * Math.max(2, Math.min(24, l.w - 9));
    this.toWorld(lx, lz, out);
    out.y = this.floorY(k, lx, lz) + 0.2;
    return out;
  }
  // Keep a crawler on its ledge.
  clampLedge(p, k) {
    const l = this.ledges[k];
    let [lx, lz] = this.toLocal(p.x, p.z);
    lx = Math.max(this.edgeX(k, lz) + 4, k > 0 ? Math.min(lx, this.ledges[k - 1].x - 2) : lx);
    const y = p.y;
    this.toWorld(lx, lz, p); p.y = y;
  }
  // For the sonar: where the canyon walls are round a point (world), level
  // with it, as world points with their distance. n bearings out to range.
  sonarWalls(eye, range, n = 90) {
    const out = [];
    if (!this.on) return out;
    const [lx, lz] = this.toLocal(eye.x, eye.z), depth = -eye.y, k = this.cliffAt(depth);
    if (k < 0) return out;
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      const ux = cx * this.cos - cz * this.sin, uz = cx * this.sin + cz * this.cos;
      let t = Infinity;
      for (const side of this.kind === 'canyon' ? [1, -1] : [1]) {
        if (ux * side < 0.05) continue;
        // Two goes, so the rough face along the canyon is followed.
        let tt = side > 0 ? (this.openX(k, eye.y, lz) - lx) / ux : (this.nearX(eye.y, lz) - lx) / ux;
        for (let j = 0; j < 2; j++) tt = side > 0 ? (this.openX(k, eye.y, lz + uz * tt) - lx) / ux : (this.nearX(eye.y, lz + uz * tt) - lx) / ux;
        if (tt > 0) t = Math.min(t, tt);
      }
      if (t < range) { this.toWorld(lx + ux * t, lz + uz * t, p); out.push({ x: p.x, z: p.z, d: t }); }
    }
    return out;
  }

  // Clear canyon floor at the bottom (local), for the seabed's own things.
  clearAtBottom(lx, lz) {
    if (!this.on) return true;
    const N = this.ledges.length - 1, y = -this.depth;
    if (lx > this.openX(N, y, lz) - 3) return false;
    return this.kind !== 'canyon' || lx > this.nearX(y, lz) + 3;
  }

  // ---------------------------------------------------------------- ledges
  buildLedge(k, R) {
    const l = this.ledges[k];
    const far = k === 0 ? l.x + l.w : this.ledges[k - 1].x + 3;
    const geo = this.shelf(l.d, z => this.openX(k, -l.d, z), (y, z) => this.openX(k, y, z), 1, far,
      (x, z) => this.floorY(k, x, z) + l.d, l.floor, this.rockCols[k], this.seed + 9 + k);
    const floor = new THREE.Mesh(geo, this.mat);
    floor.position.y = -l.d;
    floor.userData.d = l.d;
    this.statics.add(floor);
    this.dress(k, R, l.x + 3, Math.min(far - 2, l.x + 60));
  }

  // Where a ledge's edge is (local x at the cliff top), along the canyon.
  edgeX(k, z) { return this.openX(k, -this.ledges[k].d, z); }

  // A ledge's top: flat ground running back from a rounded rock edge that
  // curls over and down into the cliff face, so it reads as the top of a
  // block of rock and not a sheet. Built round y = 0 (the ledge's depth).
  //   edge(z): the cliff top's x; face(y, z): the face's x lower down;
  //   sign: +1 the ground runs to +x from the edge, -1 to -x; far: its end;
  //   h(x, z): ground height.
  shelf(D, edge, face, sign, far, h, floorCols, rockCols, seed) {
    // Columns: tight round the edge (the curl), wider over the ground.
    const lip = [-9, -6, -3.5, -2, -1, -0.4, 0, 0.5, 1.1, 1.8, 2.6, 3.5, 5, 7];
    const nz = 110, Z = new Float32Array(nz + 1);
    for (let j = 0; j <= nz; j++) Z[j] = -ZW * 1.1 + ZW * 2.2 * j / nz;
    const R = 3.2;    // radius of the curl
    const rows = [], nG = Math.max(1, Math.ceil((Math.abs(far - edge(0)) - 7) / 3.5));
    for (let j = 0; j <= nz; j++) {
      const z = Z[j], e = edge(z), span = Math.max(1, Math.abs(far - e) - 7);
      const cols = [...lip, ...Array.from({ length: nG }, (_, i) => 7 + span * (i + 1) / nG)];
      const pts = [];
      for (const u of cols) {
        let x, y, rock;
        if (u >= R) { x = e + sign * u; y = h(x, z); rock = u < R + 1.2; }
        else if (u >= 0) {
          // The curl: a quarter circle from flat to straight down.
          const a = Math.acos(Math.min(1, (R - u) / R));
          x = e + sign * u; y = h(e + sign * R, z) - (R - R * Math.sin(a)); rock = true;
        } else {
          // Down the face a little way, so the seam with the cliff is hidden.
          y = h(e + sign * R, z) - R + u * 1.4;
          x = face(y - D, z) - sign * 0.3; rock = true;
        }
        pts.push([x, y, z, rock]);
      }
      rows.push(pts);
    }
    const pos = [], col = [];
    const c1 = new THREE.Color(floorCols[0]), c2 = new THREE.Color(floorCols[1]), cA = rockCols[0], cB = rockCols[1], c = new THREE.Color();
    const put = q => {
      pos.push(q[0], q[1], q[2]);
      if (q[3]) c.copy(cA).lerp(cB, 0.5 + 0.5 * Math.sin(q[1] * 0.9 + q[2] * 0.05));
      else c.copy(c1).lerp(c2, vnoise(q[0] * 0.08, q[2] * 0.08, seed));
      col.push(c.r, c.g, c.b);
    };
    // Faces up (or out of the cliff) whichever way the ground runs.
    for (let j = 0; j < nz; j++) {
      const A = rows[j], B = rows[j + 1], n = Math.min(A.length, B.length);
      for (let i = 0; i < n - 1; i++) {
        const a = A[i], b = A[i + 1], cc = B[i], d = B[i + 1];
        if (sign > 0) { put(a); put(cc); put(b); put(b); put(cc); put(d); }
        else { put(a); put(b); put(cc); put(b); put(d); put(cc); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
    g.computeVertexNormals();
    return g;
  }

  // What grows on each ledge. Built round y = 0 and moved down to it.
  dress(k, R, xa, xb) {
    const l = this.ledges[k], geos = [], glows = [];
    const spot = () => {
      const z = (R() - 0.5) * 130, x = Math.max(xa + R() * (xb - xa), this.edgeX(k, z) + 4.5);
      return [x, this.floorY(k, x, z) + l.d, z];
    };
    const rock = (n, cols) => {
      for (let i = 0; i < n; i++) {
        const [x, y, z] = spot(), s = 0.4 + R() ** 2 * 3.5;
        geos.push(part(new THREE.IcosahedronGeometry(1, 0), { col: cols[i % cols.length], pos: [x, y + s * 0.25, z], rot: [R() * 3, R() * 3, R() * 3], scl: [s, s * (0.5 + R() * 0.5), s * (0.7 + R() * 0.6)] }));
      }
    };
    const kind = l.kind;
    if (kind === 'shelf') {
      rock(30, ['#6a645a', '#7e766a', '#5a564e']);
      for (let i = 0; i < 26; i++) {
        const [x, y, z] = spot(), r = 0.25 + R() * 0.4, h = 0.5 + R() * 1.1;
        geos.push(part(new THREE.CylinderGeometry(r, r * 0.8, h, 8, 1, true), { col: R() < 0.5 ? '#d98a3a' : '#c9b040', mask: [0, 0.3, 0], pos: [x, y + h / 2, z] }));
      }
      for (let i = 0; i < 18; i++) {
        const [x, y, z] = spot(), s = 0.8 + R() * 1.4;
        geos.push(part(new THREE.CircleGeometry(0.7, 7, 0, Math.PI), { col: R() < 0.5 ? '#a0408c' : '#d0604a', mask: [0, 0.5, 0], pos: [x, y, z], rot: [0, R() * 3, 0], scl: [s, s * 1.2, s] }));
      }
    } else if (kind === 'sponge') {
      rock(18, ['#4e4a44', '#5e5850']);
      for (let i = 0; i < 40; i++) {
        const [x, y, z] = spot(), h = 0.6 + R() * 1.4, r = 0.18 + R() * 0.25;
        geos.push(part(new THREE.CylinderGeometry(r * 1.6, r * 0.5, h, 9, 1, true), { col: '#ece6d6', mask: [0, 0.35, 0.5], pos: [x, y + h / 2, z], rot: [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3] }));
      }
    } else if (kind === 'coral') {
      rock(20, ['#4a4642', '#3c3936']);
      // Reef-building coral: white bushes of short branches.
      for (let i = 0; i < 34; i++) {
        const [x, y, z] = spot(), n = 10 + Math.floor(R() * 10), sz = 0.6 + R() * 0.9;
        for (let j = 0; j < n; j++) {
          const a = R() * Math.PI * 2, tilt = R() * 0.9, len = (0.3 + R() * 0.5) * sz;
          const px = x + Math.cos(a) * R() * sz * 0.5, pz = z + Math.sin(a) * R() * sz * 0.5;
          geos.push(part(new THREE.CylinderGeometry(0.035, 0.05, len, 4), { col: j % 5 ? '#f4efe4' : '#f0d8c0', mask: [0, 0.3, 0], pos: [px + Math.cos(a) * Math.sin(tilt) * len * 0.5, y + R() * sz * 0.6 + len * 0.5, pz + Math.sin(a) * Math.sin(tilt) * len * 0.5], rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt] }));
        }
      }
      // Bubblegum coral: pink trees, fan-shaped.
      for (let i = 0; i < 9; i++) {
        const [x, y, z] = spot(), h = 1.4 + R() * 1.6, yaw = R() * 3;
        geos.push(part(new THREE.CylinderGeometry(0.06, 0.12, h, 5), { col: '#c84060', pos: [x, y + h / 2, z] }));
        for (let j = 0; j < 9; j++) {
          const t = 0.3 + R() * 0.7, a = (R() - 0.5) * 2.2, len = 0.4 + R() * 0.8;
          geos.push(part(new THREE.CylinderGeometry(0.03, 0.05, len, 4), { col: '#e05870', mask: [0, 0.4, 0], pos: [x + Math.sin(a) * len * 0.5 * Math.cos(yaw), y + h * t + Math.cos(a) * len * 0.5, z + Math.sin(a) * len * 0.5 * Math.sin(yaw)], rot: [Math.sin(yaw) * a, 0, -Math.cos(yaw) * a] }));
          geos.push(part(new THREE.IcosahedronGeometry(0.09, 0), { col: '#ff7890', pos: [x + Math.sin(a) * len * Math.cos(yaw), y + h * t + Math.cos(a) * len, z + Math.sin(a) * len * Math.sin(yaw)] }));
        }
      }
    } else if (kind === 'seapen') {
      rock(8, ['#3e3a36']);
      // A meadow of sea pens: they glow when the lamps are off.
      for (let i = 0; i < 90; i++) {
        const [x, y, z] = spot(), h = 0.4 + R() * 0.9, yaw = R() * 3;
        geos.push(part(new THREE.CylinderGeometry(0.015, 0.025, h * 0.5, 4), { col: '#d8b080', pos: [x, y + h * 0.25, z] }));
        glows.push(part(new THREE.BoxGeometry(0.16, h * 0.6, 0.02), { col: '#f0a860', mask: [1, 0.3, 0], pos: [x, y + h * 0.7, z], rot: [0, yaw, (R() - 0.5) * 0.3] }));
      }
      // Bamboo coral: tall white whips with dark joints, glowing blue.
      for (let i = 0; i < 7; i++) {
        const [x, y, z] = spot(), h = 1.6 + R() * 1.8;
        for (let j = 0; j < 6; j++) glows.push(part(new THREE.CylinderGeometry(0.03, 0.035, h / 6 * 0.85, 4), { col: '#e8e4dc', mask: [0.8, 0.2, 0], pos: [x + Math.sin(j * 0.5) * 0.05 * j, y + (j + 0.5) * h / 6, z] }));
      }
    } else if (kind === 'crinoid') {
      rock(14, ['#3a3836', '#4a4642']);
      // Sea lilies: a stalk, a cup, five feathery arms opening upward.
      for (let i = 0; i < 44; i++) {
        const [x, y, z] = spot(), h = 0.6 + R() * 1.0, col = R() < 0.6 ? '#e8d070' : '#c870b0';
        geos.push(part(new THREE.CylinderGeometry(0.015, 0.02, h, 4), { col: '#d8d0b8', pos: [x, y + h / 2, z] }));
        for (let j = 0; j < 5; j++) {
          const a = j / 5 * Math.PI * 2 + R() * 0.4;
          geos.push(part(new THREE.BoxGeometry(0.03, 0.34, 0.01), { col, mask: [0, 0.45, 0], pos: [x + Math.cos(a) * 0.12, y + h + 0.14, z + Math.sin(a) * 0.12], rot: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7] }));
        }
      }
      for (let i = 0; i < 6; i++) {
        const [x, y, z] = spot(), h = 0.5 + R() * 0.6;
        geos.push(part(new THREE.CylinderGeometry(0.22, 0.08, h, 8, 1, true), { col: '#ece6d6', mask: [0, 0.3, 0.4], pos: [x, y + h / 2, z] }));
      }
    } else if (kind === 'nodule') {
      rock(6, ['#2e2c2a']);
      for (let i = 0; i < 280; i++) {
        const [x, y, z] = spot(), s = 0.08 + R() * 0.18;
        geos.push(part(new THREE.IcosahedronGeometry(1, 0), { col: '#1c1a18', pos: [x, y + s * 0.3, z], scl: [s, s * 0.6, s] }));
      }
      // Xenophyophores: giant single cells, pale lumpy balls.
      for (let i = 0; i < 12; i++) {
        const [x, y, z] = spot(), s = 0.1 + R() * 0.12;
        geos.push(part(new THREE.DodecahedronGeometry(1, 0), { col: '#d8d0bc', mask: [0, 0.2, 0], pos: [x, y + s * 0.6, z], rot: [R() * 3, R() * 3, 0], scl: [s, s * 0.8, s] }));
      }
    } else {
      rock(10, ['#2c2a28', '#3a3836']);
    }
    if (geos.length) {
      const m = new THREE.Mesh(merge(geos), makeMat({ terrain: 0.6, fluorCol: kind === 'coral' ? '#ff8060' : kind === 'shelf' ? '#ffb040' : kind === 'sponge' ? '#80e0ff' : '#ffd060' }));
      m.position.y = -l.d; m.userData.d = l.d;
      this.statics.add(m);
    }
    if (glows.length) {
      const m = new THREE.Mesh(merge(glows), makeMat({ glow: 1, glowCol: '#3ac8ff', wave: 1, waveK: 0.6, fluorCol: '#ffa040' }));
      m.position.y = -l.d; m.userData.d = l.d;
      this.statics.add(m);
    }
  }

  // Canyons: the shelf goes on behind the sphere too, at the top.
  buildNearShelf() {
    const l = this.ledges[0], y0 = -l.d - 1;
    const geo = this.shelf(l.d, z => this.nearX(y0, z), (y, z) => this.nearX(y, z), -1, this.nearX(y0, 0) - 320,
      (x, z) => (vnoise(x * 0.06, z * 0.06, this.seed + 77) - 0.5) * 1.4, l.floor, this.rockCols[0], this.seed + 78);
    const m = new THREE.Mesh(geo, this.mat);
    m.position.y = -l.d; m.userData.d = l.d;
    this.statics.add(m);
  }

  // ---------------------------------------------------------------- cliffs
  // The cliff faces come in 40 m bands round the camera's depth, built a
  // couple at a time as it moves and dropped once they're well out of reach.
  clearChunks() {
    for (const m of this.chunks.values()) { this.group.remove(m); m.geometry.dispose(); }
    this.chunks.clear();
  }
  buildChunk(c) {
    const top = -c * CH, bot = -(c + 1) * CH, L = this.ledges, N = L.length - 1, parts = [];
    for (let k = 0; k <= N; k++) {
      const yTop = -L[k].d, yBot = k < N ? -L[k + 1].d - 3 : -this.depth - 25;
      const a = Math.min(top, yTop), b = Math.max(bot, yBot);
      if (a > b) parts.push(this.face(a, b, top, (y, z) => this.openX(k, y, z), -1, k));
    }
    if (this.kind === 'canyon') {
      const a = Math.min(top, -L[0].d), b = Math.max(bot, -this.depth - 25);
      if (a > b) parts.push(this.face(a, b, top, (y, z) => this.nearX(y, z), 1, -1));
    }
    const m = new THREE.Mesh(parts.length ? merge(parts) : new THREE.BufferGeometry(), this.mat);
    m.position.y = top;
    m.visible = parts.length > 0;
    this.group.add(m);
    this.chunks.set(c, m);
  }

  // A grid face x = fx(y, z) from y = a down to b, facing -x (dir -1) or +x.
  // k: the ledge whose rock it is (-1: whichever is nearest in depth).
  face(a, b, cy, fx, dir, k) {
    const rows = Math.max(1, Math.ceil((a - b) / 2.5)), cols = Math.ceil(ZW * 2 / 4), C = cols + 1;
    const X = new Float32Array((rows + 1) * C), Y = new Float32Array(rows + 1), Z = new Float32Array(C);
    const R = new Float32Array((rows + 1) * C), Gc = new Float32Array((rows + 1) * C), B = new Float32Array((rows + 1) * C);
    for (let i = 0; i <= rows; i++) Y[i] = a - (a - b) * i / rows;
    for (let j = 0; j <= cols; j++) Z[j] = -ZW + ZW * 2 * j / cols;
    for (let i = 0; i <= rows; i++) {
      const y = Y[i], [cA, cB] = this.rockCols[k >= 0 ? k : Math.max(0, this.cliffAt(-y))];
      for (let j = 0; j <= cols; j++) {
        const z = Z[j], q = i * C + j;
        X[q] = fx(y, z);
        // Banded rock, the bands tilting a little.
        const band = 0.5 + 0.5 * Math.sin(y * 0.45 + z * 0.02 + vnoise(y * 0.05, z * 0.04, this.seed + 5) * 4);
        const t = band * 0.8 + vnoise(y * 0.2, z * 0.2, this.seed + 6) * 0.2;
        R[q] = cA.r + (cB.r - cA.r) * t; Gc[q] = cA.g + (cB.g - cA.g) * t; B[q] = cA.b + (cB.b - cA.b) * t;
      }
    }
    const n = rows * cols * 6, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0;
    const put = (i, j) => {
      const q = i * C + j;
      pos[o] = X[q]; pos[o + 1] = Y[i] - cy; pos[o + 2] = Z[j];
      col[o] = R[q]; col[o + 1] = Gc[q]; col[o + 2] = B[q];
      o += 3;
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      // (i, j) is the upper corner; i + 1 is lower down.
      if (dir > 0) { put(i, j); put(i, j + 1); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1); put(i + 1, j); }
      else { put(i, j); put(i + 1, j); put(i, j + 1); put(i, j + 1); put(i + 1, j); put(i + 1, j + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.computeVertexNormals();
    return g;
  }

  update(camY) {
    if (!this.on) return;
    this.group.visible = camY < 1;
    if (!this.group.visible) return;
    // Which bands should be there: nearest first; a big jump builds the
    // ones right round the camera at once.
    const c0 = Math.floor(-camY / CH), span = Math.ceil(WIN / CH);
    for (const [c, m] of this.chunks) if (Math.abs(c - c0) > span + 1) { this.group.remove(m); m.geometry.dispose(); this.chunks.delete(c); }
    let built = 0;
    for (let r = 0; r <= span; r++) {
      for (const c of r ? [c0 + r, c0 - r] : [c0]) {
        if (c < 0 || this.chunks.has(c) || c * CH > this.depth + 30) continue;
        if (r > 1 && built >= 2) continue;
        this.buildChunk(c);
        built++;
      }
    }
    for (const m of this.statics.children) m.visible = Math.abs(camY + m.userData.d) < 450;
  }

}

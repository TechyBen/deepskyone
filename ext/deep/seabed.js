// The seabed at the dive site: a patch of sea floor under the sphere, with
// what lives and lies on it. Built when a dive starts; it only shows once
// you're near the bottom.
//
//   sand / mud / ooze / basalt   the floor's colour and roughness
//   rocks      boulders and outcrops
//   wall       a cliff rising out of sight (canyons and trenches)
//   vents      black smoker chimneys, hot (IR shows it), shimmering plumes,
//              tube worms with red plumes, white bacterial mats
//   whalefall  a whale skeleton, its bones furred orange
//   nodules    manganese nodules scattered over the ooze

import * as THREE from './vendor/three.module.js';
import { makeMat, part, merge, paint } from './shaders.js';
import { Ravine } from './ravine.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s >>>= 0) / 4294967296));
}
function hash(x, z, s) {
  const h = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
export function vnoise(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

const FLOORS = {
  sand: { col: '#c9b48c', col2: '#a8916c', rough: 0.6, ripple: 1 },
  mud: { col: '#7a6c58', col2: '#5d5244', rough: 1.4, ripple: 0 },
  ooze: { col: '#a49d8c', col2: '#7f7a6c', rough: 0.8, ripple: 0 },
  basalt: { col: '#3a3a40', col2: '#232328', rough: 3.2, ripple: 0 },
};

export class Seabed {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.vents = [];    // { pos, heat } for plumes, music and IR
    this.depth = 1e9;
    this.mats = [];
    this.ravine = new Ravine(scene);
    this.ox = 0; this.oz = 0; this.cos = 1; this.sin = 0;
  }

  // World x, z to the seabed's own frame (it shares the ravine's).
  local(x, z) {
    const dx = x - this.ox, dz = z - this.oz;
    return [dx * this.cos - dz * this.sin, dx * this.sin + dz * this.cos];
  }
  // The floor and anything standing on it: the canyon bottom or a ledge.
  heightAt(x, z) {
    const [lx, lz] = this.local(x, z);
    return Math.max(this.localHeight(lx, lz), this.ravine.topAt(x, z));
  }
  // The canyon bottom only.
  bottomAt(x, z) {
    const [lx, lz] = this.local(x, z);
    return this.localHeight(lx, lz);
  }
  // Keep a point r metres clear of the rock and the floor.
  keepOut(p, r) {
    this.ravine.keepOut(p, r);
    p.y = Math.max(p.y, this.bottomAt(p.x, p.z) + r);
    return p;
  }

  // Height of the floor (world y) at local x, z.
  localHeight(x, z) {
    const f = this.floor, s = this.seed;
    let h = (vnoise(x * 0.02, z * 0.02, s) - 0.5) * 8 * f.rough + (vnoise(x * 0.09, z * 0.09, s + 1) - 0.5) * 1.6 * f.rough;
    if (f.ripple) h += Math.sin(x * 0.9 + vnoise(x * 0.05, z * 0.05, s + 2) * 6) * 0.12;
    if (this.wall) {
      const d = x * this.wall.x + z * this.wall.z - this.wall.at;
      h += THREE.MathUtils.smoothstep(d, 0, 60) * 260 + Math.max(0, d) * 0.5 * (vnoise(x * 0.04, z * 0.04, s + 3) + 0.5);
    }
    return -this.depth + h;
  }

  // tip: the sheave with the A-frame out (world), for the ravine.
  build(site, seed = 1, tip = new THREE.Vector3()) {
    for (const c of [...this.group.children]) { this.group.remove(c); c.geometry?.dispose(); }
    this.vents = [];
    this.depth = site.depth;
    this.seed = seed;
    this.site = site;
    this.floor = FLOORS[site.floor] || FLOORS.ooze;
    const R = rng(seed * 7919 + 3);
    const has = f => site.features.includes(f);
    // The canyon wall and its ledges; the seabed shares its frame, so the
    // canyon bottom is under where the sphere ends up.
    this.ravine.build(site, seed, tip);
    const rv = this.ravine;
    if (rv.on) { this.ox = rv.ox; this.oz = rv.oz; this.cos = rv.cos; this.sin = rv.sin; this.group.position.set(rv.ox, 0, rv.oz); this.group.rotation.set(0, rv.theta, 0); }
    else { this.ox = this.oz = 0; this.cos = 1; this.sin = 0; this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0); }
    this.group.updateMatrixWorld(true);
    this.wall = !rv.on && has('wall') ? (() => { const a = R() * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a), at: 35 + R() * 20 }; })() : null;

    // The floor: a grid, coloured in patches.
    const S = 420, N = 110;
    const g = new THREE.PlaneGeometry(S, S, N, N);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.localHeight(p.getX(i), p.getZ(i)) + this.depth);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const fp = flat.attributes.position, col = new Float32Array(fp.count * 3), mask = new Float32Array(fp.count * 3);
    const c1 = new THREE.Color(this.floor.col), c2 = new THREE.Color(this.floor.col2), c = new THREE.Color();
    const mat = new THREE.Color('#e9e4c8'), mat2 = new THREE.Color('#d9b84a');
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i), z = fp.getZ(i);
      c.copy(c1).lerp(c2, vnoise(x * 0.07, z * 0.07, seed + 5));
      if (this.wall && fp.getY(i) > 8) c.lerp(new THREE.Color('#4a4640'), 0.6);
      c.toArray(col, i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
    flat.setAttribute('mask', new THREE.BufferAttribute(mask, 3));
    flat.deleteAttribute('uv');
    const floorMesh = new THREE.Mesh(flat, makeMat({ side: THREE.FrontSide, terrain: 1 }));
    floorMesh.position.y = -this.depth;
    this.group.add(floorMesh);

    const at = (x, z) => new THREE.Vector3(x, this.localHeight(x, z), z);
    // Somewhere round the middle, on the open canyon floor.
    const near = () => {
      for (let t = 0; ; t++) {
        const a = R() * Math.PI * 2, r = 8 + R() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (t > 40 || rv.clearAtBottom(x, z)) return [x, z];
      }
    };
    const geos = [];

    if (has('rocks')) {
      for (let i = 0; i < 40; i++) {
        const [x, z] = near(), s = 0.5 + R() ** 2 * 5;
        const ico = new THREE.IcosahedronGeometry(1, 0);
        const q = at(x, z);
        geos.push(part(ico, { col: R() < 0.5 ? '#3c3a38' : '#55514a', pos: [q.x, q.y + s * 0.3, q.z], rot: [R() * 3, R() * 3, R() * 3], scl: [s, s * (0.5 + R() * 0.6), s * (0.7 + R() * 0.6)] }));
      }
    }
    if (has('nodules')) {
      for (let i = 0; i < 260; i++) {
        const [x, z] = near(), s = 0.08 + R() * 0.18, q = at(x, z);
        geos.push(part(new THREE.IcosahedronGeometry(1, 0), { col: '#1c1a18', pos: [q.x, q.y + s * 0.3, q.z], scl: [s, s * 0.6, s] }));
      }
    }
    // Bacterial mats round the vents are painted into the floor colours.
    if (has('vents')) {
      const chimneys = [];
      for (let v = 0; v < 4; v++) {
        const [x, z] = v === 0 ? (rv.on ? [3 + R() * 5, 6 + R() * 8] : [10 + R() * 6, -6 + R() * 12]) : near();
        const base = at(x, z), H = 6 + R() * 12;
        // The chimney: stacked, knobbly, narrowing.
        for (let k = 0; k < 6; k++) {
          const y0 = (k / 6) * H, r = (1.6 - k * 0.2) * (0.8 + R() * 0.4);
          chimneys.push(part(new THREE.CylinderGeometry(r * 0.75, r, H / 6 + 0.3, 7), { col: k > 3 ? '#26221e' : '#3a3026', pos: [base.x + (R() - 0.5) * 0.5, base.y + y0 + H / 12, base.z + (R() - 0.5) * 0.5] }));
        }
        this.vents.push({ pos: new THREE.Vector3(base.x, base.y + H, base.z), base, heat: 1 });
        // Tube worms: white tubes with red plumes, in clumps round the foot.
        const worms = [];
        for (let w = 0; w < 26; w++) {
          const a = R() * Math.PI * 2, r = 1.6 + R() * 2.8, h = 0.6 + R() * 1.6;
          const wx = base.x + Math.cos(a) * r, wz = base.z + Math.sin(a) * r, wy = this.localHeight(wx, wz) - base.y;
          worms.push(part(new THREE.CylinderGeometry(0.06, 0.08, h, 5), { col: '#e8e2d2', pos: [wx - base.x, wy + h / 2, wz - base.z] }));
          worms.push(part(new THREE.ConeGeometry(0.16, 0.4, 5), { col: '#d3202c', mask: [0, 0.4, 0], pos: [wx - base.x, wy + h + 0.15, wz - base.z], rot: [Math.PI, 0, 0] }));
        }
        const wm = new THREE.Mesh(merge(worms), makeMat({ anim: 4, amp: 0.05, rate: 0.8, fluorCol: '#ff5040', heat: 0.25 }));
        wm.position.copy(base);
        this.group.add(wm);
        // The mat: a pale disc.
        const disc = paint(new THREE.CircleGeometry(6 + R() * 3, 14).rotateX(-Math.PI / 2), R() < 0.5 ? mat.toArray() : mat2.toArray(), [0, 0.25, 0]);
        const dm = new THREE.Mesh(disc, makeMat({ fluorCol: '#f0e070', heat: 0.08 }));
        dm.position.set(base.x, base.y + 0.06, base.z);
        this.group.add(dm);
      }
      // The chimneys themselves are hot.
      const hot = makeMat({ heat: 0.9 });
      const chim = new THREE.Mesh(merge(chimneys), hot);
      this.group.add(chim);
    }
    if (has('whalefall')) {
      const bones = [];
      const cx = -12 + R() * 6, cz = 6 + R() * 6, len = 15, yaw = R() * Math.PI;
      const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)), side = new THREE.Vector3(-dir.z, 0, dir.x);
      for (let k = 0; k < 26; k++) {
        const t = k / 25, q = at(cx + dir.x * (t - 0.5) * len, cz + dir.z * (t - 0.5) * len);
        // Vertebrae along the spine.
        bones.push(part(new THREE.BoxGeometry(0.5, 0.4, 0.45), { col: '#e8dfc8', mask: [0, 0.3, 0], pos: [q.x, q.y + 0.6 + Math.sin(t * Math.PI) * 0.4, q.z], rot: [0, -yaw, 0] }));
        // Ribs: arcs either side, over the middle of the body.
        if (t > 0.25 && t < 0.7 && k % 2 === 0) {
          for (const s of [-1, 1]) {
            for (let j = 0; j < 6; j++) {
              const a = j / 5 * 1.5, r = 1.8 - Math.abs(t - 0.47) * 3;
              const bx = q.x + side.x * s * Math.sin(a) * r, bz = q.z + side.z * s * Math.sin(a) * r;
              bones.push(part(new THREE.BoxGeometry(0.16, 0.5, 0.16), { col: '#ddd2b6', mask: [0, 0.3, 0], pos: [bx, q.y + 0.6 + Math.cos(a) * r * 0.6, bz], rot: [0, -yaw, s * a] }));
            }
          }
        }
      }
      // The skull, a big wedge at one end.
      const hq = at(cx + dir.x * len * 0.62, cz + dir.z * len * 0.62);
      bones.push(part(new THREE.BoxGeometry(2.4, 1.2, 4), { col: '#e3d8bf', mask: [0, 0.3, 0], pos: [hq.x, hq.y + 0.6, hq.z], rot: [0.1, -yaw + Math.PI / 2, 0] }));
      const wf = new THREE.Mesh(merge(bones), makeMat({ fluorCol: '#ff9a40' }));
      this.group.add(wf);
      this.whale = new THREE.Vector3(cx, at(cx, cz).y + 1, cz);
    } else this.whale = null;
    if (geos.length) this.group.add(new THREE.Mesh(merge(geos), makeMat({ terrain: 1 })));
    // Vents and bones in world space, for the plumes and the animals.
    const M = this.group.matrixWorld;
    for (const v of this.vents) { v.pos.applyMatrix4(M); v.base.applyMatrix4(M); }
    if (this.whale) this.whale.applyMatrix4(M);
  }

  // Shows only near the bottom (it's far below anything else).
  update(camY) {
    this.group.visible = camY < -this.depth + 400;
    this.ravine.update(camY);
  }
}

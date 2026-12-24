// Points: marine snow round the camera, and pools of short-lived puffs
// (bubbles, spray, vent smoke).

import * as THREE from './vendor/three.module.js';
import { makePointsMat } from './shaders.js';

// Marine snow: flecks in a box round the camera that wrap as you move, so it
// streams past as the sphere sinks. Lit by the lamps (it sparkles in the
// beams) and by what daylight is left.
export class Snow {
  constructor(scene, n = 900, box = 46) {
    this.box = box;
    const pos = new Float32Array(n * 3), size = new Float32Array(n), col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) this.base[i * 3 + k] = Math.random() * box;
      size[i] = 1 + Math.random() * 3;
      const w = 0.55 + Math.random() * 0.45;
      col.set([w, w * 0.97, w * 0.9], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    this.points = new THREE.Points(g, makePointsMat({ lit: 1, opacity: 1, scale: 30 }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.drift = new THREE.Vector3();
  }

  update(dt, cam, under) {
    this.points.visible = under;
    if (!under) return;
    this.drift.y -= dt * 0.08;   // the snow sinks, slowly
    this.drift.x += dt * 0.05;
    const p = this.points.geometry.attributes.position, b = this.base, B = this.box, h = B / 2;
    const ox = cam.x - h, oy = cam.y - h, oz = cam.z - h;
    for (let i = 0; i < p.count; i++) {
      const j = i * 3;
      const x = b[j] + this.drift.x + Math.sin(i * 1.7 + this.drift.y * 0.3) * 0.4, y = b[j + 1] + this.drift.y, z = b[j + 2];
      p.array[j] = ox + (((x - ox) % B) + B) % B;
      p.array[j + 1] = oy + (((y - oy) % B) + B) % B;
      p.array[j + 2] = oz + (((z - oz) % B) + B) % B;
    }
    p.needsUpdate = true;
  }
}

// A pool of puffs with a velocity, a life and a size.
export class Puffs {
  constructor(scene, n, { lit = 1, scale = 40, opacity = 1 } = {}) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.kind = new Uint8Array(n);
    this.size0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new THREE.Points(g, makePointsMat({ lit, scale, opacity }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.i = 0;
  }

  // kind 0 bubble (rises, wobbles), 1 spray (falls), 2 smoke (rises, spreads)
  emit(x, y, z, vx, vy, vz, life, size, rgb, kind = 0) {
    const i = this.i = (this.i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = this.max[i] = life;
    this.size0[i] = size;
    this.kind[i] = kind;
    this.points.geometry.attributes.aCol.array.set(rgb, i * 3);
  }

  update(dt, t) {
    const sz = this.points.geometry.attributes.aSize.array;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { sz[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3, k = this.kind[i], f = this.life[i] / this.max[i];
      if (k === 0) {
        this.vel[j + 1] = Math.min(this.vel[j + 1] + dt * 1.5, 1.6);
        this.pos[j] += Math.sin(t * 7 + i) * dt * 0.3;
        if (this.pos[j + 1] > 0) this.life[i] = 0;
      } else if (k === 1) {
        this.vel[j + 1] -= 9.8 * dt;
        if (this.pos[j + 1] < 0) this.life[i] = 0;
      } else {
        this.vel[j] *= 1 - dt * 0.3; this.vel[j + 2] *= 1 - dt * 0.3;
      }
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      sz[i] = this.life[i] > 0 ? this.size0[i] * (k === 2 ? 1 + (1 - f) * 2.5 : k === 1 ? f : 1) : 0;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aCol.needsUpdate = true;
  }
}

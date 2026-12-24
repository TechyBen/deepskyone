// The bathysphere: a steel ball on the end of the ship's cable, with a domed
// window at the front and two pan-and-tilt lamps that point where you look.
//
// Light modes (keys 1-5, 0 off, Q/E to step):
//   Halogen   warm and wide; most animals don't mind it much
//   LED       cold white, bright and far; shy animals flee it
//   Red       deep-sea eyes mostly can't see red, so shy animals stay put;
//             but red dies in the water within a few metres
//   UV        hardly lights anything, but fluorescent animals glow back in
//             their own colours
//   IR        invisible to everything down here, and to you: the view
//             switches to IR vision (short range, and heat shows bright)
//   Off       only the animals' own light
// Each mode's `scare` is how much it startles animals that mind light.

import * as THREE from './vendor/three.module.js';
import { G, COMMON, makeMat, part, merge } from './shaders.js';

export const LIGHTS = [
  { id: 'off', key: '0', name: 'Lamps off', short: 'OFF', col: '#000000', pow: 0, uv: 0, ir: 0, cos: [0.9, 0.7], scare: 0, ui: '#7d8a99' },
  { id: 'halogen', key: '1', name: 'Halogen', short: 'HAL', col: '#ffd7a0', pow: 1.7, uv: 0.04, ir: 0, cos: [0.88, 0.58], scare: 0.55, ui: '#ffd38a' },
  { id: 'led', key: '2', name: 'LED floods', short: 'LED', col: '#e0f0ff', pow: 2.6, uv: 0.03, ir: 0, cos: [0.95, 0.8], scare: 1, ui: '#d8ecff' },
  { id: 'red', key: '3', name: 'Red (stealth)', short: 'RED', col: '#ff2410', pow: 2.8, uv: 0, ir: 0.1, cos: [0.92, 0.66], scare: 0, ui: '#ff5a48' },
  { id: 'uv', key: '4', name: 'UV (fluorescence)', short: 'UV', col: '#4020ff', pow: 0.5, uv: 1.5, ir: 0, cos: [0.91, 0.66], scare: 0.4, ui: '#a58cff' },
  { id: 'ir', key: '5', name: 'IR vision', short: 'IR', col: '#000000', pow: 0, uv: 0, ir: 1.7, cos: [0.88, 0.55], scare: 0, ui: '#8dffa0' },
];
export const lightById = id => LIGHTS.find(l => l.id === id) || LIGHTS[0];

const PAINT = '#d9662c', STEEL = '#545c66', DARK = '#1e2328';

function buildSphere() {
  const P = [];
  // The ball, orange above, steel grey below.
  P.push(part(new THREE.SphereGeometry(1.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), { col: PAINT }));
  P.push(part(new THREE.SphereGeometry(1.2, 14, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), { col: STEEL }));
  // The window: a thick ring and a dark glass dome, facing -z.
  P.push(part(new THREE.TorusGeometry(0.62, 0.12, 6, 16), { col: DARK, pos: [0, 0.05, -1.08] }));
  P.push(part(new THREE.SphereGeometry(0.58, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), { col: '#0c1820', mask: [0, 0, 0.25], pos: [0, 0.05, -1.05], rot: [-Math.PI / 2, 0, 0] }));
  // Bolts round the ring.
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    P.push(part(new THREE.BoxGeometry(0.07, 0.07, 0.07), { col: '#888', pos: [Math.cos(a) * 0.74, 0.05 + Math.sin(a) * 0.74, -1.0] }));
  }
  // The lifting eye and shackle on top, and the cable's swivel.
  P.push(part(new THREE.TorusGeometry(0.22, 0.06, 5, 10), { col: DARK, pos: [0, 1.38, 0], rot: [0, Math.PI / 2, 0] }));
  P.push(part(new THREE.CylinderGeometry(0.28, 0.34, 0.2, 8), { col: DARK, pos: [0, 1.18, 0] }));
  // Skids and thruster pods.
  for (const s of [-1, 1]) {
    P.push(part(new THREE.BoxGeometry(0.12, 0.12, 2.2), { col: DARK, pos: [s * 0.7, -1.3, 0] }));
    P.push(part(new THREE.BoxGeometry(0.1, 0.4, 0.1), { col: DARK, pos: [s * 0.7, -1.12, 0.6] }));
    P.push(part(new THREE.BoxGeometry(0.1, 0.4, 0.1), { col: DARK, pos: [s * 0.7, -1.12, -0.6] }));
    P.push(part(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 8), { col: STEEL, pos: [s * 1.38, -0.2, 0.3], rot: [Math.PI / 2, 0, 0] }));
    // Lamp arms.
    P.push(part(new THREE.BoxGeometry(0.5, 0.08, 0.08), { col: DARK, pos: [s * 1.2, -0.35, -0.75] }));
  }
  // A white band with a number on the side (a stripe here).
  P.push(part(new THREE.CylinderGeometry(1.215, 1.215, 0.16, 14, 1, true), { col: '#e8e4dc', pos: [0, 0.25, 0] }));
  return merge(P);
}

function buildLamp() {
  return merge([
    part(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 8), { col: DARK, rot: [Math.PI / 2, 0, 0] }),
    part(new THREE.CircleGeometry(0.15, 8), { col: '#fff', mask: [1, 0, 0], pos: [0, 0, -0.185], rot: [Math.PI, 0, 0] }),
  ]);
}

// The beams: soft additive cones out of each lamp, the light scattering off
// the water itself. Coloured by what the water lets through along their
// length (so a white beam goes blue-green towards its end, a red one dies
// in a few metres).
const BEAM_LEN = 26;
function beamMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uBeam: { value: 0 } },
    vertexShader: COMMON + `
      varying float vAlong; varying vec3 vWorld; varying vec3 vN;
      void main() {
        vAlong = -position.z / ${BEAM_LEN}.0;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: COMMON + `
      uniform float uBeam; varying float vAlong; varying vec3 vWorld; varying vec3 vN;
      void main() {
        vec3 v = normalize(uCamPos - vWorld);
        float edge = pow(abs(dot(normalize(vN), v)), 1.5);
        float d = vAlong * ${BEAM_LEN}.0;
        vec3 c = uLampCol * exp(-uLampK * d) * (1.0 - smoothstep(0.6, 1.0, vAlong)) * smoothstep(0.0, 0.08, vAlong);
        c += vec3(0.3, 0.15, 1.0) * uLampUV * 0.15 * exp(-0.05 * d) * (1.0 - vAlong);
        c *= edge * uBeam * (0.9 + 0.1 * vnoise(vWorld.xz * 2.0 + uTime));
        c = mix(c, vec3(0.6) * uLampIR * 0.3 * edge * (1.0 - vAlong) * exp(-0.2 * d) * uBeam, uIR);
        if (vWorld.y > 0.0) c *= 0.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export class Sub {
  constructor(scene) {
    this.group = new THREE.Group();
    this.hull = new THREE.Mesh(buildSphere(), makeMat({ iri: 0 }));
    this.group.add(this.hull);
    this.lampMeshes = [];
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(buildLamp(), makeMat({ glowCol: '#000000', glow: 1 }));
      m.position.set(s * 1.48, -0.35, -0.75);
      this.group.add(m);
      this.lampMeshes.push(m);
    }
    // One cone per lamp, made to suit each light's spread when it changes.
    this.beams = [0, 1].map(() => {
      const b = new THREE.Mesh(new THREE.BufferGeometry(), beamMat());
      b.frustumCulled = false;
      b.renderOrder = 5;
      scene.add(b);
      return b;
    });
    this.beamCos = 0;
    scene.add(this.group);
    this.yaw = Math.PI;      // facing: away from the ship (+z is the bow)
    this.yawVel = 0;
    this.look = new THREE.Vector2();   // view offset from straight ahead: yaw, pitch (radians)
    this.light = LIGHTS[0];
    this.lightLevel = 0;               // eases on and off (lamps warm up)
    this.viewDir = new THREE.Vector3(0, 0, -1);
    this.thrust = 0;
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
  }

  setLight(l) { if (l !== this.light) { this.prevLight = this.light; this.light = l; this.lightLevel = 0; } }

  // Where you're looking from the dome, in world space.
  lookDir(out = this.viewDir) {
    this._e.set(this.look.y, this.yaw + this.look.x, 0);
    return out.set(0, 0, -1).applyEuler(this._e);
  }

  update(dt, t) {
    this.yawVel *= Math.exp(-dt * 1.6);
    this.yaw += (this.yawVel + this.thrust * 0.5) * dt;
    this.group.rotation.y = this.yaw;
    // A slow sway on the cable.
    this.group.rotation.z = Math.sin(t * 0.37) * 0.03;
    this.group.rotation.x = Math.sin(t * 0.29 + 1) * 0.025;
    this.group.updateMatrixWorld(true);
    // Halogen takes a moment to come up; the others snap on.
    const rate = this.light.id === 'halogen' ? 1.4 : 6;
    this.lightLevel = Math.min(1, this.lightLevel + dt * rate);
    const L = this.light, k = this.light.id === 'halogen' ? this.lightLevel ** 2 : this.lightLevel;
    // The lamps turn to where you look.
    this.lookDir();
    for (const [i, m] of this.lampMeshes.entries()) {
      m.lookAt(m.getWorldPosition(G.uLampPos.value[i]).sub(this.viewDir));
      m.material.uniforms.uGlowCol.value.set(L.id === 'ir' ? '#2a0808' : L.col).multiplyScalar(L.id === 'uv' ? 2.5 : 1.4);
      m.material.uniforms.uGlow.value = k;
    }
    G.uLampDir.value.copy(this.viewDir);
    if (this.beamCos !== L.cos[1]) {
      this.beamCos = L.cos[1];
      const r = Math.tan(Math.acos((L.cos[0] + L.cos[1]) / 2)) * BEAM_LEN;
      const geo = new THREE.ConeGeometry(r, BEAM_LEN, 16, 1, true);
      geo.translate(0, -BEAM_LEN / 2, 0); geo.rotateX(Math.PI / 2);   // apex at the lamp, opening along -z
      for (const b of this.beams) { b.geometry.dispose(); b.geometry = geo; }
    }
    for (const [i, b] of this.beams.entries()) {
      b.position.copy(G.uLampPos.value[i]);
      b.lookAt(b.position.clone().sub(this.viewDir));
      b.material.uniforms.uBeam.value = (L.id === 'off' ? 0 : L.id === 'uv' ? 0.22 : L.id === 'ir' ? 0.6 : L.id === 'red' ? 0.25 : L.id === 'halogen' ? 0.1 : 0.16) * k * (this.group.position.y < -1 ? 1 : 0);
    }
    G.uLampCol.value.set(L.col);
    G.uLampPow.value = L.pow * k;
    G.uLampUV.value = L.uv * k;
    G.uLampIR.value = L.ir * k;
    G.uLampCos.value.set(L.cos[0], L.cos[1]);
  }
}

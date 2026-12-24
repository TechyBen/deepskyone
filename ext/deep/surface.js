// Up top: the sky, the sea surface and the ship.
//
// The sea is one big wave-displaced grid that follows the camera. From above
// it's the sea: sky reflection by angle, a sun glint, foam on the crests. From
// below it's the underside of the surface: Snell's window, a bright rippling
// disc of sky straight overhead (inside about 48.6° of vertical), and outside
// it the mirror of the water below.
//
// The ship is a low-poly research vessel. The bathysphere hangs from the
// A-frame at its stern; the A-frame swings out over the water to launch it.

import * as THREE from './vendor/three.module.js';
import { G, COMMON, makeMat, part, merge } from './shaders.js';

// Swell: a few long waves. waveAt() is the same sum as the shader.
const WAVES = [
  [0.9, 0.35, 0.62, 60], [-0.4, 0.92, 0.38, 34], [0.6, -0.8, 0.22, 17], [-0.95, -0.2, 0.12, 9],
];
export function waveAt(x, z, t) {
  let h = 0;
  for (const [dx, dz, a, len] of WAVES) {
    const k = 2 * Math.PI / len, w = Math.sqrt(9.8 * k);
    h += a * Math.sin((dx * x + dz * z) * k - w * t);
  }
  return h;
}
const wavesGlsl = WAVES.map(([dx, dz, a, len]) => {
  const k = 2 * Math.PI / len, w = Math.sqrt(9.8 * k);
  return `  { float ph = dot(p, vec2(${dx.toFixed(3)}, ${dz.toFixed(3)})) * ${k.toFixed(4)} - ${w.toFixed(4)} * t;
    h += ${a.toFixed(3)} * sin(ph); g += vec2(${dx.toFixed(3)}, ${dz.toFixed(3)}) * ${(a * k).toFixed(4)} * cos(ph); }`;
}).join('\n');

const SEA_VS = /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec2 p = w.xz; float t = uTime; float h = 0.0; vec2 g = vec2(0.0);
${wavesGlsl}
  w.y += h;
  vWorld = w.xyz;
  vN = normalize(vec3(-g.x, 1.0, -g.y));
  gl_Position = psx(projectionMatrix * viewMatrix * w);
}`;

const SEA_FS = /* glsl */ `
uniform vec3 uSeaCol;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uWaterBelow;
uniform float uAirFog;
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec3 v = normalize(vWorld - uCamPos);
  // Small ripples on top of the swell, for glints and the window's shimmer.
  vec2 q = vWorld.xz * 0.35;
  vec3 n = normalize(vN + vec3(vnoise(q + uTime * 0.6) - 0.5, 0.0, vnoise(q * 1.3 - uTime * 0.5 + 5.0) - 0.5) * 0.35);
  vec3 col;
  if (uCamPos.y > vWorld.y - 0.05) {
    vec3 r = reflect(v, n);
    float fres = pow(1.0 - max(dot(-v, n), 0.0), 4.0);
    vec3 sky = mix(uSkyHorizon, uSkyTop, clamp(r.y * 1.6, 0.0, 1.0));
    col = mix(uSeaCol * (0.5 + 0.5 * uDay), sky, 0.15 + 0.75 * fres);
    col += uSunCol * pow(max(dot(r, uSunDir), 0.0), 220.0) * 3.0 * uDay;
    float foam = smoothstep(0.55, 0.9, vWorld.y + vnoise(vWorld.xz * 0.8) * 0.4);
    col = mix(col, vec3(0.9), foam * 0.6);
    float d = length(vWorld - uCamPos);
    col = mix(uSkyHorizon, col, exp(-d * uAirFog));
  } else {
    // From below: Snell's window overhead, the mirror of the deep outside it.
    float up = -v.y * -1.0;
    float c = max(-dot(v, vec3(0.0, -1.0, 0.0)), 0.0);
    float win = smoothstep(0.62, 0.70, c + (vnoise(vWorld.xz * 0.6 + uTime) - 0.5) * 0.06);
    vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(0.66, 1.0, c)) * 1.15;
    sky += uSunCol * pow(max(dot(refract(v, -n, 1.33), uSunDir), 0.0), 40.0) * 2.0 * uDay;
    sky *= 0.8 + 0.4 * vnoise(vWorld.xz * 1.2 + uTime * 0.8);
    col = mix(uWaterBelow * 1.25, sky * uDay, win);
    float d = length(vWorld - uCamPos);
    col = mix(uFogCol, col, exp(-uFogK * d * 0.8));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FS = /* glsl */ `
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uSunSize;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(clamp(d.y, 0.0, 1.0), 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(s, 900.0) * 4.0 + pow(s, 12.0) * 0.25) * uDay;
  // A few soft cloud streaks.
  vec2 cq = d.xz / max(d.y, 0.05) * 0.6;
  float cl = smoothstep(0.55, 0.85, vnoise(cq + vec2(uTime * 0.004, 0.0)) * 0.7 + vnoise(cq * 3.1) * 0.3) * smoothstep(0.02, 0.2, d.y);
  col = mix(col, mix(uSkyHorizon, vec3(1.0), 0.6) * (0.6 + 0.4 * uDay), cl * 0.55);
  if (d.y < 0.0) col = uSkyHorizon * 0.8;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Surface {
  constructor(scene) {
    this.u = {
      uSeaCol: { value: new THREE.Color('#1f6a98') },
      uSkyTop: { value: new THREE.Color('#2f6fd0') },
      uSkyHorizon: { value: new THREE.Color('#bcd8ef') },
      uWaterBelow: { value: new THREE.Color('#1aa0c8') },
      uAirFog: { value: 0.0009 },
      uSunSize: { value: 1 },
    };
    const sea = new THREE.PlaneGeometry(3000, 3000, 150, 150);
    sea.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(sea, new THREE.ShaderMaterial({
      uniforms: { ...G, ...this.u }, vertexShader: COMMON + SEA_VS, fragmentShader: COMMON + SEA_FS, side: THREE.DoubleSide,
    }));
    this.sea.frustumCulled = false;
    scene.add(this.sea);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 24, 12), new THREE.ShaderMaterial({
      uniforms: { ...G, ...this.u }, vertexShader: SKY_VS, fragmentShader: COMMON + SKY_FS, side: THREE.BackSide, depthWrite: false,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);
    this.ship = new Ship(scene);
  }

  setSky(s) {
    this.u.uSkyTop.value.set(s.top);
    this.u.uSkyHorizon.value.set(s.horizon);
    this.u.uSeaCol.value.set(s.sea);
    G.uSunCol.value.set(s.sun);
    const el = THREE.MathUtils.degToRad(s.elev), az = THREE.MathUtils.degToRad(s.az);
    G.uSunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    G.uSkyAmb.value.copy(this.u.uSkyTop.value).lerp(this.u.uSkyHorizon.value, 0.5).multiplyScalar(0.6);
    G.uDay.value = s.strength;
  }

  update(dt, t, camera) {
    // The sea follows the camera in whole grid cells, so the waves stay put.
    const cell = 20;
    this.sea.position.set(Math.round(camera.position.x / cell) * cell, 0, Math.round(camera.position.z / cell) * cell);
    this.sky.position.copy(camera.position);
    const above = camera.position.y > 0;
    this.sky.visible = above;
    this.sea.visible = camera.position.y > -260;
    this.ship.update(dt, t);
  }
}

// ---------------------------------------------------------------- the ship
// Bow towards +z, the stern (and the A-frame) at z = 0, deck 4 m up.
const HULL = '#1d2c48', BOOT = '#8c2a22', WHITE = '#e8e6df', DECK = '#5f6a63', ORANGE = '#e0752c', STEEL = '#8a9096';

function hullGeo() {
  // A box hull with its front end pulled in to a bow and raked, lower part
  // painted anti-fouling red.
  const g = new THREE.BoxGeometry(12, 8, 58, 6, 4, 16).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = THREE.MathUtils.clamp((z - 14) / 15, 0, 1);         // 0 aft .. 1 at the stem
    x *= 1 - f * f * 0.95;
    z += f * (y + 4) * 0.5;                                      // raked stem
    x *= 1 - THREE.MathUtils.clamp((-y - 1) / 3, 0, 1) * 0.15;   // a little tumblehome below
    p.setXYZ(i, x, y, z + 29);
  }
  g.computeVertexNormals();
  const col = new Float32Array(p.count * 3), mask = new Float32Array(p.count * 3);
  const a = new THREE.Color(HULL), b = new THREE.Color(BOOT), w = new THREE.Color(WHITE);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    (y < -1.2 ? b : y > 3.6 ? w : a).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('mask', new THREE.BufferAttribute(mask, 3));
  g.deleteAttribute('uv');
  return g;
}

class Ship {
  constructor(scene) {
    this.group = new THREE.Group();
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const parts = [
      hullGeo(),
      part(box(11.4, 0.3, 40), { col: DECK, pos: [0, 4.1, 20] }),
      // Bridge and accommodation, forward.
      part(box(10, 5, 14), { col: WHITE, pos: [0, 6.5, 36] }),
      part(box(9, 3, 9), { col: WHITE, pos: [0, 10.5, 37] }),
      part(box(9.6, 1, 2), { col: '#22303a', pos: [0, 11, 41.4] }),            // bridge windows
      part(box(1, 9, 1), { col: WHITE, pos: [0, 16, 36] }),                    // mast
      part(box(4, 0.3, 0.3), { col: WHITE, pos: [0, 19, 36] }),
      part(new THREE.CylinderGeometry(1.2, 1.5, 5, 8), { col: ORANGE, pos: [0, 10, 28] }),  // funnel
      part(box(2.6, 0.6, 2.6), { col: '#222', pos: [0, 12.7, 28] }),
      // The winch and its drum, aft.
      part(box(3, 2, 3), { col: STEEL, pos: [0, 5.2, 9] }),
      part(new THREE.CylinderGeometry(1.1, 1.1, 2.4, 10), { col: '#30343a', pos: [0, 6.3, 9], rot: [0, 0, Math.PI / 2] }),
      // Bulwarks along the after deck.
      part(box(0.2, 1, 26), { col: HULL, pos: [5.9, 4.7, 13] }),
      part(box(0.2, 1, 26), { col: HULL, pos: [-5.9, 4.7, 13] }),
      // A deck crane, folded.
      part(box(1.2, 4, 1.2), { col: ORANGE, pos: [4, 6, 22] }),
      part(box(0.8, 0.8, 9), { col: ORANGE, pos: [4, 8, 18], rot: [0.12, 0, 0] }),
    ];
    this.body = new THREE.Mesh(merge(parts), makeMat({ col: '#ffffff' }));
    this.group.add(this.body);
    // The A-frame, hinged at the stern on the deck.
    this.aframe = new THREE.Group();
    this.aframe.position.set(0, 4.2, 0.6);
    const leg = h => new THREE.BoxGeometry(0.7, h, 0.7);
    const af = merge([
      part(leg(9), { col: ORANGE, pos: [4.2, 4.5, 0] }),
      part(leg(9), { col: ORANGE, pos: [-4.2, 4.5, 0] }),
      part(box(9.1, 0.8, 0.8), { col: ORANGE, pos: [0, 9, 0] }),
      part(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 8), { col: '#333', pos: [0, 8.3, 0], rot: [0, 0, Math.PI / 2] }),
    ]);
    this.aframe.add(new THREE.Mesh(af, makeMat()));
    this.sheave = new THREE.Object3D();
    this.sheave.position.set(0, 8.2, 0);
    this.aframe.add(this.sheave);
    this.group.add(this.aframe);
    this.out = 0;          // 0 = in, over the deck; 1 = out over the water
    this.swing = 0;        // target
    scene.add(this.group);
    this.tip = new THREE.Vector3();
  }

  update(dt, t) {
    // The ship rides the swell: heave, pitch and roll from the wave sum.
    const h = waveAt(0, 20, t);
    this.group.position.y = h * 0.6 - 0.2;
    this.group.rotation.x = (waveAt(0, 40, t) - waveAt(0, 0, t)) * 0.012;
    this.group.rotation.z = (waveAt(6, 20, t) - waveAt(-6, 20, t)) * 0.02;
    this.out += (this.swing - this.out) * Math.min(1, dt * 0.6);
    // In: leaning forward over the deck. Out: leaning aft over the water.
    this.aframe.rotation.x = THREE.MathUtils.lerp(0.42, -0.62, THREE.MathUtils.smootherstep(this.out, 0, 1));
    this.group.updateMatrixWorld(true);
    this.sheave.getWorldPosition(this.tip);
  }
}

// Shared shading for everything in the sea. One uniform set `G` holds the
// camera, the water, the daylight and the sub's lamps, so every material sees
// the same light. In the PS1 spirit of the sibling apps: vertices snap to
// the low-res pixel grid, transparency is screen-door dithered, and the
// composite pass quantises colour with ordered dithering.
//
// How a surface is lit under water:
//  - daylight from above, per light band, falling off with its own depth
//    (red first; see optics.js), stronger on upward faces
//  - the sub's lamps: a spot cone each, and the light is absorbed on its way
//    through the water per colour channel (red goes in a few metres, blue
//    carries), so even a white lamp turns things blue-green at range
//  - fluorescence: UV in the lamp light comes back out in the surface's own
//    fluorescent colour
//  - iridescence (comb jellies): a running rainbow, only under white light
//  - bioluminescence: its own glow, seen further than lit things
//  - IR vision: the IR lamp's reflection (grey, short range) and heat
// Then fog: per channel, towards the water colour at the camera.

import * as THREE from './vendor/three.module.js';
import { BANDS } from './optics.js';

export const G = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(426, 240) },
  uSnap: { value: 1 },
  uCamPos: { value: new THREE.Vector3() },
  uFogCol: { value: new THREE.Color(0, 0.3, 0.5) },
  uFogK: { value: new THREE.Vector3(0.02, 0.012, 0.01) },
  uDay: { value: 1 },                          // the sun's strength today
  uAmbFloor: { value: new THREE.Color(0.004, 0.006, 0.012) },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uSkyAmb: { value: new THREE.Color(0.35, 0.45, 0.6) },
  uLampPos: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  uLampDir: { value: new THREE.Vector3(0, 0, -1) },
  uLampCol: { value: new THREE.Color(0, 0, 0) },
  uLampPow: { value: 0 },
  uLampCos: { value: new THREE.Vector2(0.95, 0.8) },   // inner, outer
  uLampK: { value: new THREE.Vector3(0.12, 0.045, 0.035) },
  uLampUV: { value: 0 },
  uLampIR: { value: 0 },
  uIR: { value: 0 },                           // IR vision on
};

const bandsGlsl = BANDS.map(b => `  c += vec3(${b.rgb.map(v => v.toFixed(3)).join(', ')}) * exp(-d / ${b.L.toFixed(1)});`).join('\n');

export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
uniform float uSnap;
uniform vec3 uCamPos;
uniform vec3 uFogCol;
uniform vec3 uFogK;
uniform float uDay;
uniform vec3 uAmbFloor;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uLampPos[2];
uniform vec3 uLampDir;
uniform vec3 uLampCol;
uniform float uLampPow;
uniform vec2 uLampCos;
uniform vec3 uLampK;
uniform float uLampUV;
uniform float uLampIR;
uniform float uIR;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float b2(vec2 p) { return 2.0 * mod(p.x + p.y, 2.0) + p.y; }
float bayer4(vec2 fc) {
  vec2 p = mod(floor(fc), 4.0);
  return (4.0 * b2(mod(p, 2.0)) + b2(floor(p * 0.5)) + 0.5) / 16.0;
}
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// The daylight left at a depth, band by band (the same falloffs as optics.js).
vec3 daylightAt(float d) {
  vec3 c = vec3(0.0);
${bandsGlsl}
  return c * 0.36 * uDay;
}

// The sub's lamps at a point: visible light (rgb), UV amount and IR amount.
void lamps(vec3 wp, vec3 n, out vec3 vis, out float uv, out float ir) {
  vis = vec3(0.0); uv = 0.0; ir = 0.0;
  if (uLampPow <= 0.0 && uLampUV <= 0.0 && uLampIR <= 0.0) return;
  for (int i = 0; i < 2; i++) {
    vec3 L = uLampPos[i] - wp;
    float d = length(L);
    L /= max(d, 1e-3);
    float spot = smoothstep(uLampCos.y, uLampCos.x, dot(-L, uLampDir));
    float diff = max(dot(n, L), 0.0) * 0.8 + 0.2;
    float spread = 1.0 / (1.0 + 0.003 * d * d);
    vis += uLampCol * uLampPow * spot * diff * spread * exp(-uLampK * d);
    uv += uLampUV * spot * diff * spread * exp(-0.045 * d);
    ir += uLampIR * spot * diff * exp(-0.06 * d) / (1.0 + 0.004 * d * d);
  }
}

vec3 rainbow(float h) {
  return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
}

vec4 psx(vec4 clip) {
  if (uSnap <= 0.0) return clip;
  vec2 g = uRes / uSnap * 0.5;
  clip.xy = floor(clip.xy / clip.w * g + 0.5) / g * clip.w;
  return clip;
}
`;

// Creature and object material. Geometry carries `color` (albedo) and `mask`
// (glow, fluorescence, iridescence weights) per vertex; the uniforms below
// scale them per object.
const VS = /* glsl */ `
attribute vec3 color;
attribute vec3 mask;
uniform float uAnim;      // 0 still, 1 swim, 2 pulse, 3 flap, 4 sway
uniform float uPhase;
uniform float uRate;
uniform float uAmp;
uniform float uLen;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vMask;
varying vec3 vLocal;

void main() {
  vec3 p = position;
  vec3 nrm = normal;
  float t = uTime * uRate + uPhase;
  if (uAnim > 0.5 && uAnim < 1.5) {
    // Swim: a wave down the body, growing towards the tail (-z).
    float k = clamp(0.5 - p.z / uLen, 0.0, 1.0);
    p.x += sin(p.z / uLen * 6.0 - t * 6.0) * uAmp * uLen * k * k;
  } else if (uAnim > 1.5 && uAnim < 2.5) {
    // Pulse: the bell squeezes (top) and the tentacles trail and sway (below).
    float pulse = pow(0.5 + 0.5 * sin(t * 3.0), 2.0);
    if (p.y > 0.0) p.xz *= 1.0 - uAmp * pulse * (0.4 + p.y);
    else p.xz += vec2(sin(t * 2.0 + p.y * 2.0), cos(t * 1.7 + p.y * 2.3)) * uAmp * -p.y * 0.3;
    p.y += pulse * uAmp * 0.2;
  } else if (uAnim > 2.5 && uAnim < 3.5) {
    // Flap: wings or fins rise and fall from the middle out.
    p.y += sin(t * 2.0 - abs(p.x) * 0.8) * uAmp * abs(p.x);
  } else if (uAnim > 3.5) {
    // Sway: plumes and stalks bend from the root.
    float h = max(p.y, 0.0);
    p.xz += vec2(sin(t + p.y * 0.7), cos(t * 0.8 + p.y)) * uAmp * h * h;
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * nrm);
  vColor = color;
  vMask = mask;
  vLocal = p;
  gl_Position = psx(projectionMatrix * viewMatrix * w);
}`;

const FS = /* glsl */ `
uniform vec3 uCol;
uniform vec3 uGlowCol;
uniform float uGlow;
uniform vec3 uFluorCol;
uniform float uIri;
uniform float uHeat;
uniform float uAlpha;
uniform float uFlash;
uniform float uSeen;      // 0..1: a faint outline-like lift so you can find it
uniform float uWave;      // 0..1: glow runs along the body in waves (chains, sparkles)
uniform float uWaveK;
uniform float uTerrain;   // rock and sea floor: a soft fill from the lamps all round, less rim
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vMask;
varying vec3 vLocal;

void main() {
  // See-through: real blending, with a little of the screen-door dither
  // left in as grain (most at half alpha, none when solid or gone).
  float alpha = uAlpha;
  if (alpha < 0.999) {
    alpha = clamp(alpha + (bayer4(gl_FragCoord.xy) - 0.5) * 0.6 * min(alpha, 1.0 - alpha), 0.0, 1.0);
    if (alpha < 0.02) discard;
  }
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 albedo = uCol * vColor;
  vec3 light;
  if (vWorld.y > 0.0) {
    light = uSkyAmb * (0.6 + 0.4 * n.y) + uSunCol * max(dot(n, uSunDir), 0.0) * uDay;
  } else {
    light = daylightAt(-vWorld.y) * (0.3 + 0.7 * (n.y * 0.5 + 0.5)) + uAmbFloor;
  }
  vec3 vis; float uv, ir;
  lamps(vWorld, n, vis, uv, ir);
  if (uTerrain > 0.0) {
    // The lamps' spill: rock round the sphere shows its shape outside the
    // beams too, fading off over twenty metres or so.
    vec3 Lf = uLampPos[0] - vWorld;
    float df = length(Lf);
    float wrap = max(dot(n, Lf / max(df, 1e-3)), 0.0) * 0.85 + 0.15;
    vis += uLampCol * uLampPow * uTerrain * 0.3 * wrap * exp(-uLampK * df) / (1.0 + 0.008 * df * df);
    ir += uLampIR * uTerrain * 0.35 * wrap * exp(-0.05 * df) / (1.0 + 0.006 * df * df);
  }
  vec3 col = albedo * (light + vis);
  // A rim of lamp light round the edges, so dark bodies read as shapes.
  vec3 vdir = normalize(uCamPos - vWorld);
  float rim = pow(1.0 - abs(dot(n, vdir)), 2.5) * (1.0 - uTerrain * 0.8);
  col += vis * rim * (0.35 + lum(albedo) * 0.6);
  // Iridescence: the comb rows' rainbow, from white light only.
  float white = min(vis.r, min(vis.g, vis.b)) * 3.0 + min(light.r, light.b) * 2.0;
  col += rainbow(vLocal.y * 1.7 + vLocal.z * 0.9 - uTime * 0.8) * vMask.z * uIri * white;
  // Fluorescence: UV in, the surface's own colour out.
  col += uFluorCol * vMask.y * uv * 1.6;
  // Bioluminescence and flashes (a flash is a note: see music.js).
  float wave = mix(1.0, smoothstep(0.35, 1.0, 0.5 + 0.5 * sin(vLocal.z * uWaveK + vLocal.x * uWaveK * 0.7 - uTime * 3.5)), uWave);
  vec3 glow = uGlowCol * (vMask.x * uGlow * wave * 2.0 + uFlash * (0.4 + 1.2 * vMask.x));
  float dist = length(vWorld - uCamPos);
  vec3 T = exp(-uFogK * dist);
  vec3 outc = mix(uFogCol, col, T) + glow * exp(-uFogK * dist * 0.45);
  // IR vision: the IR lamp's reflection and heat, grey.
  float irv = (lum(albedo) * 1.4 + 0.15) * ir + uHeat * exp(-0.012 * dist);
  outc = mix(outc, vec3(irv), uIR);
  // Its own light shows even where the body is clear.
  if (alpha < 0.999) alpha = max(alpha, clamp(lum(glow + uFluorCol * vMask.y * uv) * 2.0, 0.0, 1.0) * min(1.0, uAlpha * 4.0));
  gl_FragColor = vec4(outc + uSeen * 0.02, alpha);
}`;

export function makeMat(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...G,
      uCol: { value: new THREE.Color(o.col ?? '#ffffff') },
      uGlowCol: { value: new THREE.Color(o.glowCol ?? '#000000') },
      uGlow: { value: o.glow ?? 0 },
      uFluorCol: { value: new THREE.Color(o.fluorCol ?? '#000000') },
      uIri: { value: o.iri ?? 0 },
      uHeat: { value: o.heat ?? 0 },
      uAlpha: { value: o.alpha ?? 1 },
      uFlash: { value: 0 },
      uSeen: { value: 0 },
      uWave: { value: o.wave ?? 0 },
      uWaveK: { value: o.waveK ?? 1.5 },
      uTerrain: { value: o.terrain ?? 0 },
      uAnim: { value: o.anim ?? 0 },
      uPhase: { value: o.phase ?? Math.random() * 100 },
      uRate: { value: o.rate ?? 1 },
      uAmp: { value: o.amp ?? 0 },
      uLen: { value: o.len ?? 1 },
    },
    vertexShader: COMMON + VS,
    fragmentShader: COMMON + FS,
    side: o.side ?? THREE.DoubleSide,
    // Animals fade in and out and some are see-through: blended, sorted.
    transparent: o.transparent ?? false,
    depthWrite: o.depthWrite ?? true,
  });
}

// Points: marine snow, bubbles, spray, vent shimmer. Lit like everything else
// (so the snow streaks through the lamp beams), or self-lit (aGlow).
const PVS = /* glsl */ `
attribute float aSize;
attribute vec3 aCol;
varying vec3 vWorld;
varying vec3 vCol;
varying float vSeed;
uniform float uScale;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vCol = aCol;
  vSeed = aSize * 17.0 + aCol.r * 91.0;
  vec4 mv = viewMatrix * w;
  gl_PointSize = clamp(aSize * uScale / -mv.z * uRes.y / 240.0, 1.0, 3.0 * uRes.y / 240.0);
  gl_Position = psx(projectionMatrix * mv);
}`;
const PFS = /* glsl */ `
uniform float uLit;       // 1 = lit by the light, 0 = self-coloured
uniform float uOpacity;
uniform float uSparkle;   // bioluminescent plankton flashing in the dark
varying vec3 vWorld;
varying vec3 vCol;
varying float vSeed;
void main() {
  if (uOpacity < bayer4(gl_FragCoord.xy)) discard;
  vec3 vis; float uv, ir;
  lamps(vWorld, normalize(uCamPos - vWorld), vis, uv, ir);
  vec3 day = vWorld.y > 0.0 ? uSkyAmb + uSunCol * uDay : daylightAt(-vWorld.y);
  vec3 c = mix(vCol, vCol * (day * 0.45 + vis * 0.7 + uv * vec3(0.35, 0.3, 0.9) * 0.6), uLit);
  float dist = length(vWorld - uCamPos);
  c = mix(uFogCol, c, exp(-uFogK * dist * (uLit > 0.5 ? 1.0 : 0.5)));
  if (uSparkle > 0.0) {
    float k = hash12(vec2(vSeed, floor(uTime * 3.0 + vSeed)));
    c += vec3(0.25, 0.75, 1.0) * step(0.965, k) * uSparkle * 1.6 * exp(-dist * 0.04);
  }
  c = mix(c, vec3((0.6 * ir + 0.02) * uLit), uIR);
  gl_FragColor = vec4(c, 1.0);
}`;

export function makePointsMat({ lit = 1, opacity = 1, scale = 40 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uLit: { value: lit }, uOpacity: { value: opacity }, uScale: { value: scale }, uSparkle: { value: 0 } },
    vertexShader: COMMON + PVS,
    fragmentShader: COMMON + PFS,
    depthWrite: false,
  });
}

// A cable, wire or rope: plain lines, coloured and fogged.
export function makeLineMat(col = '#202428') {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uCol: { value: new THREE.Color(col) } },
    vertexShader: COMMON + `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = psx(projectionMatrix * viewMatrix * w); }`,
    fragmentShader: COMMON + `uniform vec3 uCol; varying vec3 vWorld;
      void main() {
        vec3 vis; float uv, ir; lamps(vWorld, normalize(uCamPos - vWorld), vis, uv, ir);
        vec3 light = vWorld.y > 0.0 ? uSkyAmb + uSunCol * uDay * 0.6 : daylightAt(-vWorld.y) + uAmbFloor;
        vec3 c = uCol * (light + vis) + uCol * 0.2 * uDay * step(0.0, vWorld.y);
        c = mix(uFogCol, c, exp(-uFogK * length(vWorld - uCamPos)));
        gl_FragColor = vec4(mix(c, vec3(0.6 * ir), uIR), 1.0);
      }`,
  });
}

// Geometry helpers: every mesh gets `color` and `mask` so makeMat works on it.
export function paint(geo, col = [1, 1, 1], mask = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3), m = new Float32Array(n * 3);
  const cc = Array.isArray(col) ? col : new THREE.Color(col).toArray();
  for (let i = 0; i < n; i++) { c.set(cc, i * 3); m.set(mask, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('mask', new THREE.BufferAttribute(m, 3));
  g.deleteAttribute('uv');
  return g;
}

// Merge painted geometries (position, normal, color, mask) into one.
export function merge(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'mask']) {
    const a = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) { const s = g.attributes[name].array; a.set(s, o); o += s.length; }
    out.setAttribute(name, new THREE.BufferAttribute(a, 3));
  }
  out.computeBoundingSphere();
  return out;
}

// Painted primitive, moved, rotated (Euler xyz) and scaled.
export function part(geo, { col, mask, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1] } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl));
  g.applyMatrix4(m);
  g.computeVertexNormals();
  return paint(g, col, mask);
}

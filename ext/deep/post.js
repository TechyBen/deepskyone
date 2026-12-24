// Low-res pipeline, after the sibling apps' PS1 kit: the scene renders into a
// small target, then one composite pass does the rest at chunky pixels and
// the canvas is upscaled with `image-rendering: pixelated`.
//
// The composite adds:
//  - a soft bloom, so bioluminescence and lamps bleed into the dark water
//  - light shafts from the surface while there's daylight left (they fade
//    with depth and lean with the sun)
//  - the dome: through the sub's window the view bends at the edge (barrel
//    distortion, a little colour fringe) and darkens to the rim
//  - IR vision: green phosphor, grain and a slow scan line
//  - the fade (scene changes, the splash) and colour quantising with
//    ordered dithering

import * as THREE from './vendor/three.module.js';

const FS = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uTime;
uniform float uAspect;
uniform float uBloom;
uniform float uShaft;
uniform float uShaftLean;
uniform float uPitch;
uniform float uYaw;
uniform float uDome;
uniform float uIR;
uniform float uWobble;
uniform float uFade;
uniform vec3 uFadeColor;
uniform float uBits;
uniform float uDither;
uniform float uSnowFlash;
varying vec2 vUv;

float b2(vec2 p) { return 2.0 * mod(p.x + p.y, 2.0) + p.y; }
float bayer4(vec2 fc) {
  vec2 p = mod(floor(fc), 4.0);
  return (4.0 * b2(mod(p, 2.0)) + b2(floor(p * 0.5)) + 0.5) / 16.0;
}
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h12(vec2(i, 3.1)), h12(vec2(i + 1.0, 3.1)), f); }

vec3 tap(vec2 uv) { return texture2D(tColor, clamp(uv, 0.0, 1.0)).rgb; }

void main() {
  vec2 uv = vUv;
  vec2 c = (uv - 0.5) * vec2(uAspect, 1.0);
  float r = length(c);
  // The dome: barrel bend towards the rim.
  if (uDome > 0.0) {
    float k = 0.11 * uDome;
    uv = 0.5 + (uv - 0.5) * (1.0 - k + k * (1.0 - r * r * 0.9));
  }
  // Splashing through the surface: the view swims for a moment.
  if (uWobble > 0.0) uv += vec2(sin(uv.y * 30.0 + uTime * 9.0), cos(uv.x * 24.0 + uTime * 7.0)) * 0.006 * uWobble;
  vec3 col;
  if (uDome > 0.0) {
    float f = 0.004 * uDome * r;
    col = vec3(tap(uv + c * f).r, tap(uv).g, tap(uv - c * f).b);
  } else col = tap(uv);

  // Bloom: bright pixels nearby, a little ring of taps.
  if (uBloom > 0.0) {
    vec3 b = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785 + 0.4;
      vec2 o = vec2(cos(a), sin(a)) * uTexel;
      b += max(tap(uv + o * 2.0) - 0.28, 0.0) + max(tap(uv + o * 5.0) - 0.3, 0.0) * 0.6;
    }
    col += b / 8.0 * uBloom;
  }

  // Light shafts: soft slanted bands in open water, strongest looking up.
  if (uShaft > 0.0) {
    float d = texture2D(tDepth, uv).r;
    float open = smoothstep(0.995, 1.0, d) * 0.7 + 0.3;
    float x = (uv.x - 0.5) * uAspect + uYaw * 0.9 + (uv.y - 0.5) * uShaftLean;
    float s = n1(x * 9.0 + uTime * 0.15) * n1(x * 23.0 - uTime * 0.25 + 7.0);
    s = smoothstep(0.25, 0.7, s);
    float up = clamp(uv.y + uPitch * 0.8, 0.0, 1.5);
    col += vec3(0.55, 0.85, 1.0) * s * up * up * uShaft * open * 0.32;
  }

  // IR vision: green phosphor, grain, a slow bright scan line, bright cores.
  if (uIR > 0.0) {
    float v = dot(col, vec3(0.33));
    float grain = h12(gl_FragCoord.xy + fract(uTime * 13.0) * 97.0) - 0.5;
    float scan = smoothstep(0.012, 0.0, abs(fract(uv.y * 0.5 - uTime * 0.11) - 0.5)) * 0.06;
    v = v * 1.3 + grain * 0.07 + scan;
    vec3 ph = mix(vec3(0.02, 0.07, 0.03), vec3(0.55, 1.0, 0.6), clamp(v, 0.0, 1.0)) + vec3(0.9, 1.0, 0.85) * max(v - 1.0, 0.0);
    ph *= 0.92 + 0.08 * sin(gl_FragCoord.y * 3.14159);
    col = mix(col, ph, uIR);
  }

  // Through the dome: darker towards the rim.
  if (uDome > 0.0) col *= mix(1.0, smoothstep(0.98, 0.35, r), 0.6 * uDome);

  col = mix(col, uFadeColor, uFade);
  float levels = exp2(uBits) - 1.0;
  col = floor(col * levels + 0.5 + (bayer4(gl_FragCoord.xy) - 0.5) * uDither) / levels;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: new THREE.DepthTexture(4, 4),
      type: THREE.HalfFloatType,
    });
    this.uniforms = {
      tColor: { value: this.rt.texture },
      tDepth: { value: this.rt.depthTexture },
      uTexel: { value: new THREE.Vector2(1 / 4, 1 / 4) },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uBloom: { value: 1 },
      uShaft: { value: 0 },
      uShaftLean: { value: 0.2 },
      uPitch: { value: 0 },
      uYaw: { value: 0 },
      uDome: { value: 0 },
      uIR: { value: 0 },
      uWobble: { value: 0 },
      uFade: { value: 0 },
      uFadeColor: { value: new THREE.Color(0, 0, 0) },
      uBits: { value: 5 },
      uDither: { value: 1 },
      uSnowFlash: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FS,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  setSize(w, h) {
    this.rt.setSize(w, h);
    this.uniforms.uAspect.value = w / h;
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  composite() {
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam);
  }
}

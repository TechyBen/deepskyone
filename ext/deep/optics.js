// The water column: what the light is like at each depth. One set of numbers
// drives the picture (water colour, the daylight on things, how far the
// lamps reach) and the music (each light band is a voice in the pad), so
// what you hear fades the way what you see does.
//
// Real sea water takes red first (gone in the top ~10 m), then orange,
// yellow and green, leaving blue, which is gone too by about 1000 m. The
// falloff lengths below follow clear ocean water (Jerlov type I) loosely,
// stretched a little so each colour lingers long enough to enjoy. The water
// colour itself is a hand-tuned gradient with a little more violet in the
// twilight zone than nature gives you (rule of cool).

import * as THREE from './vendor/three.module.js';

// Six light bands: name, wavelength (nm), display colour, falloff length (m).
export const BANDS = [
  { name: 'red',    nm: 680, rgb: [1.0, 0.16, 0.08], L: 9 },
  { name: 'orange', nm: 610, rgb: [1.0, 0.55, 0.12], L: 24 },
  { name: 'yellow', nm: 575, rgb: [0.95, 0.9, 0.25], L: 55 },
  { name: 'green',  nm: 530, rgb: [0.2, 1.0, 0.45], L: 110 },
  { name: 'cyan',   nm: 485, rgb: [0.1, 0.7, 1.0], L: 230 },
  { name: 'blue',   nm: 445, rgb: [0.3, 0.3, 1.0], L: 330 },
];

// 0..1: how much of a band's daylight is left at a depth (m).
export function band(i, depth) {
  return Math.exp(-Math.max(0, depth) / BANDS[i].L);
}

// The daylight coming down at a depth, as RGB (sum of the bands), scaled by
// the day's sun (0..1).
export function daylight(depth, sun, out = new THREE.Color()) {
  out.setRGB(0, 0, 0);
  for (let i = 0; i < BANDS.length; i++) {
    const b = band(i, depth), c = BANDS[i].rgb;
    out.r += c[0] * b; out.g += c[1] * b; out.b += c[2] * b;
  }
  return out.multiplyScalar(sun * 0.36);
}

// Water colour (fog and open-water background) by depth: hand-tuned stops.
const STOPS = [
  [0, '#46d6dc'], [8, '#22bcd3'], [25, '#1396c8'], [55, '#0b72ba'], [110, '#0a52a6'],
  [200, '#13378c'], [330, '#24257c'], [520, '#2b1764'], [800, '#1a0e45'], [1100, '#0b0a2a'],
  [1600, '#060a1f'], [2600, '#030816'], [4200, '#02070f'], [6500, '#02060b'], [11000, '#010306'],
].map(([d, c]) => [d, new THREE.Color(c)]);

export function waterColour(depth, out = new THREE.Color()) {
  const d = Math.max(0, depth);
  for (let i = 1; i < STOPS.length; i++) {
    if (d <= STOPS[i][0]) {
      const [d0, c0] = STOPS[i - 1], [d1, c1] = STOPS[i];
      // Eased in log depth, so the deep stops don't rush by.
      const t = (Math.log1p(d) - Math.log1p(d0)) / (Math.log1p(d1) - Math.log1p(d0));
      return out.copy(c0).lerp(c1, t * t * (3 - 2 * t));
    }
  }
  return out.copy(STOPS[STOPS.length - 1][1]);
}

// The zones, for the banner, the music's mode and which creatures live where.
export const ZONES = [
  { id: 'surface', name: 'Sunlight Zone', sci: 'Epipelagic', from: 0, to: 200 },
  { id: 'twilight', name: 'Twilight Zone', sci: 'Mesopelagic', from: 200, to: 1000 },
  { id: 'midnight', name: 'Midnight Zone', sci: 'Bathypelagic', from: 1000, to: 4000 },
  { id: 'abyss', name: 'The Abyss', sci: 'Abyssopelagic', from: 4000, to: 6000 },
  { id: 'hadal', name: 'The Trenches', sci: 'Hadalpelagic', from: 6000, to: 11000 },
];
export function zoneAt(depth) {
  for (let i = ZONES.length - 1; i >= 0; i--) if (depth >= ZONES[i].from) return i;
  return 0;
}

// Water temperature (°C): warm mixed layer, the thermocline, then near 2 °C.
export function temperature(depth, surfaceC = 24) {
  const d = Math.max(0, depth);
  if (d < 40) return surfaceC;
  if (d < 1000) return 4 + (surfaceC - 4) * Math.exp(-(d - 40) / 180);
  return 1.6 + 2.4 * Math.exp(-(d - 1000) / 1500);
}

// Pressure in atmospheres: one for the air, one more every 10 m.
export const pressure = depth => 1 + Math.max(0, depth) / 10.06;

// The places to dive: a seabed depth and what's on it.
export const SITES = [
  { id: 'shelf', name: 'Continental Shelf', depth: 180, floor: 'sand', features: ['rocks', 'kelpless'] },
  { id: 'canyon', name: 'Submarine Canyon', depth: 1350, floor: 'mud', features: ['rocks', 'wall'] },
  { id: 'vents', name: 'Hydrothermal Vent Field', depth: 2400, floor: 'basalt', features: ['vents', 'rocks'] },
  { id: 'whalefall', name: 'Abyssal Plain, Whale Fall', depth: 3900, floor: 'ooze', features: ['whalefall', 'nodules'] },
  { id: 'plain', name: 'Abyssal Plain', depth: 4800, floor: 'ooze', features: ['nodules'] },
  { id: 'trench', name: 'Hadal Trench', depth: 10900, floor: 'ooze', features: ['wall', 'rocks'] },
];

// Times of day on deck: sky top, horizon, sun colour and height, sea colour.
export const SKIES = [
  { id: 'morning', name: 'Morning', top: '#5f93d8', horizon: '#e9d6c0', sun: '#fff0d0', elev: 18, az: 60, strength: 1, sea: '#2c6c8e' },
  { id: 'noon', name: 'Noon', top: '#2f6fd0', horizon: '#bcd8ef', sun: '#ffffff', elev: 62, az: 150, strength: 1.15, sea: '#1f6a98' },
  { id: 'sunset', name: 'Sunset', top: '#3a3f86', horizon: '#ff9a62', sun: '#ffb070', elev: 6, az: 250, strength: 0.75, sea: '#2a4a74' },
  { id: 'overcast', name: 'Overcast', top: '#7d8ea0', horizon: '#c5cdd3', sun: '#e8ecef', elev: 40, az: 120, strength: 0.6, sea: '#365e70' },
];

// What lives down there, and how it behaves round the sphere.
//
// Each species has a depth range, a rarity and a `needs`: what it takes to
// get a proper look at it (and log it):
//   any     anything that lets you see it: daylight, a lamp, its own glow
//   dark    it only puts on its light show in the dark: lamps off, red or IR
//   red     shy of light it can see (white, UV): it flees, unless you use red
//           or IR, which it can't see
//   uv      clear or camouflaged, until UV makes it fluoresce
//   white   its colours only come out in white light (comb rows' rainbows)
//   ir      it keeps away from any light at all, and it's warm: IR vision
// What lives near you also leans a little towards what your light suits, so
// changing light changes what you find. Rarer animals turn up less often;
// legendary ones hardly ever.
//
// Posts from people you follow are animals too: glowing in the colour of
// their profile picture, they come close and drift about for a few minutes.
// Click one to read the post.

import * as THREE from './vendor/three.module.js';
import { makeMat } from './shaders.js';
import { fish, jelly, cteno, squid, ray, octo, chain, crawler, mola, cucumber } from './models.js';

export const SPOT_TIME = 1.6;   // seconds in view to spot something new

export const RARITY = {
  common: { w: 1, label: 'Common', col: '#b8c4cf', rank: 0 },
  uncommon: { w: 0.4, label: 'Uncommon', col: '#7fe0a0', rank: 1 },
  rare: { w: 0.13, label: 'Rare', col: '#6fb8ff', rank: 2 },
  veryrare: { w: 0.04, label: 'Very rare', col: '#c890ff', rank: 3 },
  legendary: { w: 0.012, label: 'Legendary', col: '#ffc860', rank: 4 },
};

export const NEEDS = {
  any: 'any light',
  dark: 'lamps off (or red, or IR): it shows off in the dark',
  red: 'red light or IR: it flees light it can see',
  uv: 'UV light: it fluoresces',
  white: 'white light (halogen or LED): its colours',
  ir: 'IR vision: it keeps away from any light, and it is warm',
};

// voice: the instrument it plays in the music (see music.js).
// build: [builder, options]; anim: [type, rate, amp]; mat: material options.
export const SPECIES = [
  // ---- sunlight zone
  { id: 'moonjelly', name: 'Moon jelly', sci: 'Aurelia aurita', d: [0, 200], rarity: 'common', needs: 'any', voice: 'glass',
    build: [jelly, { r: 0.22, h: 0.45, tentacles: 16, tlen: 0.12, arms: 4, armLen: 0.3, col: '#cfe2ee', stomach: '#e8b0d8' }], anim: [2, 0.6, 0.18], mat: { alpha: 0.45 }, speed: 0.15, drift: 1,
    note: 'Four pale rings in its bell are its gonads. It drifts more than it swims.' },
  { id: 'sardines', name: 'Sardine school', sci: 'Sardina pilchardus', d: [0, 150], rarity: 'common', needs: 'any', voice: 'twinkle', school: 34,
    build: [fish, { len: 0.2, col: '#7b9db8', belly: '#e8eef2', h: 0.2, w: 0.1 }], anim: [1, 2.2, 0.08], speed: 2.2,
    note: 'Silver sides flash as the school turns, all at once.' },
  { id: 'turtle', name: 'Green sea turtle', sci: 'Chelonia mydas', d: [0, 90], rarity: 'uncommon', needs: 'any', voice: 'reed',
    build: [ray, { span: 1.3, len: 1.1, col: '#7b8656', belly: '#c8c094', shell: '#5a5a32', head: '#7b8656' }], anim: [3, 0.6, 0.25], speed: 0.8,
    note: 'Named for the green fat under its shell, from a diet of seagrass.' },
  { id: 'manta', name: 'Giant manta ray', sci: 'Mobula birostris', d: [0, 160], rarity: 'rare', needs: 'any', voice: 'whale',
    build: [ray, { span: 6, len: 2.6, col: '#262b34', belly: '#e7e7e2', horns: true, tail: 0.5 }], anim: [3, 0.35, 0.22], speed: 1.4,
    note: 'Wings up to 7 m across. It filters plankton through its gills.' },
  { id: 'mola', name: 'Ocean sunfish', sci: 'Mola mola', d: [0, 400], rarity: 'veryrare', needs: 'any', voice: 'reed',
    build: [mola, { len: 1.8, col: '#8c95a0', belly: '#d6d8da', fin: '#7c8590' }], anim: [1, 0.35, 0.02], speed: 0.6,
    note: 'The heaviest bony fish, over two tonnes, and mostly head.' },
  { id: 'crystal', name: 'Crystal jelly', sci: 'Aequorea victoria', d: [60, 500], rarity: 'uncommon', needs: 'uv', voice: 'glass',
    build: [jelly, { r: 0.18, h: 0.4, tentacles: 24, tlen: 0.5, arms: 0, col: '#d8f4ff', fluorRing: true, rim: false }], anim: [2, 0.5, 0.15], mat: { alpha: 0.22, fluorCol: '#40ff6a' }, speed: 0.12, drift: 1,
    note: 'Its ring of green light gave us green fluorescent protein, GFP.' },
  // ---- twilight zone
  { id: 'lanternfish', name: 'Lanternfish', sci: 'Myctophidae', d: [200, 1000], rarity: 'common', needs: 'any', voice: 'twinkle',
    build: [fish, { len: 0.12, h: 0.24, w: 0.13, col: '#3a4656', belly: '#9aa8b8', photophores: 9, eye: 0.11, blunt: 0.3 }], anim: [1, 2.4, 0.09], mat: { glowCol: '#6fd6ff', glow: 0.6 }, speed: 1.6,
    note: 'No lanterns: rows of tiny lights on its belly, a pattern each species has its own. Maybe the most numerous vertebrates on Earth.' },
  { id: 'hatchet', name: 'Silver hatchetfish', sci: 'Argyropelecus aculeatus', d: [200, 900], rarity: 'common', needs: 'any', voice: 'pluck',
    build: [fish, { len: 0.12, h: 0.7, w: 0.08, col: '#b9c8d8', belly: '#e9f0f8', photophores: 7, eye: 0.12, taper: 2.4 }], anim: [1, 1.8, 0.05], mat: { glowCol: '#5fb4ff', glow: 0.8 }, speed: 0.9,
    note: 'Lights on its belly match the light from above, so it casts no shadow.' },
  { id: 'comb', name: 'Comb jelly', sci: 'Beroe forskalii', d: [0, 1200], rarity: 'uncommon', needs: 'white', voice: 'harp',
    build: [cteno, { len: 0.18, col: '#f0e8f8' }], anim: [0, 1, 0], mat: { alpha: 0.4, iri: 1 }, speed: 0.25, drift: 1,
    note: 'The rainbows are not its own light: rows of beating hairs split white light.' },
  { id: 'firefly', name: 'Firefly squid', sci: 'Watasenia scintillans', d: [200, 600], rarity: 'uncommon', needs: 'dark', voice: 'sparkle',
    build: [squid, { len: 0.22, arms: 8, armLen: 0.5, fins: 0.7, col: '#5a3848', spots: 30, tips: true }], anim: [1, 1.5, 0.04], mat: { glowCol: '#3d9cff', glow: 1, wave: 1, waveK: 40 }, speed: 0.7,
    note: 'Hundreds of tiny lights all over, and three bright ones on each arm tip.' },
  { id: 'barreleye', name: 'Barreleye', sci: 'Macropinna microstoma', d: [500, 900], rarity: 'rare', needs: 'red', voice: 'flute',
    build: [fish, { len: 0.16, col: '#3a3a40', belly: '#58585e', dome: true, eye: 0.02, fin: '#606068' }], anim: [1, 0.6, 0.03], mat: { glowCol: '#7dff9a', glow: 0.25, fluorCol: '#70ffb0' }, speed: 0.15, shy: 1,
    note: 'A clear, fluid-filled head, and green tubular eyes that turn to look up through it.' },
  { id: 'siphono', name: 'Siphonophore', sci: 'Apolemia lanosa', d: [300, 1200], rarity: 'rare', needs: 'dark', voice: 'chain',
    build: [chain, { n: 28, spacing: 0.55, bead: 0.1, col: '#e8d8ff', fringe: true }], anim: [1, 0.25, 0.02], mat: { glowCol: '#4fa8ff', glow: 1, wave: 1, waveK: 1.3, alpha: 0.7 }, speed: 0.25, len: 15,
    note: 'Not one animal but a colony of clones working as one. Some are longer than a blue whale.' },
  { id: 'glassocto', name: 'Glass octopus', sci: 'Vitreledonella richardi', d: [200, 1000], rarity: 'rare', needs: 'uv', voice: 'flute',
    build: [octo, { len: 0.4, col: '#e6f4ff' }], anim: [3, 0.5, 0.15], mat: { alpha: 0.2, fluorCol: '#70d8ff' }, speed: 0.3,
    note: 'See-through except for its eyes, its gut and its optic nerve.' },
  { id: 'giantsquid', name: 'Giant squid', sci: 'Architeuthis dux', d: [300, 1100], rarity: 'legendary', needs: 'red', voice: 'choir',
    build: [squid, { len: 3.2, arms: 8, armLen: 0.9, tentacles: 2.6, fins: 0.6, col: '#a8422c', armCol: '#b85a42', eye: 0.09, eyeCol: '#1a1a20' }], anim: [1, 0.3, 0.03], speed: 0.8, shy: 1,
    note: 'Eyes the size of dinner plates, the biggest in the animal kingdom. First filmed alive in its home in 2004.' },
  // ---- midnight zone
  { id: 'angler', name: 'Humpback anglerfish', sci: 'Melanocetus johnsonii', d: [900, 3500], rarity: 'uncommon', needs: 'dark', voice: 'lure',
    build: [fish, { len: 0.18, h: 0.75, w: 0.5, col: '#18181c', belly: '#202024', lure: true, fangs: true, tail: 'round', taper: 0.9, eye: 0.03 }], anim: [1, 0.5, 0.03], mat: { glowCol: '#a8fff0', glow: 1 }, speed: 0.12,
    note: 'Its lure glows with bacteria that live in it, and the female is the one you see.' },
  { id: 'vampire', name: 'Vampire squid', sci: 'Vampyroteuthis infernalis', d: [600, 1300], rarity: 'rare', needs: 'dark', voice: 'breath',
    build: [squid, { len: 0.28, arms: 8, armLen: 0.7, fins: 0.5, web: true, col: '#5a1820', webCol: '#3a0c14', tips: true, eye: 0.08, eyeCol: '#2050ff', eyeMask: [0.4, 0, 0] }], anim: [1, 0.4, 0.04], mat: { glowCol: '#4ab0ff', glow: 1 }, speed: 0.35, shy: 0.7,
    note: 'Not a vampire at all: it eats drifting marine snow, and turns its cloak inside out when scared.' },
  { id: 'atolla', name: 'Atolla jelly', sci: 'Atolla wyvillei', d: [900, 4000], rarity: 'uncommon', needs: 'dark', voice: 'alarm',
    build: [jelly, { r: 0.12, h: 0.35, tentacles: 20, tlen: 0.2, arms: 0, col: '#8a1018', rim: true, stomach: '#5a0810' }], anim: [2, 0.7, 0.12], mat: { glowCol: '#3a8cff', glow: 1, wave: 1, waveK: 8 }, speed: 0.12, drift: 1,
    note: 'The alarm jelly: attacked, it spins a ring of blue light to call bigger hunters.' },
  { id: 'gulper', name: 'Gulper eel', sci: 'Eurypharynx pelecanoides', d: [1000, 3000], rarity: 'rare', needs: 'red', voice: 'low',
    build: [fish, { len: 0.8, h: 0.08, w: 0.06, col: '#121214', tail: 'whip', tailGlow: true, jaw: 0.25, dorsal: false, pectoral: false, eye: 0.01 }], anim: [1, 0.5, 0.12], mat: { glowCol: '#ff6aa8', glow: 1 }, speed: 0.4, shy: 1,
    note: 'Its mouth is far bigger than its body. The tail tip glows pink.' },
  { id: 'loosejaw', name: 'Stoplight loosejaw', sci: 'Malacosteus niger', d: [600, 4000], rarity: 'uncommon', needs: 'red', voice: 'pluck',
    build: [fish, { len: 0.24, h: 0.16, w: 0.1, col: '#141416', cheek: '#ff2a18', fangs: true, photophores: 4, eye: 0.04 }], anim: [1, 1, 0.07], mat: { glowCol: '#ff3020', glow: 0.9 }, speed: 0.6, shy: 0.8,
    note: 'It hunts with a red searchlight that almost nothing else down here can see. Like your red lamp.' },
  { id: 'spermwhale', name: 'Sperm whale', sci: 'Physeter macrocephalus', d: [300, 2200], rarity: 'veryrare', needs: 'ir', voice: 'clicks',
    build: [fish, { len: 13, h: 0.18, w: 0.16, col: '#4a4c52', belly: '#5c5e64', tail: 'fluke', dorsal: false, whaleHead: true, blunt: 1, eye: 0.01, taper: 1.2 }], anim: [1, 0.15, 0.04], mat: { heat: 0.95 }, speed: 1.6, shy: 1, warm: 1,
    note: 'It dives over 2 km to hunt squid in the dark, by sound, and comes back up to breathe.' },
  { id: 'chicken', name: 'Swimming sea cucumber', sci: 'Enypniastes eximia', d: [500, 6000], rarity: 'rare', needs: 'any', voice: 'breath',
    build: [cucumber, { len: 0.32, col: '#e0606c', gut: '#8a1828', web: '#f08890' }], anim: [1, 0.5, 0.06], mat: { alpha: 0.55, glowCol: '#4080ff', glow: 0.25 }, speed: 0.2,
    note: 'The headless chicken monster: a sea cucumber that swims, red and see-through.' },
  // ---- the abyss and the trenches
  { id: 'dumbo', name: 'Dumbo octopus', sci: 'Grimpoteuthis', d: [2000, 7000], rarity: 'uncommon', needs: 'any', voice: 'soft',
    build: [octo, { len: 0.3, col: '#f0a8a0', fin: '#f8c0b8' }], anim: [3, 0.6, 0.35], speed: 0.25,
    note: 'Flaps its ear-like fins to hover. The deepest-living octopus known.' },
  { id: 'snailfish', name: 'Hadal snailfish', sci: 'Pseudoliparis swirei', d: [6000, 8300], rarity: 'common', needs: 'any', voice: 'soft',
    build: [fish, { len: 0.25, h: 0.22, w: 0.16, col: '#f0d8d8', tail: 'round', taper: 1.1, eye: 0.03, fin: '#f6e0e0' }], anim: [1, 0.7, 0.06], mat: { alpha: 0.7 }, speed: 0.3,
    note: 'Soft, pink and see-through, and the deepest fish ever filmed, at 8.3 km.' },
  { id: 'amphipods', name: 'Amphipod swarm', sci: 'Hirondellea gigas', d: [6000, 11000], rarity: 'common', needs: 'any', voice: 'tick', school: 20, attracted: 1,
    build: [crawler, { len: 0.06, kind: 'amphipod', col: '#e8dccc' }], anim: [1, 3, 0.05], speed: 0.6,
    note: 'They swarm to anything that falls in, and digest wood with enzymes of their own.' },
  { id: 'supergiant', name: 'Supergiant amphipod', sci: 'Alicella gigantea', d: [4800, 10000], rarity: 'rare', needs: 'any', voice: 'tick', attracted: 1,
    build: [crawler, { len: 0.34, kind: 'amphipod', col: '#f2e2d2', mask: [0, 0.2, 0.1] }], anim: [1, 1.2, 0.05], speed: 0.4,
    note: 'A shrimp-like amphipod as long as your forearm.' },
  { id: 'leviathan', name: 'Lantern Leviathan', sci: 'legend only, never confirmed', d: [7500, 11000], rarity: 'legendary', needs: 'dark', voice: 'choir',
    build: [chain, { n: 60, spacing: 0.9, bead: 0.35, col: '#c8f0ff', fluor: true, fringe: true }], anim: [1, 0.12, 0.04], mat: { glowCol: '#5ffff0', glow: 1, wave: 1, waveK: 0.5, fluorCol: '#ffe060' }, speed: 0.5, len: 54,
    note: 'Trench pilots’ tale: a chain of lights longer than a ship, seen only with the lamps out. You saw it.' },
  // ---- on the bottom (only near the seabed)
  { id: 'seapig', name: 'Sea pig', sci: 'Scotoplanes globosa', d: [1000, 6000], rarity: 'common', needs: 'any', voice: 'tick', floor: 1, herd: 4,
    build: [crawler, { len: 0.15, kind: 'pig', col: '#e8b8c4' }], anim: [0, 1, 0], mat: { alpha: 0.85 }, speed: 0.05,
    note: 'Sea cucumbers that walk on water-filled legs, in herds, eating the mud.' },
  { id: 'tripod', name: 'Tripod fish', sci: 'Bathypterois grallator', d: [900, 4800], rarity: 'common', needs: 'any', voice: 'tick', floor: 1, stand: 0.18,
    build: [fish, { len: 0.32, h: 0.14, w: 0.1, col: '#3a3634', fin: '#8a827a', tripod: true, eye: 0.02 }], anim: [0, 1, 0], speed: 0,
    note: 'Stands on three stilts facing the current, waiting for food to drift into it.' },
  { id: 'isopod', name: 'Giant isopod', sci: 'Bathynomus giganteus', d: [170, 2500], rarity: 'uncommon', needs: 'any', voice: 'tick', floor: 1, attracted: 0.5,
    build: [crawler, { len: 0.4, kind: 'isopod', col: '#c8b8a8' }], anim: [0, 1, 0], speed: 0.08,
    note: 'A woodlouse the size of a cat. It can go years without eating.' },
  { id: 'yeti', name: 'Yeti crab', sci: 'Kiwa hirsuta', d: [2000, 2600], rarity: 'uncommon', needs: 'ir', voice: 'tick', floor: 1, site: 'vents', herd: 3,
    build: [crawler, { len: 0.15, kind: 'crab', col: '#f0ece2', fur: '#e8e0c8' }], anim: [0, 1, 0], mat: { heat: 0.45, fluorCol: '#e0ff80' }, speed: 0.04, shy: 0.6, warm: 1,
    note: 'It farms bacteria in the hairs of its arms, waving them in the warm vent water.' },
  { id: 'scalyfoot', name: 'Scaly-foot snail', sci: 'Chrysomallon squamiferum', d: [2000, 2900], rarity: 'rare', needs: 'uv', voice: 'glass', floor: 1, site: 'vents',
    build: [crawler, { len: 0.06, kind: 'snail', col: '#3a3024', shell: '#5a4a34' }], anim: [0, 1, 0], mat: { fluorCol: '#ffc840', heat: 0.3 }, speed: 0.01,
    note: 'The only animal known to build armour of iron: its foot is covered in iron-sulphide scales.' },
  { id: 'hagfish', name: 'Hagfish', sci: 'Myxine glutinosa', d: [100, 4000], rarity: 'common', needs: 'any', voice: 'low', floor: 1, site: 'whalefall', herd: 3, hover: 0.8,
    build: [fish, { len: 0.5, h: 0.08, w: 0.07, col: '#c8a0a0', tail: 'round', dorsal: false, pectoral: false, taper: 0.5, eye: 0.005 }], anim: [1, 1.4, 0.12], speed: 0.3,
    note: 'First to a whale fall. It makes litres of slime in seconds when grabbed.' },
];
export const speciesById = id => SPECIES.find(s => s.id === id);

// Posts are animals too: which kinds, picked per author.
const MESSENGERS = [
  { build: [jelly, { r: 0.2, h: 0.5, tentacles: 14, tlen: 0.6, arms: 4, armLen: 0.4, col: '#ffffff', rim: true, spots: 8 }], anim: [2, 0.6, 0.16], mat: { alpha: 0.6 }, voice: 'post' },
  { build: [cteno, { len: 0.26, col: '#ffffff', glowRows: true }], anim: [0, 1, 0], mat: { alpha: 0.6, iri: 0.7 }, voice: 'post' },
  { build: [squid, { len: 0.35, arms: 8, armLen: 0.5, fins: 0.7, col: '#e8e8f0', tips: true, spots: 12 }], anim: [1, 1, 0.04], mat: { wave: 1, waveK: 12 }, voice: 'post' },
  { build: [chain, { n: 12, spacing: 0.3, bead: 0.07, col: '#ffffff' }], anim: [1, 0.4, 0.03], mat: { wave: 1, waveK: 2 }, voice: 'post' },
];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
const geoCache = new Map();
function geoFor(key, build) {
  if (!geoCache.has(key)) geoCache.set(key, build[0](build[1]));
  return geoCache.get(key);
}

// A specimen for the viewer: the species' model and material, on its own
// (a few bodies for a school or herd).
export function specimen(spec) {
  const geo = geoFor(spec.id, spec.build);
  const [anim, rate, amp] = spec.anim;
  const mat = makeMat({ anim, rate, amp, len: (geo.boundingSphere?.radius || 1) * 2, transparent: true, depthWrite: (spec.mat?.alpha ?? 1) > 0.8, ...(spec.mat || {}) });
  const g = new THREE.Group();
  const n = Math.min(7, spec.school || spec.herd || 1);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat);
    if (n > 1) {
      const r = geo.boundingSphere.radius * 2.2, a = i / n * Math.PI * 2;
      m.position.set(Math.cos(a) * r * (i ? 1 : 0), spec.floor ? 0 : Math.sin(i * 1.7) * r * 0.4, Math.sin(a) * r * (i ? 1 : 0));
      if (spec.floor) m.rotation.y = a;
    }
    g.add(m);
  }
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  for (const m of g.children) m.position.sub(centre);
  return { group: g, mat, radius: Math.max(size.x, size.y, size.z) / 2 || 0.5 };
}

// One animal (or one school, as one object with several bodies).
class Creature {
  constructor(spec, scene, pos, { post = null, colour = null } = {}) {
    this.spec = spec;
    this.post = post;
    this.group = new THREE.Group();
    const geo = geoFor(spec.geoKey || spec.id, spec.build);
    const [anim, rate, amp] = spec.anim;
    this.mat = makeMat({ anim, rate, amp, len: (geo.boundingSphere?.radius || 1) * 2, transparent: true, depthWrite: (spec.mat?.alpha ?? 1) > 0.8, ...(spec.mat || {}) });
    if (colour) {
      this.mat.uniforms.uGlowCol.value.copy(colour);
      this.mat.uniforms.uCol.value.copy(colour).lerp(new THREE.Color(1, 1, 1), 0.5);
      this.mat.uniforms.uGlow.value = 1;
      this.mat.uniforms.uFluorCol.value.copy(colour);
    }
    this.baseGlow = this.mat.uniforms.uGlow.value;
    this.baseAlpha = this.mat.uniforms.uAlpha.value;
    const n = spec.school || spec.herd || 1;
    this.bodies = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, this.mat);
      if (n > 1) {
        const spread = spec.school ? 1.4 + n * 0.04 : 1.2;
        m.position.set((Math.random() - 0.5) * spread * 2, (Math.random() - 0.5) * spread * (spec.floor ? 0 : 1), (Math.random() - 0.5) * spread * 2);
        m.userData.off = m.position.clone();
        m.userData.ph = Math.random() * 10;
        m.rotation.y = spec.floor ? Math.random() * 6.3 : 0;
      }
      this.group.add(m);
      this.bodies.push(m);
    }
    // Rule of cool: small animals are shown bigger than life (up to 4x), so
    // a 12 cm lanternfish is more than a speck through the window.
    const size = (geo.boundingSphere?.radius || 0.5) * 2;
    this.scale = THREE.MathUtils.clamp(1.0 / size, 1, n > 1 ? 2.5 : 4) ** 0.85;
    this.group.scale.setScalar(this.scale);
    this.radius = (geo.boundingSphere?.radius || 0.5) * this.scale * (n > 1 ? 2.5 : 1);
    this.group.position.copy(pos);
    this.vel = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.3, (Math.random() - 0.5)).normalize().multiplyScalar(spec.speed || 0.1);
    this.target = pos.clone();
    this.retarget = 0;
    this.fear = 0;
    this.fleeing = false;
    this.seen = 0;          // seconds seen properly (for logging)
    this.lit = 0;           // 0..1 how well you can see it right now
    this.flash = 0;
    this.fade = 0;          // fades in when it arrives
    this.age = 0;
    this.life = post ? 150 + Math.random() * 120 : 60 + Math.random() * 120;
    this.dead = false;
    this.phase = Math.random() * 100;
    scene.add(this.group);
  }

  dispose(scene) {
    scene.remove(this.group);
    this.mat.dispose();
  }
}

export class Fauna {
  constructor(scene, { log, saveLog, onDiscover }) {
    this.scene = scene;
    this.list = [];
    this.log = log;            // { id: { at, depth, n } }
    this.saveLog = saveLog;
    this.onDiscover = onDiscover;
    this.spawnTimer = 0;
    this.legendTimer = 20;
    this.posts = [];           // waiting posts
    this.people = {};
    this.colours = {};
    this.marks = {};
    this.seabed = null;
    this.site = null;
    this.forced = null;
  }

  clear() {
    for (const c of this.list) c.dispose(this.scene);
    this.list = [];
    this.spotting = null;
  }

  // A post becomes an animal near you soon.
  arrive(p) {
    this.posts.push(p);
    if (this.posts.length > 40) this.posts.splice(0, this.posts.length - 40);
  }

  colourFor(did) {
    const c = this.colours[did];
    if (c) return new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);
    return new THREE.Color().setHSL((hashStr(did) % 360) / 360, 0.75, 0.6);
  }

  // How well a point can be seen at the moment, roughly as the shaders light
  // it: daylight, the lamps (and what's in their cone), its own glow.
  visibility(c, ctx) {
    const p = c.group.position, s = c.spec;
    const d = _v.subVectors(p, ctx.eye).length();
    const day = ctx.daylum * Math.exp(-d * 0.02);
    let lamp = 0, uv = 0, ir = 0;
    const L = ctx.light;
    if (L.pow > 0 || L.uv > 0 || L.ir > 0) {
      const cos = _w.copy(_v).normalize().dot(ctx.lookDir);
      const spot = THREE.MathUtils.smoothstep(cos, L.cos[1] - 0.06, L.cos[0]);
      const spread = 1 / (1 + 0.003 * d * d);
      const k = L.id === 'red' ? 0.2 : 0.055;
      lamp = L.pow * spot * spread * Math.exp(-k * d) * ctx.level * 6;
      uv = L.uv * spot * spread * Math.exp(-0.045 * d) * ctx.level * 6;
      ir = L.ir * spot * Math.exp(-0.06 * d) / (1 + 0.004 * d * d) * ctx.level * 3;
    }
    const glow = c.mat.uniforms.uGlow.value * (s.mat?.glowCol || c.post ? 1 : 0) * Math.exp(-d * 0.03) * 1.5;
    return { d, day, lamp, uv, ir, glow };
  }

  update(dt, ctx) {
    // ctx: eye, lookDir, depth, light, level, daylum, camera, frustum, view (dome)
    this.ctx = ctx;
    const { depth } = ctx;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) { this.spawnTimer = 1.2; this.spawn(ctx); }
    const scare = ctx.light.scare * ctx.level;
    for (const c of this.list) {
      const s = c.spec, g = c.group, u = c.mat.uniforms;
      c.age += dt;
      const toEye = _v.subVectors(ctx.eye, g.position);
      const dist = toEye.length();
      // Light reactions: animals that mind light flee a lamp they can see
      // when it's on them; attracted ones come closer.
      const vis = this.visibility(c, ctx);
      const inBeam = vis.lamp + vis.uv * 0.5;
      if ((s.shy ?? 0.15) > 0 && scare > 0 && inBeam > 0.08) c.fear += dt * scare * (s.shy ?? 0.15) * 2.2;
      else c.fear = Math.max(0, c.fear - dt * 0.3);
      if (c.fear > 1 && !c.fleeing) { c.fleeing = true; c.life = Math.min(c.life, c.age + 14); }
      // 'dark' animals put on their show when it's dark round them.
      if (s.needs === 'dark' && !c.post) {
        const dark = ctx.light.id === 'off' || ctx.light.id === 'red' || ctx.light.id === 'ir' ? 1 : 0.12;
        u.uGlow.value += (this.base(c) * dark - u.uGlow.value) * Math.min(1, dt * 1.5);
      }
      // UV animals are see-through until UV light finds them.
      if (s.needs === 'uv') u.uAlpha.value = Math.min(1, c.baseAlpha + vis.uv * 0.8);
      // Movement.
      if (s.floor) this.crawl(c, dt);
      else this.swim(c, dt, ctx, dist);
      // Arrive and leave by fading (dithered).
      const leaving = c.age > c.life;
      c.fade = THREE.MathUtils.clamp(c.fade + dt * (leaving ? -0.4 : 0.5), 0, 1);
      if (s.needs !== 'uv') u.uAlpha.value = c.baseAlpha * c.fade;
      else u.uAlpha.value *= c.fade;
      if ((leaving && c.fade <= 0) || dist > 95) c.dead = true;
      // Flashes (notes) fade.
      c.flash = Math.max(0, c.flash - dt * 2.5);
      u.uFlash.value = c.flash;
      // How well you can see it, by what it needs.
      c.lit = this.seenBy(c, vis, ctx);
      c.dist = dist;
      const onScreen = this.onScreen(c, ctx);
      c.onScreen = onScreen;
      // Spotting (only the one you clicked): keep it in view, lit, a moment.
      if (c === this.spotting) {
        if (onScreen && c.lit > 0.12 && dist < (s.len || 0) + 42) c.seen += dt * Math.min(1, 0.4 + c.lit * 1.5);
        else c.lost += dt;
        if (c.seen >= SPOT_TIME) { this.spotting = null; this.discover(c); this.onSpotted?.(c); }
        else if (c.lost > 3 || c.fleeing && c.lost > 1) { this.spotting = null; this.onLost?.(c); }
      }
    }
    if (this.spotting?.dead) { this.onLost?.(this.spotting); this.spotting = null; }
    const before = this.list.length;
    this.list = this.list.filter(c => { if (c.dead) c.dispose(this.scene); return !c.dead; });
    return before - this.list.length;
  }

  base(c) { return c.spec.mat?.glow ?? 1; }

  seenBy(c, v, ctx) {
    const s = c.spec, L = ctx.light.id;
    const lightSeen = Math.min(1, v.day * 2 + v.lamp);
    if (c.post) return Math.min(1, v.glow + lightSeen);
    switch (s.needs) {
      case 'dark': return (L === 'off' || L === 'red' || L === 'ir') ? Math.min(1, v.glow + (L === 'ir' ? v.ir : 0) + (L === 'red' ? v.lamp : 0)) : 0;
      case 'red': return c.fleeing ? 0 : (L === 'red' ? Math.min(1, v.lamp + v.glow * 0.5) : L === 'ir' ? Math.min(1, v.ir) : 0);
      case 'uv': return L === 'uv' ? Math.min(1, v.uv * 1.5) : 0;
      case 'white': return (L === 'halogen' || L === 'led') ? Math.min(1, v.lamp) : v.day > 0.4 ? v.day : 0;
      case 'ir': return L === 'ir' ? Math.min(1, v.ir + 0.6 * Math.exp(-v.d * 0.02)) : 0;
      default: return Math.min(1, lightSeen + v.glow + (L === 'ir' ? v.ir : 0) + (L === 'uv' ? v.uv * 0.6 : 0));
    }
  }

  onScreen(c, ctx) {
    return ctx.frustum.intersectsSphere(new THREE.Sphere(c.group.position, c.radius + 0.5));
  }

  spot(c) {
    this.spotting = c;
    c.seen = 0; c.lost = 0;
  }

  discover(c) {
    c.logged = true;
    const s = c.spec, first = !this.log[s.id];
    const e = this.log[s.id] || (this.log[s.id] = { at: Date.now(), depth: Math.round(this.ctx.depth), n: 0 });
    e.n++;
    this.saveLog();
    this.onDiscover?.(s, first, c);
  }

  swim(c, dt, ctx, dist) {
    const s = c.spec, g = c.group;
    const sp = (s.speed || 0.1) * (c.fleeing ? 3.5 : 1);
    c.retarget -= dt;
    if (c.fleeing) {
      // Away from the sphere, and a bit down or up.
      c.target.copy(g.position).sub(ctx.eye).setY(0).normalize().multiplyScalar(80).add(g.position);
    } else if (c.retarget <= 0) {
      c.retarget = 6 + Math.random() * 10;
      // Wander round the sphere at a comfortable distance (closer for small
      // ones, for posts, and for those drawn to the lamps).
      const pull = (s.attracted && ctx.light.pow > 0 ? s.attracted : 0) + (c.post ? 0.6 : 0);
      const r = THREE.MathUtils.lerp(6 + Math.random() * 16 + (s.len || 0) * 0.6, 4 + Math.random() * 5, pull);
      // Mostly somewhere in front of you, so they pass through the view.
      const ahead0 = Math.atan2(ctx.lookDir.z, ctx.lookDir.x);
      const a = Math.random() < 0.75 ? ahead0 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
      // Posts like to be where you're looking.
      const ahead = c.post ? _w.copy(ctx.lookDir).multiplyScalar(r * 0.8) : _w.set(0, 0, 0);
      c.target.set(ctx.eye.x + Math.cos(a) * r * (c.post ? 0.5 : 1) + ahead.x, ctx.eye.y + (Math.random() - 0.5) * 14 + ahead.y * 0.5, ctx.eye.z + Math.sin(a) * r * (c.post ? 0.5 : 1) + ahead.z);
      if (this.seabed) this.seabed.keepOut(c.target, 3);
    }
    if (s.drift) {
      // Jellies: mostly carried; a gentle pulse upward.
      _v.subVectors(c.target, g.position).multiplyScalar(0.02);
      c.vel.lerp(_v.clampLength(0, sp), dt * 0.3);
    } else {
      _v.subVectors(c.target, g.position);
      if (_v.lengthSq() > 1) c.vel.lerp(_v.normalize().multiplyScalar(sp), Math.min(1, dt * (c.fleeing ? 2 : 0.4)));
    }
    // Keep a little way off the sphere itself.
    const toMe = _w.subVectors(g.position, ctx.eye), dm = toMe.length();
    if (dm < 2.5 + c.radius) c.vel.addScaledVector(toMe.normalize(), dt * 2);
    g.position.addScaledVector(c.vel, dt);
    if (this.seabed) {
      const oy = g.position.y;
      this.seabed.keepOut(g.position, 1 + c.radius);
      if (g.position.y > oy) c.vel.y = Math.abs(c.vel.y);
    }
    // Face the way it's going (jellies stay upright, with a little tilt).
    if (s.drift || s.build[0] === octo) {
      g.rotation.x = Math.sin(c.age * 0.3 + c.phase) * 0.12;
      g.rotation.z = Math.cos(c.age * 0.25 + c.phase) * 0.12;
    } else if (c.vel.lengthSq() > 1e-4) {
      _m.lookAt(_v.set(0, 0, 0), c.vel, THREE.Object3D.DEFAULT_UP);
      const q = new THREE.Quaternion().setFromRotationMatrix(_m);
      // lookAt points -z at the target for this form; turn the head (+z) there.
      q.multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI));
      g.quaternion.slerp(q, Math.min(1, dt * 2));
    }
    // Schools: each fish weaves round its place.
    if (c.bodies.length > 1 && !s.floor) {
      for (const m of c.bodies) {
        const o = m.userData.off, ph = m.userData.ph + c.age;
        m.position.set(o.x + Math.sin(ph * 0.7) * 0.4, o.y + Math.sin(ph * 1.1) * 0.25, o.z + Math.cos(ph * 0.5) * 0.4);
      }
    }
  }

  crawl(c, dt) {
    const s = c.spec, g = c.group;
    if (!this.seabed) { c.dead = true; return; }
    if (s.speed > 0) {
      c.retarget -= dt;
      if (c.retarget <= 0) { c.retarget = 8 + Math.random() * 8; c.heading = Math.random() * Math.PI * 2; }
      const flee = c.fleeing ? 6 : 1;
      if (c.fleeing) c.heading = Math.atan2(g.position.x - this.ctx.eye.x, g.position.z - this.ctx.eye.z);
      g.position.x += Math.sin(c.heading ?? 0) * s.speed * flee * dt;
      g.position.z += Math.cos(c.heading ?? 0) * s.speed * flee * dt;
      g.rotation.y += ((c.heading ?? 0) - g.rotation.y) * dt;
      if (c.ledge != null) this.seabed.ravine.clampLedge(g.position, c.ledge);
    }
    for (const m of c.bodies) {
      const wx = g.position.x + m.position.x, wz = g.position.z + m.position.z;
      m.position.y = this.seabed.heightAt(wx, wz) - g.position.y + (s.stand ?? 0.04) + (s.hover ? 0.3 + Math.sin(c.age + m.userData.ph) * 0.3 : 0);
    }
  }

  // Spawning: keep a few animals round you, picked by depth, rarity and a
  // lean towards what your current light suits.
  spawn(ctx) {
    const { depth } = ctx;
    // The bottom, or one of the canyon's ledges, close enough for crawlers.
    const nearBottom = this.seabed && (ctx.eye.y - this.seabed.bottomAt(ctx.eye.x, ctx.eye.z)) < 45;
    const ledge = this.seabed && !nearBottom ? this.seabed.ravine.ledgeNear(depth, 45) : -1;
    const nearFloor = nearBottom || ledge >= 0;
    const wild = this.list.filter(c => !c.post);
    const zoneCap = depth < 200 ? 9 : depth < 1000 ? 9 : depth < 4000 ? 7 : 6;
    const floorCount = wild.filter(c => c.spec.floor).length;
    // Posts first: up to 8 at a time.
    const postCount = this.list.length - wild.length;
    if (this.posts.length && postCount < 8 && ctx.under) {
      const p = this.posts.shift();
      if (!this.list.some(c => c.post?.rkey === p.rkey)) this.spawnPost(p, ctx);
    }
    if (!ctx.under) return;
    if (wild.length - floorCount < zoneCap) {
      const s = this.pick(depth, ctx, false);
      if (s) this.spawnOne(s, ctx);
    }
    if (nearFloor && floorCount < 6) {
      const s = this.pick(depth, ctx, true, ledge >= 0);
      if (s) this.spawnOne(s, ctx, ledge);
    }
  }

  // onLedge: no vent or whale-fall animals (they stay at the bottom).
  pick(depth, ctx, floor, onLedge = false) {
    const L = ctx.light.id;
    const suits = { dark: ['off', 'red', 'ir'], red: ['red', 'ir'], uv: ['uv'], white: ['halogen', 'led'], ir: ['ir'], any: [] };
    const cands = [];
    let total = 0;
    this.legendTimer -= 1.2;
    for (const s of SPECIES) {
      if (!!s.floor !== floor) continue;
      if (depth < s.d[0] - 30 || depth > s.d[1] + 30) continue;
      if (s.site && (onLedge || !(this.site?.features || []).includes(s.site))) continue;
      if (this.list.some(c => c.spec === s && !c.post)) continue;
      if (s.rarity === 'legendary') {
        if (this.legendTimer > 0 || this.list.some(c => c.spec.rarity === 'legendary')) continue;
      }
      let w = RARITY[s.rarity].w;
      if (suits[s.needs]?.includes(L)) w *= 2.2;
      if (!this.log[s.id]) w *= 1.4;
      if (this.forced === s.id) w = 1e6;
      cands.push([s, w]);
      total += w;
    }
    if (this.legendTimer <= 0) this.legendTimer = 30;
    if (!cands.length) return null;
    let r = Math.random() * total;
    for (const [s, w] of cands) if ((r -= w) <= 0) { if (this.forced === s.id) this.forced = null; return s; }
    return cands[cands.length - 1][0];
  }

  spawnOne(s, ctx, ledge = -1) {
    const p = new THREE.Vector3();
    if (s.floor && ledge >= 0) {
      this.seabed.ravine.spotOn(ledge, ctx.eye, p);
    } else if (s.floor) {
      const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 22;
      p.set(ctx.eye.x + Math.cos(a) * r, 0, ctx.eye.z + Math.sin(a) * r);
      // Vent and whale-fall animals stay by their vents and bones.
      if (s.site === 'vents' && this.seabed.vents.length) {
        const v = this.seabed.vents[Math.floor(Math.random() * this.seabed.vents.length)].base;
        p.set(v.x + (Math.random() - 0.5) * 7, 0, v.z + (Math.random() - 0.5) * 7);
      } else if (s.site === 'whalefall' && this.seabed.whale) {
        p.set(this.seabed.whale.x + (Math.random() - 0.5) * 10, 0, this.seabed.whale.z + (Math.random() - 0.5) * 10);
      }
      p.y = this.seabed.bottomAt(p.x, p.z) + 0.2;
    } else {
      // Out of the gloom: somewhere round you, a bit beyond what you can see.
      const a0 = Math.atan2(ctx.lookDir.z, ctx.lookDir.x);
      const a = Math.random() < 0.6 ? a0 + (Math.random() - 0.5) * 2.2 : Math.random() * Math.PI * 2, r = 16 + Math.random() * 18 + (s.len || 0) * 0.5;
      p.set(ctx.eye.x + Math.cos(a) * r, ctx.eye.y + (Math.random() - 0.5) * 24, ctx.eye.z + Math.sin(a) * r);
      if (this.seabed) this.seabed.keepOut(p, 4);
      p.y = Math.min(p.y, -2);
    }
    const c = new Creature(s, this.scene, p);
    if (s.floor) { c.life = 400; c.fade = 0; if (ledge >= 0) c.ledge = ledge; }
    this.list.push(c);
    return c;
  }

  // Testing: one of a species, `dist` metres in front of you.
  show(id, dist = 8) {
    const s = SPECIES.find(x => x.id === id);
    const ctx = this.ctx;
    if (!s || !ctx) return null;
    const c = this.spawnOne(s, ctx);
    if (!s.floor) c.group.position.copy(ctx.eye).addScaledVector(ctx.lookDir, dist);
    c.target.copy(c.group.position);
    c.retarget = 30;
    c.fade = 1;
    return c;
  }

  spawnPost(post, ctx) {
    const h = hashStr(post.did), kind = MESSENGERS[h % MESSENGERS.length];
    const spec = { ...kind, id: `post:${post.did}`, geoKey: `post${h % MESSENGERS.length}`, name: 'A post', needs: 'any', speed: 0.5, post: true };
    const a = Math.atan2(ctx.lookDir.z, ctx.lookDir.x) + (Math.random() - 0.5) * 1.4;
    const p = new THREE.Vector3(ctx.eye.x + Math.cos(a) * 26, ctx.eye.y + (Math.random() - 0.5) * 10, ctx.eye.z + Math.sin(a) * 26);
    if (this.seabed) this.seabed.keepOut(p, 4);
    p.y = Math.min(p.y, -3);
    const c = new Creature(spec, this.scene, p, { post, colour: this.colourFor(post.did) });
    spec.build = kind.build;
    // Read ones glow softer.
    if (this.marks[post.rkey]) c.mat.uniforms.uGlow.value = c.baseGlow = 0.35;
    // Each author sings in their own pitch.
    c.pitch = h % 7;
    this.list.push(c);
  }
}

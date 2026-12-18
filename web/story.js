// Edukasi Jaka: Sendok Bintang Neutron. Formula Ricks: paradoks -> ditertawakan -> gagal x2 -> mekanisme -> punchline.
// LOCK SOLID: kaki sole persis di plaza y=0.08; semua objek berjarak jelas, tidak tembus/clipping.
export const FPS = 30, TOTAL = 1920, DECK = 0.08;
export const SHOTS = [{ id: 'glide', a: 0, b: 1919, light: 'siang' }];
export const shotAt = () => SHOTS[0];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ramp = (f, a, b) => clamp((f - a) / (b - a));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t)).toString(16).padStart(2, '0')).join('');

export const LIGHTS = {
  siang: { az: 55, el: 38, sky: '#d8e8f8', ground: '#5a6a4a', hemi: 1.3, sun: '#ffe9c0', sunI: 2.9, fog: '#cfe0ee', fogNear: 60, fogFar: 520,
    skyTop: '#3f7fc4', skyHor: '#d8ecf6', sunDisc: '#fff3d0', sunSize: 0.0035, sat: 1.12, gain: '#fff4e6', waterDeep: '#2c6c8c', waterShal: '#5aaec4',
    glint: '#ffe2a8', vig: 0.18, shadowExt: 20 },
  senja: { az: 78, el: 14, sky: '#f2c9a0', ground: '#4a4238', hemi: 0.95, sun: '#ffb060', sunI: 2.4, fog: '#e8b490', fogNear: 55, fogFar: 480,
    skyTop: '#4a5a9e', skyHor: '#ff9a4e', sunDisc: '#ffd9a0', sunSize: 0.006, sat: 1.18, gain: '#ffe8d0', waterDeep: '#2c5c7c', waterShal: '#5a9ec4',
    glint: '#ffb060', vig: 0.24, shadowExt: 20 },
  malam: { az: 110, el: 32, sky: '#5a6ea8', ground: '#2c3242', hemi: 0.72, sun: '#b8c8ff', sunI: 1.5, fog: '#2c3a5e', fogNear: 50, fogFar: 460,
    skyTop: '#101c3e', skyHor: '#3e5a8e', sunDisc: '#e8eeff', sunSize: 0.0028, sat: 1.08, gain: '#e2e8ff', waterDeep: '#1c4c6c', waterShal: '#3a7ea4',
    glint: '#c8d8ff', vig: 0.3, shadowExt: 20 },
};
const blend = (A, B, t) => {
  const o = {};
  for (const k in A) o[k] = typeof A[k] === 'number' ? lerp(A[k], B[k], t) : (A[k][0] === '#' ? mixHex(A[k], B[k], t) : A[k]);
  return o;
};
// siang -> senja (f 560-880) -> malam (f 1020-1380), malam sampai akhir
export const lightFor = (S, f) => {
  if (f < 560) return { ...LIGHTS.siang };
  if (f < 880) return blend(LIGHTS.siang, LIGHTS.senja, smooth(ramp(f, 560, 880)));
  if (f < 1020) return { ...LIGHTS.senja };
  if (f < 1380) return blend(LIGHTS.senja, LIGHTS.malam, smooth(ramp(f, 1020, 1380)));
  return { ...LIGHTS.malam };
};

const KEYS = [
  { f: 0,    pos: [-1.05, 1.8, 8.9], look: [-0.95, 1.25, 2.6], fov: 44 },
  { f: 150,  pos: [3.5, 7.5, 15.0],  look: [0, 0.8, -3.0],     fov: 48 },
  { f: 260,  pos: [1.6, 1.9, 8.8],   look: [1.2, 1.25, 2.8],   fov: 44 },
  { f: 360,  pos: [-2.35, 1.85, 8.6], look: [-1.55, 1.2, 2.7], fov: 44 },
  { f: 500,  pos: [-5.6, 3.1, 7.4],  look: [-1.6, 1.0, -0.6], fov: 47 }, // forklift + sendok sama-sama di frame
  { f: 640,  pos: [6.9, 4.3, 11.2],  look: [1.9, 2.5, -1.0],   fov: 47 },
  { f: 760,  pos: [3.2, 2.4, 5.6],   look: [3.05, 2.05, -1.1], fov: 44 },
  { f: 880,  pos: [0, 2.35, 12.6],   look: [0, 1.55, 0.6],     fov: 46 },
  { f: 990,  pos: [-1.3, 1.75, 7.9],  look: [-1.45, 1.05, 2.5], fov: 42 },
  { f: 1100, pos: [-2.6, 2.1, 9.4],  look: [-1.5, 1.55, 1.5],  fov: 45 },
  { f: 1200, pos: [0.6, 3.2, 10.5],  look: [3.2, 7.0, -25],    fov: 46 },
  { f: 1310, pos: [5.5, 5.0, 14.0],  look: [0.5, 3.0, -8.0],   fov: 48 },
  { f: 1450, pos: [0.4, 2.95, -1.4], look: [0, 2.55, -7.6],    fov: 44 },
  { f: 1600, pos: [0.2, 2.45, 13.0], look: [0, 1.6, 0.4],      fov: 46 },
  { f: 1750, pos: [-5.0, 4.4, 12.2], look: [0.4, 1.8, -3.0],   fov: 47 },
  { f: 1880, pos: [-1.9, 1.95, 8.9], look: [-1.7, 1.3, 2.8],   fov: 44 },
  { f: 1919, pos: [-1.5, 2.2, 9.9],  look: [-1.35, 1.4, 2.4],  fov: 45 },
];
export const camAt = (f) => {
  let c;
  if (f <= KEYS[0].f) c = { ...KEYS[0] };
  else if (f >= KEYS[KEYS.length - 1].f) c = { ...KEYS[KEYS.length - 1] };
  else for (let i = 0; i < KEYS.length - 1; i++) if (f >= KEYS[i].f && f <= KEYS[i + 1].f) {
    const t = smooth((f - KEYS[i].f) / (KEYS[i + 1].f - KEYS[i].f)), a = KEYS[i], b = KEYS[i + 1];
    c = { pos: lerp3(a.pos, b.pos, t), look: lerp3(a.look, b.look, t), fov: lerp(a.fov, b.fov, t), roll: 0 };
  }
  c.shadowAt = [0, 1.2, -1];
  if (f >= 1262 && f < 1290) c.flash = 0.55 * (1 - ramp(f, 1262, 1290)); // supernova flash
  return c;
};
export const dofAt = (f) => (f >= 900 && f < 1085) || (f >= 1380 && f < 1530) ? { focus: 5.2, cinf: 5, near: 1 } : { focus: 7.5, cinf: 3.5, near: 1 };

export const worldAt = (f) => ({
  pull: ramp(f, 290, 330) * (1 - ramp(f, 400, 430)),
  fork: ramp(f, 470, 540),                       // garpu naik lalu melengkung
  forkSag: ramp(f, 540, 600),
  crane: ramp(f, 597, 650),                      // kabel turun menegang
  crack: ramp(f, 650, 700),
  counter: ramp(f, 697, 807),                    // penghitung berputar gila
  glow: ramp(f, 843, 913),                       // sendok menyala: bintang neutron
  knock: f >= 950 && f < 1046 ? Math.sin(ramp(f, 950, 1046) * Math.PI) : 0,
  collapse: ramp(f, 1130, 1252),                 // bintang runtuh
  nova: ramp(f, 1262, 1400),                     // cincin supernova mengembang
  cluster: ramp(f, 1396, 1460) * (1 - ramp(f, 1521, 1580)),
  pack: ramp(f, 1410, 1500),                     // neutron berdesakan
  lamp: ramp(f, 1020, 1300),
  spoonTremble: (f >= 290 && f < 807) ? 1 : 0,
});

const blinkAt = (f, seed) => { const per = 42 + (seed * 17) % 31, ph = (f + seed * 13) % per; return ph < 2 ? 0.5 : ph < 4 ? 1 : 0; };
const q = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

export const actorsAt = (f, T) => {
  const out = [];
  const idle = Math.sin(f * 0.07) * 0.006;
  // ---- JAKA (pelaku utama, bukan presenter) ----
  let jo = { expr: 'wow', blink: blinkAt(f, 3), look: 0.5, L: 'hang', R: 'point', bob: q(idle, 3) };
  let jx = -1.85, jz = 2.9, jtint;
  if (f >= 241 && f < 290) jo = { ...jo, expr: 'think', R: 'think', look: 0.8 };
  else if (f >= 290 && f < 427) { // menarik sekuat tenaga, wajah memerah
    const tr = Math.sin(f * 0.9) * 0.012;
    jo = { ...jo, expr: 'wow', L: 'point', R: 'point', look: 0.9, tilt: -9, bob: q(tr, 3) };
    if (f >= 323) jtint = '#ffb09a';
  } else if (f >= 427 && f < 697) jo = { ...jo, R: 'palm', look: -0.5 };
  else if (f >= 697 && f < 817) jo = { ...jo, expr: 'wow', L: 'up', R: 'up', look: 0.8 };
  else if (f >= 817 && f < 923) { // mundur
    const t = smooth(ramp(f, 817, 880)); jx = lerp(-1.85, -2.05, t); jz = lerp(2.9, 3.15, t);
    jo = { ...jo, L: 'palm', R: 'palm', look: 0.7 };
  } else if (f >= 923 && f < 1058) { jx = -2.05; jz = 3.15; jo = { ...jo, R: 'palm', look: 0.8, bob: q(Math.sin(f * 0.25) * 0.01, 3) }; }
  else if (f >= 1058 && f < 1130) { jx = -2.05; jz = 3.15; jo = { ...jo, expr: 'think', R: 'think', look: 0.4 }; }
  else if (f >= 1130 && f < 1531) { jx = -2.05; jz = 3.15; jo = { ...jo, R: 'up', look: 0.6 }; }
  else if (f >= 1531 && f < 1650) { jx = -2.05; jz = 3.15; jo = { ...jo, R: 'point', look: 0.7 }; }
  else if (f >= 1650 && f < 1792) { jx = -2.05; jz = 3.15; jo = { ...jo, expr: 'smile', L: 'palm', R: 'palm', look: 0.3 }; }
  else if (f >= 1792) { jx = -2.05; jz = 3.15; jo = { ...jo, expr: 'smile', R: 'wave', wv: q(f * 0.35, 1), look: 0 }; }
  out.push({ key: 'jaka' + JSON.stringify(jo), draw: (p) => T.jakaFront(p, jo), x: q(jx), y: 0.08, z: q(jz), s: 1.05, ground: 0.08, tint: jtint });
  // ---- TEMAN (menertawakan -> kaget) ----
  let fo = { expr: 'grin', blink: blinkAt(f, 7), look: -0.5, L: 'hang', R: 'hang', seed: 7, bob: q(Math.sin(f * 0.06 + 2) * 0.006, 3) };
  let fx = 1.85, fz = 2.9;
  if (f >= 241 && f < 323) fo = { ...fo, expr: 'laugh', R: 'point', tilt: q(Math.sin(f * 0.45) * 4, 1), bob: q(Math.abs(Math.sin(f * 0.45)) * 0.03, 3) };
  else if (f >= 323 && f < 563) fo = { ...fo, expr: 'grin', R: 'thumb', look: -0.7 };
  else if (f >= 563 && f < 817) fo = { ...fo, expr: 'shock', L: 'up', R: 'up', look: -0.4 };
  else if (f >= 817 && f < 1058) { const t = smooth(ramp(f, 817, 880)); fx = lerp(1.85, 2.05, t); fz = lerp(2.9, 3.15, t); fo = { ...fo, expr: 'nervous', L: 'cheek', R: 'cheek' }; }
  else if (f >= 1058 && f < 1650) { fx = 2.05; fz = 3.15; fo = { ...fo, expr: 'shock', R: 'temple', look: 0.3 }; }
  else if (f >= 1650) { fx = 2.05; fz = 3.15; fo = { ...fo, expr: 'relief', L: 'belly', R: 'belly' }; }
  out.push({ key: 'friend' + JSON.stringify(fo), draw: (p) => T.romanFront(p, 'civA', fo), x: q(fx), y: 0.08, z: q(fz), s: 0.98, ground: 0.08 });
  // ---- PENJAGA OBSERVATORIUM (meragukan -> memanggil forklift/derek) ----
  let go = { expr: 'stern', blink: blinkAt(f, 11), look: 0.5, L: 'hip', R: 'hang', seed: 11, bob: q(Math.sin(f * 0.055 + 4) * 0.006, 3) };
  if (f >= 427 && f < 563) go = { ...go, expr: 'stern', R: 'up', look: -0.6 };
  else if (f >= 563 && f < 697) go = { ...go, expr: 'shock', R: 'point', look: 0.7 };
  else if (f >= 697 && f < 1058) go = { ...go, expr: 'nervous', L: 'cheek', R: 'point', look: 0.6 };
  else if (f >= 1058 && f < 1650) go = { ...go, expr: 'shock', R: 'temple', look: 0.4 };
  else if (f >= 1650) go = { ...go, expr: 'smile', R: 'thumb', look: 0.3 };
  out.push({ key: 'guard' + JSON.stringify(go), draw: (p) => T.romanFront(p, 'workB', go), x: -3.95, y: 0.08, z: 0.1, s: 1.0, ground: 0.08 });
  return out;
};

export const fxAt = (f, T) => {
  const out = [];
  const FX = (kind, pos, s, opts = {}) => out.push({ key: kind + JSON.stringify(opts), draw: (p) => T.fxCard(p, kind, opts), x: pos[0], y: pos[1], z: pos[2], s, blob: false, shadow: false, order: 5 });
  if (f >= 8 && f < 150) FX('tag', [-0.3, 2.15, 1.4], 0.95, { text: '1 MILIAR TON', t: q(ramp(f, 8, 30) * (1 - ramp(f, 120, 150))) });
  if (f >= 872 && f < 1010) FX('tag', [-0.4, 2.3, 0.8], 0.85, { text: 'bintang neutron', t: q(ramp(f, 872, 905) * (1 - ramp(f, 975, 1010))) });
  if (f >= 1437 && f < 1560) FX('tag', [0, 4.05, -7.4], 0.9, { text: 'neutron', t: q(ramp(f, 1437, 1470) * (1 - ramp(f, 1525, 1560))) });
  if (f >= 1849) FX('tag', [-0.95, 3.0, 0.8], 0.72, { text: 'dulu: bintang', t: q(ramp(f, 1849, 1885)) });
  return out;
};

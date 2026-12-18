import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const W = 1080, H = 1920;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);
const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 2, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .4)); if(vP.y<0.) c = hor;
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);

// ---------- world: halaman observatorium + forklift/derek + bintang neutron ----------
// LOCK SOLID: semua objek berjarak jelas, tidak saling menembus. Sambungan menyatu rapi saja.
// 3 set: (1) plaza timbangan siang, (2) forklift+derek+penghitung senja, (3) observatorium+bintang malam.
const DECK = 0;
const cloths = [];
const world = new THREE.Group(); scene.add(world);
const waterU = { t: { value: 0 }, deep: { value: new THREE.Color('#2f6f8f') }, shal: { value: new THREE.Color('#5fa8bf') }, glint: { value: new THREE.Color('#e9f6ff') } };
const metal = toon({ color: '#c8ccd4' }), metalDark = toon({ color: '#6a7078' }), yellow = toon({ color: '#e8a81c' }),
  orange = toon({ color: '#d96a1e' }), tyre = toon({ color: '#24262c' }), white = toon({ color: '#f2eee4' }),
  blueGlass = toon({ color: '#7ec8e8', emissive: '#2c6c9c', emissiveIntensity: 0.35 });
const beamBetween = (a, b, t, mat, parent = world) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const m = add(box(t, t, len), mat, 0, 0, 0, parent);
  m.position.copy(A).addScaledVector(d, 0.5); m.lookAt(B); return m;
};
const textPlane = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const tex = P.tex(c); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.userData.ndSkip = false;
  return { mesh, canvas: c, tex, redraw: () => { draw(c.getContext('2d'), c.width, c.height); tex.needsUpdate = true; } };
};
// tanah rumput + plaza paving (plaza di atas rumput, permukaan y=0.08 tempat kaki berpijak)
const ground = add(new THREE.PlaneGeometry(340, 340), M.grass, 0, -0.04, -6, world, { cast: false }); ground.rotation.x = -Math.PI / 2;
add(tbox(17, 0.12, 27, 1.6), M.stone, 0, 0.02, -2.5, world);                 // plaza, top y=0.08
add(tbox(5.4, 0.14, 9, 1.4), M.dirt, 0, 0.03, 11.5, world);                  // jalan masuk depan
// retakan tanah dari bawah timbangan (tumbuh saat derek menarik), di atas plaza, tidak menembus apa pun
const cracks = [];
for (const [ang, len] of [[0.4, 2.6], [2.2, 2.2], [3.6, 2.9], [5.3, 2.0], [1.2, 1.7], [4.5, 1.8]]) {
  const g = new THREE.Group(); g.position.set(0, 0.095, 1.6); g.rotation.y = -ang; world.add(g);
  const seg = add(box(len * 0.72, 0.015, 0.05), toon({ color: '#3a332c' }), len * 0.36 + 0.85, 0, 0, g, { cast: false });
  const seg2 = add(box(len * 0.4, 0.015, 0.04), toon({ color: '#3a332c' }), len * 0.62 + 0.85, 0, 0.2, g, { cast: false }); seg2.rotation.y = 0.55;
  g.scale.set(0.001, 1, 1); cracks.push(g);
}
// ---- SET 1: timbangan raksasa + sendok teh ----
const scaleG = new THREE.Group(); scaleG.position.set(0, 0.08, 1.6); world.add(scaleG);
add(tbox(2.8, 0.34, 1.9, 1), metalDark, 0, 0.17, 0, scaleG);
add(tbox(2.45, 0.14, 1.6, 1), metal, 0, 0.41, 0, scaleG);                     // piringan, top y=0.48+0.08
for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 8), tyre, s * 1.45, 0.17, 0.95, scaleG);
// SENDOK TEH RAKSASA (kritik Ajayy 2026-12-19: "narasi bilang sendok mana sendoknya"):
// siluet sendok tak terbantahkan — mangkuk oval cekung berbingkai + gagang panjang menyambung,
// di atas pedestal, kilau logam terang + highlight putih + sparkle. Jaka di samping buat skala.
const spoonShine = toon({ color: '#eef2f8', emissive: '#aebfd4', emissiveIntensity: 0.35 });
const spoonInner = toon({ color: '#9fb4c8', emissive: '#6f8aa8', emissiveIntensity: 0.25 });
for (const sx of [-0.62, 0.55]) add(tbox(0.16, 0.34, 0.3, 1), metalDark, sx, 0.65, 0, scaleG); // tumpuan pedestal
const spoon = new THREE.Group(); spoon.position.set(-0.18, 0.98, 0.05); spoon.rotation.order = 'YXZ'; spoon.rotation.y = Math.PI - 0.38; spoon.rotation.z = 0.10; scaleG.add(spoon); // mangkuk kanan, gagang ke Jaka
const bowl = add(new THREE.SphereGeometry(0.58, 24, 16), spoonShine, -0.78, 0, 0, spoon); bowl.scale.set(1.18, 0.30, 0.82);
const bowlInner = add(new THREE.SphereGeometry(0.5, 24, 16), spoonInner, -0.78, 0.085, 0, spoon, { cast: false }); bowlInner.scale.set(1.12, 0.22, 0.74);
const rim = add(new THREE.TorusGeometry(0.56, 0.045, 10, 36), spoonShine, -0.78, 0.13, 0, spoon); rim.rotation.x = Math.PI / 2; rim.scale.set(1.18, 0.82, 1);
const spoonGlowMat = toon({ color: '#bfe4ff', emissive: '#5aa8ff', emissiveIntensity: 0.15 });
const glowDisc = add(new THREE.SphereGeometry(0.42, 18, 12), spoonGlowMat, -0.78, 0.16, 0, spoon, { cast: false }); glowDisc.scale.set(1.08, 0.30, 0.68);
const neck = add(tbox(0.42, 0.09, 0.20, 1), spoonShine, -0.02, 0.05, 0, spoon); neck.rotation.z = 0.10;
const handle = add(new THREE.CylinderGeometry(0.055, 0.085, 1.55, 12), spoonShine, 0.82, 0.17, 0, spoon);
handle.rotation.z = Math.PI / 2 - 0.16; handle.scale.z = 0.55;
const knob = add(new THREE.SphereGeometry(0.16, 14, 10), spoonShine, 1.62, 0.30, 0, spoon); knob.scale.set(1.6, 0.42, 0.95);
// highlight putih memanjang di gagang + sparkle bintang di mangkuk (kilau logam terbaca)
const hi = add(tbox(1.3, 0.03, 0.045, 1), toon({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.9 }), 0.82, 0.235, 0.035, spoon, { cast: false }); hi.rotation.z = 0.16;
const sparkMat = toon({ color: '#fff6c8', emissive: '#ffe27a', emissiveIntensity: 1.2 });
const sparkles = [];
for (const [sx, sy, sz, ss] of [[-1.15, 0.40, 0.25, 0.09], [-0.45, 0.46, -0.2, 0.07], [1.55, 0.52, 0.15, 0.08]]) {
  const sp = new THREE.Group(); sp.position.set(sx, sy, sz); spoon.add(sp);
  add(tbox(ss * 2, ss * 0.32, 0.02, 1), sparkMat, 0, 0, 0, sp, { cast: false });
  add(tbox(ss * 0.32, ss * 2, 0.02, 1), sparkMat, 0, 0, 0, sp, { cast: false });
  sparkles.push(sp);
}
// papan penghitung berat (gag visual besar) di kanan belakang timbangan, jauh dari karakter
const counterG = new THREE.Group(); counterG.position.set(3.15, 0.08, -1.15); counterG.rotation.y = -0.18; world.add(counterG);
for (const s of [-1, 1]) add(tbox(0.16, 1.7, 0.16, 1), metalDark, s * 0.95, 0.85, 0, counterG);
add(tbox(2.5, 1.35, 0.18, 1), toon({ color: '#1d2430' }), 0, 2.25, 0, counterG);
const counterTxt = textPlane(2.3, 1.15, () => {});
counterTxt.mesh.position.set(0, 2.25, 0.11); counterG.add(counterTxt.mesh);
let counterShown = '';
const drawCounter = (txt, col = '#7dff9a') => {
  if (txt === counterShown) return; counterShown = txt;
  const g = counterTxt.canvas.getContext('2d'), W = counterTxt.canvas.width, H = counterTxt.canvas.height;
  g.fillStyle = '#10161f'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#3a4a5e'; g.lineWidth = 14; g.strokeRect(10, 10, W - 20, H - 20);
  g.textAlign = 'center'; g.fillStyle = '#9ab8d8'; g.font = 'bold 64px DejaVu Sans, sans-serif';
  g.fillText('BERAT', W / 2, 105);
  g.fillStyle = col; g.font = `900 ${txt.length > 12 ? 76 : txt.length > 9 ? 92 : 150}px DejaVu Sans, sans-serif`;
  g.fillText(txt, W / 2, H / 2 + 95);
  counterTxt.tex.needsUpdate = true;
};
drawCounter('0 ton');
// ---- SET 2a: forklift kiri (garpu berhenti jauh dari timbangan) ----
const forkG = new THREE.Group(); forkG.position.set(-5.1, 0.08, -2.6); forkG.rotation.y = -0.35; world.add(forkG);
add(tbox(1.9, 0.75, 1.05, 1), yellow, 0, 0.62, 0, forkG);
add(tbox(0.8, 0.55, 1.0, 1), orange, -0.95, 0.55, 0, forkG);
for (const [x, z, r] of [[0.65, 0.55, 0.34], [0.65, -0.55, 0.34], [-0.75, 0.55, 0.27], [-0.75, -0.55, 0.27]]) {
  const w = add(new THREE.CylinderGeometry(r, r, 0.22, 14), tyre, x, r, z, forkG); w.rotation.x = Math.PI / 2;
  const hub = add(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.24, 10), metal, x, r, z, forkG); hub.rotation.x = Math.PI / 2;
}
for (const s of [-1, 1]) { // rangka kabin
  add(tbox(0.09, 1.25, 0.09, 1), metalDark, 0.35, 1.6, s * 0.48, forkG);
  add(tbox(0.09, 1.25, 0.09, 1), metalDark, -0.65, 1.6, s * 0.48, forkG);
}
add(tbox(1.25, 0.1, 1.1, 1), metalDark, -0.15, 2.26, 0, forkG);
add(tbox(0.55, 0.5, 0.6, 1), toon({ color: '#3a4a6a' }), -0.25, 1.15, 0, forkG); // jok
for (const s of [-1, 1]) add(tbox(0.12, 2.5, 0.12, 1), metalDark, 1.15, 1.45, s * 0.42, forkG); // mast
add(tbox(0.12, 0.14, 0.96, 1), metalDark, 1.15, 2.62, 0, forkG);
const forkArm = new THREE.Group(); forkArm.position.set(1.22, 0.32, 0); forkG.add(forkArm);
for (const s of [-1, 1]) add(tbox(1.55, 0.07, 0.16, 1), metal, 0.78, 0, s * 0.3, forkArm);
add(tbox(0.1, 0.55, 0.8, 1), metalDark, 0.05, 0.28, 0, forkArm);
// ---- SET 2b: derek kanan (jib di atas, kabel berhenti di atas gagang sendok, tidak menyentuh) ----
const craneG = new THREE.Group(); world.add(craneG);
const towerX = 5.6, towerZ = -3.4;
for (const [dx, dz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]])
  add(tbox(0.16, 8.6, 0.16, 1), orange, towerX + dx, 4.38, towerZ + dz, craneG);
for (let i = 0; i < 7; i++) {
  const y = 0.9 + i * 1.2;
  add(tbox(1.06, 0.12, 0.12, 1), orange, towerX, y, towerZ - 0.45, craneG);
  add(tbox(1.06, 0.12, 0.12, 1), orange, towerX, y, towerZ + 0.45, craneG);
  add(tbox(0.12, 0.12, 1.06, 1), orange, towerX - 0.45, y, towerZ, craneG);
  add(tbox(0.12, 0.12, 1.06, 1), orange, towerX + 0.45, y, towerZ, craneG);
}
add(tbox(1.7, 0.5, 1.7, 1), metalDark, towerX, 0.33, towerZ, craneG);
add(tbox(1.15, 0.95, 1.15, 1), yellow, towerX, 9.15, towerZ, craneG);
add(tbox(0.7, 0.55, 0.06, 1), blueGlass, towerX - 0.2, 9.25, towerZ + 0.6, craneG);
const jibTip = [1.35, 8.9, 1.35];
beamBetween([towerX, 9.45, towerZ], jibTip, 0.22, orange, craneG);
beamBetween([towerX, 9.45, towerZ], [8.6, 9.1, -5.6], 0.22, orange, craneG);
add(tbox(0.9, 1.1, 0.9, 1), metalDark, 8.6, 8.4, -5.6, craneG);
beamBetween([towerX, 10.15, towerZ], jibTip, 0.05, metalDark, craneG);
add(tbox(0.14, 0.75, 0.14, 1), orange, towerX, 9.95, towerZ, craneG);
const cable = add(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), metalDark, jibTip[0], 6, jibTip[2], craneG, { cast: false });
const hook = new THREE.Group(); hook.position.set(jibTip[0], 2.6, jibTip[2]); craneG.add(hook);
add(tbox(0.34, 0.42, 0.2, 1), yellow, 0, 0, 0, hook);
const hookCurve = add(new THREE.TorusGeometry(0.17, 0.05, 8, 14, Math.PI * 1.4), metalDark, 0, -0.38, 0, hook);
hookCurve.rotation.z = Math.PI * 0.8;
// ---- SET 3: observatorium kiri belakang + teleskop ----
const obs = new THREE.Group(); obs.position.set(-6.4, 0.08, -11.5); world.add(obs);
add(new THREE.CylinderGeometry(2.7, 2.95, 3.4, 14), M.plaster, 0, 1.7, 0, obs);
const dome = add(new THREE.SphereGeometry(2.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon({ color: '#8a9ab0' }), 0, 3.4, 0, obs);
add(tbox(0.85, 1.9, 0.14, 1), M.door, 0, 0.95, 2.82, obs);
for (const a of [-0.9, -0.45, 0.45, 0.9]) {
  const win = add(tbox(0.55, 0.75, 0.1, 1), blueGlass, Math.sin(a) * 2.78, 2.15, Math.cos(a) * 2.78, obs);
  win.rotation.y = a;
}
const scope = new THREE.Group(); scope.position.set(0.7, 4.35, 0.9); scope.rotation.z = -0.62; scope.rotation.y = 0.5; obs.add(scope);
const scopeTube = add(new THREE.CylinderGeometry(0.34, 0.42, 2.9, 12), white, 0, 0.9, 0, scope);
add(new THREE.CylinderGeometry(0.46, 0.46, 0.35, 12), metalDark, 0, 2.3, 0, scope);
// papan nama observatorium
const signG = new THREE.Group(); signG.position.set(-3.9, 0.08, -6.6); signG.rotation.y = 0.35; world.add(signG);
for (const s of [-1, 1]) add(tbox(0.13, 1.5, 0.13, 1), M.wood, s * 1.05, 0.75, 0, signG);
add(tbox(2.7, 0.85, 0.14, 1), M.wood, 0, 1.72, 0, signG);
const signTxt = textPlane(2.55, 0.72, (g, W, H) => {
  g.fillStyle = '#5a3a20'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.fillStyle = '#ffe9b8'; g.font = '900 88px DejaVu Sans, sans-serif';
  g.fillText('OBSERVATORIUM', W / 2, H / 2 + 42);
});
signTxt.redraw(); signTxt.mesh.position.set(0, 1.72, 0.09); signG.add(signTxt.mesh);
// ---- bintang raksasa -> runtuh -> bintang neutron (langit kanan belakang) ----
const starG = new THREE.Group(); starG.position.set(6, 13, -42); world.add(starG);
const starMat = toon({ color: '#ffb84e', emissive: '#ff8c1a', emissiveIntensity: 0.85 });
const starBall = add(new THREE.SphereGeometry(3.0, 24, 18), starMat, 0, 0, 0, starG, { cast: false });
const starGlowMat = new THREE.MeshBasicMaterial({ color: '#ffcf8a', transparent: true, opacity: 0.35, depthWrite: false, fog: false });
const starGlow = new THREE.Mesh(new THREE.SphereGeometry(4.6, 20, 14), starGlowMat);
starGlow.userData.ndSkip = true; starG.add(starGlow);
const novaRingMat = new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide });
const novaRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.32, 10, 40), novaRingMat);
novaRing.userData.ndSkip = true; starG.add(novaRing);
const novaRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.2, 10, 40), novaRingMat.clone());
novaRing2.userData.ndSkip = true; novaRing2.rotation.x = Math.PI / 2.4; starG.add(novaRing2);
// bintang-bintang kecil (muncul saat malam)
const starPts = (() => {
  const n = 420, pos = new Float32Array(n * 3), r = P.rng(31);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, e = 0.12 + r() * 1.25, d = 380;
    pos.set([Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d - 40], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: '#ffffff', size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
  const p = new THREE.Points(g, m); p.userData.ndSkip = true; scene.add(p); return p;
})();
// ---- macro neutron: gugus bola berdesakan (hologram di belakang plaza) ----
const clusterG = new THREE.Group(); clusterG.position.set(0, 2.65, -7.6); clusterG.scale.setScalar(0.001); world.add(clusterG);
const clusterBalls = [];
{
  const r = P.rng(77), cols = ['#7ec8e8', '#a8d8f0', '#5aa8d8', '#c8e8f8'];
  const spots = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, b = Math.acos(2 * r() - 1), d = 0.25 + r() * 0.85;
    spots.push([Math.sin(b) * Math.cos(a) * d, Math.cos(b) * d * 0.85, Math.sin(b) * Math.sin(a) * d]);
  }
  for (const [i, s] of spots.entries()) {
    const ball = add(new THREE.SphereGeometry(0.21, 12, 10), toon({ color: cols[i % 4], emissive: '#1c4c7c', emissiveIntensity: 0.3 }), s[0] * 2.2, s[1] * 2.2, s[2] * 2.2, clusterG, { cast: false });
    clusterBalls.push({ ball, packed: s, spread: [s[0] * 1.75, s[1] * 1.75, s[2] * 1.75] });
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 8, 44),
    new THREE.MeshBasicMaterial({ color: '#9ad8ff', transparent: true, opacity: 0.7, depthWrite: false }));
  ring.rotation.x = Math.PI / 2.6; ring.userData.ndSkip = true; clusterG.add(ring);
}
// ---- lingkungan padat: gunung, bukit, pinus, lampu, bangku, peti, pagar, semak, batu ----
const mountain = (x, z, r, h, mat) => {
  add(new THREE.ConeGeometry(r, h, 9), mat, x, h / 2 - 0.05, z, world);
  add(new THREE.ConeGeometry(r * 0.34, h * 0.3, 9), M.snow, x, h - h * 0.15 - 0.05, z, world);
};
mountain(-24, -40, 10, 15, M.mount); mountain(25, -42, 11, 17, M.mount); mountain(0, -54, 15, 19, M.mount);
for (const [x, z, r] of [[-40, -58, 30], [42, -62, 34], [0, -88, 44]]) {
  const h = add(new THREE.SphereGeometry(r, 18, 10), M.hillFar, x, -r * 0.55, z, world, { cast: false }); h.scale.y = 0.5;
}
const pine = (x, z, s = 1) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); world.add(g);
  add(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 8), M.trunk, 0, 0.55, 0, g);
  add(new THREE.ConeGeometry(0.95, 2.2, 9), M.cypress, 0, 2.0, 0, g);
  add(new THREE.ConeGeometry(0.68, 1.7, 9), M.pine, 0, 3.05, 0, g);
};
pine(-8.6, 3.5, 1.15); pine(8.8, 4.2, 1.3); pine(-9.2, -4.5, 1.4); pine(9.6, -7.5, 1.25);
pine(-7.8, 8.5, 0.95); pine(7.6, 9.2, 1.05); pine(-11, -10, 1.5); pine(12, -13, 1.45); pine(-3.5, -15.5, 1.2); pine(4.5, -16, 1.3);
const lampBulbs = [];
const lamp = (x, z) => {
  const g = new THREE.Group(); g.position.set(x, 0.08, z); world.add(g);
  add(new THREE.CylinderGeometry(0.06, 0.09, 2.9, 8), metalDark, 0, 1.45, 0, g);
  const bulbMat = toon({ color: '#fff2cf', emissive: '#ffbe5a', emissiveIntensity: 0.12 });
  add(new THREE.SphereGeometry(0.21, 12, 10), bulbMat, 0, 3.05, 0, g, { cast: false });
  add(new THREE.ConeGeometry(0.36, 0.3, 10), metalDark, 0, 3.34, 0, g);
  lampBulbs.push(bulbMat);
};
lamp(-6.9, 7.6); lamp(7.0, 7.8); lamp(-7.6, -1.5); lamp(8.0, 0.4); lamp(-3.4, -9.2); lamp(3.6, -9.8);
for (const [x, z, ry] of [[-5.6, 6.8, 0.3], [5.8, 7.0, -0.3]]) { // bangku
  const g = new THREE.Group(); g.position.set(x, 0.08, z); g.rotation.y = ry; world.add(g);
  add(tbox(1.9, 0.1, 0.55, 1), M.plank, 0, 0.5, 0, g);
  add(tbox(1.9, 0.45, 0.09, 1), M.plank, 0, 0.85, -0.26, g);
  for (const s of [-1, 1]) add(tbox(0.1, 0.5, 0.5, 1), metalDark, s * 0.8, 0.25, 0, g);
}
for (const [x, z, s, ry] of [[-6.9, -6.8, 0.85, 0.4], [-6.0, -7.3, 0.65, -0.2], [7.4, -8.6, 0.8, 0.9]]) {
  const crate = add(tbox(s, s, s, 1), M.plank, x, 0.08 + s / 2, z, world); crate.rotation.y = ry;
}
for (const [x, z] of [[6.6, -7.6], [7.25, -7.0], [-7.6, -5.9]])
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.85, 12), toon({ color: '#4a7a9e' }), x, 0.5, z, world);
for (let i = 0; i < 9; i++) { // pagar belakang plaza
  const x = -8 + i * 2;
  if (Math.abs(x) < 1.2) continue;
  add(tbox(0.11, 1.0, 0.11, 1), M.wood, x, 0.58, -13.8, world);
}
add(tbox(17, 0.09, 0.09, 1), M.wood, 0, 0.98, -13.8, world);
for (const [x, z, s] of [[-5.4, 8.6, 0.8], [5.6, 9.0, 0.9], [-8.2, -8.6, 1.0], [8.6, -4.6, 0.85], [-2.8, -12.6, 0.75], [6.2, -12.4, 0.8]]) {
  const b = add(new THREE.SphereGeometry(s, 10, 8), M.bush, x, s * 0.55, z, world); b.scale.y = 0.65;
}
for (const [x, z, s] of [[-7.8, 1.2, 0.55], [8.2, 6.4, 0.65], [-4.9, -11.8, 0.7], [5.1, -13.2, 0.6]])
  add(new THREE.DodecahedronGeometry(s), M.stone, x, s * 0.7, z, world);
// awan dekat berlapis (puff bola pipih) melayang jauh di atas, tidak menyentuh apa pun
const nearClouds = [];
for (const [x, y, z, s] of [[-16, 22, -44, 2.2], [14, 24, -50, 2.7], [-4, 27, -58, 3.2], [24, 21, -36, 1.9], [-26, 23, -34, 2.0]]) {
  const g = new THREE.Group(); g.position.set(x, y, z); world.add(g);
  const cm = new THREE.MeshBasicMaterial({ color: '#eef4fb', fog: false, transparent: true, opacity: 0.88 });
  for (const [dx, dy, r] of [[0, 0, 1.6], [-1.7, -0.25, 1.15], [1.7, -0.2, 1.25], [0.6, 0.55, 1.05]]) {
    const puff = add(new THREE.SphereGeometry(r, 14, 10), cm, dx, dy, 0, g, { cast: false }); puff.scale.y = 0.55;
  }
  g.scale.setScalar(s); g.userData.x0 = x; nearClouds.push(g);
}
const lampBulb = { material: { emissiveIntensity: 1 } };

// clouds: painted billboards far away (no fog, no ink)
const clouds = [];
{ const r = P.rng(90);
  for (let i = 0; i < 14; i++) {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const pen = new T.Pen(c.getContext('2d')); pen.ol = 0;
    pen.g.translate(300, 200); pen.g.scale(1.4, 1.2); pen.g.translate(-300, -200); T.fxCloud(pen, i + 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.667), new THREE.MeshBasicMaterial({ map: P.tex(c), transparent: true, fog: false, depthWrite: false }));
    const a = r() * Math.PI * 2, d = 650 + r() * 250; m.position.set(Math.cos(a) * d, 120 + r() * 160, Math.sin(a) * d); m.scale.setScalar(160 + r() * 140);
    m.userData.ndSkip = true; m.renderOrder = -1; scene.add(m); clouds.push(m);
  } }

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
const blobTex = P.tex(P.radial('20,14,30', 0.6));
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.t, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: true });
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn, sticker = false) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
    if (sticker) {
      // ricksclips house style: thick white "sticker" halo around the character silhouette,
      // stamped in 8 directions behind the drawing so the character always pops off the background
      const sil = document.createElement('canvas'); sil.width = CW; sil.height = CH;
      const sg = sil.getContext('2d'); sg.drawImage(this.c, 0, 0);
      sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#ffffff'; sg.fillRect(0, 0, CW, CH);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over';
      const d = 24; // canvas px (~12 design units)
      for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) g.drawImage(sil, dx, dy);
      g.restore();
      this.t.needsUpdate = true;
    }
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(100., 400., d)*.85);
  }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.012,.01,.014), e);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift;
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  void main(){
    float c0 = coc(vUv);
    if (cinf < .5 || c0 < .6) { gl_FragColor = linearToOutputTexel(vec4(texture2D(src, vUv).rgb, 1.)); return; }
    vec3 acc = vec3(0.); float wsum = 0.;
    for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
      vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
      float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
      acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
    gl_FragColor = linearToOutputTexel(vec4(acc/max(wsum,1e-3), 1.)); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
  waterU.deep.value.set(L.waterDeep); waterU.shal.value.set(L.waterShal); waterU.glint.value.set(L.glint);
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

function worldState(S, f) {
  const W = worldAt(f);
  // sendok bergetar tapi TIDAK bergerak (joke-nya: seberat gunung)
  spoon.position.x = -0.18 + (W.spoonTremble ? Math.sin(f * 1.7) * 0.006 : 0);
  spoon.rotation.z = 0.10 + W.knock * Math.sin(f * 0.9) * 0.02;
  sparkles.forEach((sp, i) => { const sc = 0.75 + 0.45 * Math.abs(Math.sin(f * 0.09 + i * 2.1)); sp.scale.setScalar(sc); sp.rotation.z = 0.785 + f * 0.02 + i; });
  spoonGlowMat.emissiveIntensity = 0.15 + W.glow * (0.75 + Math.sin(f * 0.12) * 0.2) + W.knock * 0.5;
  // forklift: garpu naik lalu melengkung menyerah
  forkArm.position.y = 0.32 + W.fork * 0.55 - W.forkSag * 0.3;
  forkArm.rotation.z = W.fork * 0.06 - W.forkSag * 0.34;
  forkG.rotation.z = W.forkSag * 0.02;
  // derek: kait turun menegang, kabel mengikuti
  const hookY = 3.4 - W.crane * 1.15 + Math.sin(f * 0.05) * 0.03;
  hook.position.y = hookY;
  const topY = 8.9, len = topY - (hookY + 0.21);
  cable.scale.y = len; cable.position.y = hookY + 0.21 + len / 2;
  // retakan tanah tumbuh
  for (const c of cracks) c.scale.x = Math.max(0.001, W.crack);
  // penghitung berat berputar gila lalu ERROR
  if (f < 697) drawCounter('0 ton');
  else if (W.counter < 0.45) drawCounter(Math.round(1000 * Math.pow(10, W.counter * 6.6)).toLocaleString('id-ID') + ' ton');
  else if (W.counter < 0.92) drawCounter(Math.round(1e6 * Math.pow(10, (W.counter - 0.45) * 6.4)).toLocaleString('id-ID') + ' ton', '#ffd94a');
  else drawCounter('ERROR', '#ff6a5e');
  // bintang runtuh -> supernova -> bintang neutron kecil membara biru
  const col = W.collapse, starScale = 1 - col * 0.82;
  starBall.scale.setScalar(Math.max(0.16, starScale));
  starGlow.scale.setScalar(Math.max(0.3, starScale) * (1 + Math.sin(f * 0.08) * 0.03));
  starMat.color.set(col > 0.7 ? '#cfe8ff' : '#ffb84e');
  starMat.emissive.set(col > 0.7 ? '#5aa8ff' : '#ff8c1a');
  starMat.emissiveIntensity = 0.85 + col * 0.9;
  starGlowMat.color.set(col > 0.7 ? '#9ad8ff' : '#ffcf8a');
  starGlowMat.opacity = 0.35 - col * 0.12;
  const nova = W.nova;
  novaRing.scale.setScalar(0.4 + nova * 3.4); novaRingMat.opacity = nova > 0 && nova < 1 ? 0.85 * (1 - nova) : 0;
  novaRing2.scale.setScalar(0.4 + nova * 2.7); novaRing2.material.opacity = nova > 0 && nova < 1 ? 0.7 * (1 - nova) : 0;
  novaRing.rotation.z = f * 0.004; novaRing2.rotation.z = -f * 0.003;
  // macro neutron berdesakan
  clusterG.scale.setScalar(Math.max(0.001, W.cluster));
  clusterG.rotation.y = f * 0.006;
  for (const { ball, packed, spread } of clusterBalls)
    ball.position.set(
      spread[0] + (packed[0] - spread[0]) * W.pack,
      spread[1] + (packed[1] - spread[1]) * W.pack,
      spread[2] + (packed[2] - spread[2]) * W.pack);
  // lampu menyala saat malam + bintang kecil muncul
  for (const m of lampBulbs) m.emissiveIntensity = 0.12 + W.lamp * 1.5;
  starPts.material.opacity = W.lamp * 0.95;
  for (const [i, g] of nearClouds.entries()) g.position.x = g.userData.x0 + Math.sin(f * 0.0022 + i * 1.7) * 1.6;
}
function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw, a.sticker);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.color.set(a.tint || '#ffffff'); c.mat.opacity = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false && a.y < DECK + 0.5) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? DECK) + 0.02, a.z); c.blob.scale.set(0.95 * s, 0.6 * s, 1); }
  });
}


const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

// TEMPO NARASI BARU (kritik Ajayy 2026-12-19 'narasinya kecepetan'): VO 223 -> 160 kata/menit,
// semua timing visual di-warp x1.3956 mengikuti VO baru (total 2680 frame / 89,3 dtk).
const TIME_WARP = 1.3956;
window.renderFrame = (fIn) => {
  const f = Math.min(1919, fIn / TIME_WARP);
  const S = shotAt(f), L = lightFor(S, f), C = camAt(f);
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); worldState(W_, f);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  sky.position.copy(camera.position);
  for (const c of clouds) c.quaternion.copy(camera.quaternion);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false);
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 2.0; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(null); renderer.render(dofScene, fsCam);
  return true;
};
window.TOTAL = Math.ceil(TOTAL * TIME_WARP);
window.ready = true;

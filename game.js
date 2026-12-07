import * as THREE from './lib/three.module.min.js';

/* ---------- the 20 beach words ---------- */
const ITEMS = [
  { key: 'sandcastle', word: 'sandcastle', the: 'the', hint: 'It is in the middle of the beach, close to the sea.' },
  { key: 'umbrella',   word: 'umbrella',   the: 'the', hint: 'It is big and stripy, and it gives us shade.' },
  { key: 'ball',       word: 'beach ball', the: 'the', hint: 'It is round and bouncy. Look on the sand, near you.' },
  { key: 'sun',        word: 'sun',        the: 'the', hint: 'Look up high in the sky. It is wearing sunglasses!' },
  { key: 'bucket',     word: 'bucket',     the: 'the', hint: 'We fill it with sand. Look on the left, near the umbrella.' },
  { key: 'spade',      word: 'spade',      the: 'the', hint: 'We use it to dig. It is standing in the sand, beside the sandcastle.' },
  { key: 'boat',       word: 'boat',       the: 'the', hint: 'It is floating far out on the sea.' },
  { key: 'towel',      word: 'towel',      the: 'the', hint: 'It is lying flat on the sand, on the right.' },
  { key: 'crab',       word: 'crab',       the: 'the', hint: 'It has two claws and it walks sideways. Look near the towel.' },
  { key: 'starfish',   word: 'starfish',   the: 'a',   hint: 'It is shaped like a star. Look where the waves meet the sand.' },
  { key: 'shell',      word: 'shell',      the: 'a',   hint: 'Shells are small and pretty. Look on the sand, by the bucket.' },
  { key: 'flipflops',  word: 'flip-flops', the: 'the', hint: 'We wear them on our feet. Look near the beach ball.', plural: true },
  { key: 'surfboard',  word: 'surfboard',  the: 'the', hint: 'It is tall, and it stands up in the sand, on the right.' },
  { key: 'seagull',    word: 'seagull',    the: 'a',   hint: 'It is a white bird. Look up in the sky, or on the wooden post.' },
  { key: 'palm',       word: 'palm tree',  the: 'a',   hint: 'Turn around. They are tall, at the back of the beach.' },
  { key: 'deckchair',  word: 'deckchair',  the: 'the', hint: 'We sit on it to rest. Look under the umbrella.' },
  { key: 'goggles',    word: 'goggles',    the: 'the', hint: 'We wear them to see under the water. Look on the towel.', plural: true },
  { key: 'flag',       word: 'flag',       the: 'the', hint: 'It is very small. Look at the top of the sandcastle.' },
  { key: 'icecream',   word: 'ice cream',  the: 'the', hint: 'Yum! Turn around, and look for the little shop.' },
  { key: 'lighthouse', word: 'lighthouse', the: 'the', hint: 'It is tall, with red and white stripes. Look far away on the left, by the sea.' },
];
const BY_KEY = Object.fromEntries(ITEMS.map(i => [i.key, i]));

/* ---------- renderer / scene ---------- */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 900);
camera.rotation.order = 'YXZ';
const EYE = 1.45;
const START = { x: 0, z: 16 };

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 85 : 70;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

scene.add(new THREE.HemisphereLight(0xffffff, 0xffe2a0, 1.5));
const sunLight = new THREE.DirectionalLight(0xffffff, 1.8);
sunLight.position.set(30, 60, 20);
scene.add(sunLight);

/* ---------- cartoon material helpers ---------- */
const grad = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter;
grad.needsUpdate = true;
const matCache = {};
const toon = c => matCache[c] || (matCache[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: grad }));
const flat = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const INK = new THREE.MeshBasicMaterial({ color: 0x1b2a4a, side: THREE.BackSide });
const GHOST = new THREE.MeshBasicMaterial({ visible: false });

/** add a black "ink" outline of thickness t around a centred mesh */
function ink(m, t = 0.045) {
  m.geometry.computeBoundingBox();
  const s = m.geometry.boundingBox.getSize(new THREE.Vector3());
  const o = new THREE.Mesh(m.geometry, INK);
  const f = (size, sc) => (size * sc < 1e-4 ? 1 : (size * sc + 2 * t) / (size * sc));
  o.scale.set(f(s.x, m.scale.x), f(s.y, m.scale.y), f(s.z, m.scale.z));
  m.add(o);
  return m;
}
/** make a mesh, add to parent */
function part(parent, geo, color, x = 0, y = 0, z = 0, opt = {}) {
  const m = new THREE.Mesh(geo, opt.mat || toon(color));
  m.position.set(x, y, z);
  if (opt.s) m.scale.set(...opt.s);
  if (opt.r) m.rotation.set(...opt.r);
  if (opt.ink !== false) ink(m, opt.t);
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
const cyl = (rt, rb, h, n = 20) => new THREE.CylinderGeometry(rt, rb, h, n);
const cone = (r, h, n = 20) => new THREE.ConeGeometry(r, h, n);
const group = (parent, x = 0, y = 0, z = 0, ry = 0) => {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g;
};

/* ---------- things you can tap ---------- */
const hits = [];
const anchors = {};          // key -> [{obj, y}]  (where the clue arrow points)
function target(parent, key, geo, x, y, z, top) {
  const m = new THREE.Mesh(geo, GHOST);
  m.position.set(x, y, z);
  m.userData.key = key;
  parent.add(m);
  hits.push(m);
  (anchors[key] = anchors[key] || []).push({ obj: m, y: top });
  return m;
}
const obstacles = [];
const block = (x, z, r) => obstacles.push({ x, z, r });
function blob(x, z, r) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), flat(0x7a5a10, { transparent: true, opacity: 0.22, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); scene.add(m); return m;
}
const animated = [];          // functions (t, dt)

/* ---------- sky, sea, sand ---------- */
{
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
  const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#1479ff'); gr.addColorStop(0.42, '#6fd0ff'); gr.addColorStop(0.5, '#d8f7ff'); gr.addColorStop(1, '#d8f7ff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.MeshBasicMaterial({ map: tx, side: THREE.BackSide, depthWrite: false })));
}
{
  // sand with colouring-book speckles
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'); g.fillStyle = '#ffd95e'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 3 ? '#f2b93b' : '#fff0a8';
    g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 1.5 + Math.random() * 2.5, 0, 7); g.fill();
  }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(60, 12);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(600, 60), new THREE.MeshBasicMaterial({ map: tx }));
  sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0, 22); scene.add(sand);
  const wet = new THREE.Mesh(new THREE.PlaneGeometry(600, 7), flat(0xf0b84a));
  wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0.01, -5); scene.add(wet);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 800), flat(0x12a5ea));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.03, -406.5); scene.add(sea);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1800, 500), flat(0x63d646));
  grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0.02, 290); scene.add(grass);
  for (let i = 0; i < 9; i++) {  // rolling green hills behind the beach
    const h = new THREE.Mesh(ball(1, 16, 10), flat(i % 2 ? 0x4fc43a : 0x74e052));
    h.scale.set(40 + (i % 3) * 14, 9 + (i % 4) * 4, 22); h.position.set(-200 + i * 50, 0, 70 + (i % 2) * 14); scene.add(h);
  }
}
/** a scalloped cartoon wave ribbon lying on the water */
function waveStrip(width, bump, amp, thick, color) {
  const n = Math.round(width / bump) * 8, pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const x = -width / 2 + (i / n) * width;
    const z = -amp * Math.abs(Math.sin((x / bump) * Math.PI));
    pos.push(x, 0, z, x, 0, z + thick);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, flat(color, { side: THREE.DoubleSide }));
}
{
  const rows = [[-12, 3, 0.9, 0.35, 0x8fe3ff], [-19, 4, 1.2, 0.5, 0xffffff], [-29, 5, 1.5, 0.6, 0x8fe3ff], [-42, 7, 2, 0.8, 0xffffff],
                [-60, 9, 2.6, 1, 0x8fe3ff], [-85, 12, 3.4, 1.3, 0xffffff], [-120, 16, 4.5, 1.8, 0x8fe3ff], [-170, 22, 6, 2.4, 0xffffff]];
  rows.forEach(([z, b, a, th, c], i) => {
    const w = waveStrip(700, b, a, th, c); w.position.set(0, 0.05, z); scene.add(w);
    animated.push(t => { w.position.x = Math.sin(t * 0.25 + i * 1.7) * b; w.position.z = z + Math.sin(t * 0.6 + i) * 0.6; });
  });
  const foam = waveStrip(700, 2.4, 0.9, 1.3, 0xffffff); foam.position.y = 0.06; scene.add(foam);
  animated.push(t => { foam.position.z = -2.6 + Math.sin(t * 0.9) * 0.9; foam.position.x = Math.sin(t * 0.35) * 1.2; });
}
/* clouds */
for (let i = 0; i < 9; i++) {
  const c = group(scene, -330 + i * 85, 70 + (i % 3) * 22, -330 + (i % 4) * 45);
  [[0, 0, 0, 1], [1.1, 0.1, 0, 0.8], [-1.1, 0, 0, 0.75], [0.4, 0.55, 0, 0.75], [-0.5, 0.45, 0, 0.6]].forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(ball(r, 14, 10), flat(0xffffff)); m.position.set(x, y, z); c.add(m);
  });
  c.scale.setScalar(14 + (i % 3) * 5);
  if (i > 5) c.position.set(-250 + (i - 6) * 220, 85, 260);   // a few behind you too
  const x0 = c.position.x;
  animated.push(t => { c.position.x = x0 + Math.sin(t * 0.03 + i) * 30; });
}

/* ---------- SUN (with sunglasses) ---------- */
{
  const g = group(scene, 45, 78, -130);
  g.add(new THREE.Mesh(ball(10.6, 28, 18), INK));
  g.add(new THREE.Mesh(ball(10, 28, 18), flat(0xffd500)));
  const rays = group(g);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = new THREE.Mesh(cone(2.3, 5.5, 4), flat(0xff9d00));
    r.position.set(Math.cos(a) * 13.6, Math.sin(a) * 13.6, 0); r.rotation.z = a - Math.PI / 2; rays.add(r);
  }
  const shade = flat(0x1b2a4a);
  [-3.9, 3.9].forEach(x => { const l = new THREE.Mesh(ball(3.3, 20, 12), shade); l.scale.set(1, 0.78, 0.3); l.position.set(x, 2, 8.6); g.add(l); });
  const br = new THREE.Mesh(box(9, 0.7, 0.5), shade); br.position.set(0, 3.2, 9.3); g.add(br);
  const sm = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.5, 8, 20, Math.PI), shade); sm.rotation.z = Math.PI; sm.position.set(0, -2.6, 9.2); g.add(sm);
  [-6.2, 6.2].forEach(x => { const ch = new THREE.Mesh(ball(1.3, 12, 8), flat(0xff8a8a)); ch.scale.z = 0.3; ch.position.set(x, -2.2, 7.4); g.add(ch); });
  g.lookAt(START.x, EYE, START.z);
  target(g, 'sun', ball(17, 10, 8), 0, 0, 0, 19);
  animated.push(t => { rays.rotation.z = t * 0.15; });
}

/* ---------- SANDCASTLE + FLAG ---------- */
{
  const g = group(scene, 0, 0, -1);
  const S = 0xffc93c, S2 = 0xf5ab23, D = 0x8a4b12;
  part(g, ball(1, 24, 12), S2, 0, 0, 0, { s: [4.4, 0.55, 3.4], ink: false });
  part(g, box(2.4, 2.2, 2.2), S, 0, 1.5, 0);
  for (const [x, z] of [[-1, -0.9], [1, -0.9], [-1, 0.9], [1, 0.9], [0, 0.9], [0, -0.9]]) part(g, box(0.5, 0.45, 0.45), S, x, 2.8, z);
  part(g, cone(1.05, 1.6, 20), S2, 0, 3.4, 0);
  part(g, cyl(0.75, 0.85, 2.0), S, -2.1, 1.2, 0.5);
  part(g, cone(0.9, 1.2, 20), S2, -2.1, 2.8, 0.5);
  part(g, cyl(0.75, 0.85, 1.9), S, 2.1, 1.15, 0.5);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; part(g, box(0.34, 0.36, 0.34), S, 2.1 + Math.cos(a) * 0.62, 2.25, 0.5 + Math.sin(a) * 0.62); }
  part(g, box(1.3, 1.1, 1.2), S, 3.3, 0.75, 0.7);
  for (const x of [2.85, 3.3, 3.75]) part(g, box(0.3, 0.3, 0.3), S, x, 1.43, 1.15);
  part(g, box(0.8, 0.9, 0.08), D, 0, 0.85, 1.12, { ink: false });                    // door
  part(g, cyl(0.4, 0.4, 0.08, 20), D, 0, 1.3, 1.12, { r: [Math.PI / 2, 0, 0], ink: false });
  for (const x of [-0.65, 0, 0.65]) part(g, box(0.28, 0.42, 0.08), D, x, 2.05, 1.12, { ink: false });
  part(g, box(0.25, 0.4, 0.08), D, 2.1, 1.5, 1.28, { ink: false });
  part(g, box(0.25, 0.4, 0.08), D, -2.1, 1.5, 1.3, { ink: false });
  part(g, cyl(0.05, 0.05, 1.2, 8), 0x1b2a4a, 0, 4.7, 0, { ink: false });               // flag pole
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 0.7); sh.lineTo(1.1, 0.35); sh.closePath();
  const fl = new THREE.Mesh(new THREE.ShapeGeometry(sh), flat(0xff2b2b, { side: THREE.DoubleSide }));
  fl.position.set(0.04, 4.6, 0); g.add(fl);
  animated.push(t => { fl.rotation.y = Math.sin(t * 3) * 0.5; });
  target(g, 'sandcastle', box(8.4, 4.0, 4), 0.4, 2.0, 0.2, 5.6);
  target(g, 'flag', ball(0.95, 10, 8), 0.4, 4.9, 0, 1.6);
  block(0.3, -1, 4.2);
}

/* ---------- UMBRELLA + DECKCHAIR ---------- */
function stripes(parent, w, h, d, n, colors, along = 'x') {
  const g = new THREE.Group(); parent.add(g);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(along === 'x' ? box(w / n, h, d) : box(w, h, d / n), toon(colors[i % colors.length]));
    if (along === 'x') m.position.x = -w / 2 + (i + 0.5) * (w / n); else m.position.z = -d / 2 + (i + 0.5) * (d / n);
    g.add(m);
  }
  const o = new THREE.Mesh(box(w + 0.09, h + 0.09, d + 0.09), INK); g.add(o);
  return g;
}
{
  const g = group(scene, -11, 0, 4);
  const tilt = group(g); tilt.rotation.z = 0.16;
  part(tilt, cyl(0.09, 0.09, 4.6, 10), 0xffffff, 0, 2.3, 0);
  const top = group(tilt, 0, 4.4, 0);
  const cols = [0xff2e4d, 0xffffff, 0xffd400, 0xffffff];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.3, 3, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), toon(cols[i % 4]));
    m.material.side = THREE.DoubleSide; top.add(m);
  }
  top.add(new THREE.Mesh(new THREE.ConeGeometry(3.55, 1.42, 24, 1, true), INK));
  part(top, ball(0.2, 10, 8), 0xff2e4d, 0, 0.75, 0);
  target(tilt, 'umbrella', cyl(1.2, 3.5, 1.6, 12), 0, 4.4, 0, 2.0);
  target(tilt, 'umbrella', cyl(0.3, 0.3, 1.2, 8), 0, 3.2, 0, 3.2);
  blob(-11, 4, 3.2); block(-11, 4, 0.5);

  const d = group(scene, -9.6, 0, 5.4, -0.5);
  const W = 0xc27a2c, F = [0x1f6bff, 0xffffff];
  const seat = stripes(d, 1.1, 0.07, 1.25, 5, F); seat.position.set(0, 0.5, 0.35); seat.rotation.x = 0.2;
  const back = stripes(d, 1.1, 0.07, 1.6, 5, F); back.position.set(0, 1.05, -0.7); back.rotation.x = -1.05;
  for (const x of [-0.62, 0.62]) {
    part(d, box(0.09, 0.09, 1.9), W, x, 0.48, 0.1, { r: [0.5, 0, 0] });
    part(d, box(0.09, 0.09, 2.3), W, x, 0.8, -0.3, { r: [-1.0, 0, 0] });
  }
  target(d, 'deckchair', box(1.7, 1.9, 2.5), 0, 0.95, -0.1, 1.6);
  block(-9.6, 5.2, 1.0);
}

/* ---------- BUCKET, SHELLS ---------- */
{
  const g = group(scene, -7, 0, 9);
  part(g, cyl(0.78, 0.56, 1.05), 0xff3030, 0, 0.53, 0);
  part(g, cyl(0.7, 0.7, 0.06), 0xffc93c, 0, 1.06, 0, { ink: false });
  part(g, new THREE.TorusGeometry(0.78, 0.08, 8, 24), 0xffd400, 0, 1.05, 0, { r: [Math.PI / 2, 0, 0], ink: false });
  part(g, new THREE.TorusGeometry(0.8, 0.055, 8, 20, Math.PI), 0x2255ff, 0, 1.0, 0, { r: [0.5, 0, 0], ink: false });
  target(g, 'bucket', cyl(1.0, 0.9, 2.0, 10), 0, 1.0, 0, 2.2);
  blob(-7, 9, 1.0); block(-7, 9, 0.95);
}
function shell(x, z, ry, color) {
  const g = group(scene, x, 0, z, ry);
  const mk = (R, extra) => {
    const s = new THREE.Shape(); s.moveTo(-0.12, 0);
    for (let i = 0; i <= 42; i++) {
      const a = 0.35 + (i / 42) * (Math.PI - 0.7);
      const r = R * (0.86 + 0.14 * Math.abs(Math.sin((i / 42) * Math.PI * 7))) + extra;
      s.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.02);
    }
    s.lineTo(0.12, 0); s.closePath(); return s;
  };
  const tip = group(g, 0, 0.1, 0); tip.rotation.x = -1.05;
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(mk(0.55, 0), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 }), toon(color));
  tip.add(m);
  const o = new THREE.Mesh(new THREE.ShapeGeometry(mk(0.55, 0.08)), flat(0x1b2a4a, { side: THREE.DoubleSide })); o.position.z = -0.05; tip.add(o);
  for (let i = 0; i < 6; i++) {
    const a = 0.55 + (i / 5) * (Math.PI - 1.1);
    const l = new THREE.Mesh(box(0.42, 0.025, 0.02), flat(0xd6457a)); l.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.15); l.rotation.z = a; tip.add(l);
  }
  target(g, 'shell', ball(0.75, 8, 6), 0, 0.3, 0, 1.1);
}
shell(-5.3, 9.9, 0.3, 0xff9ec4); shell(-8.4, 10.8, -0.4, 0xffffff); shell(14, 15, 0.2, 0xffc0de); shell(-17, 19, 0, 0xff9ec4);

/* ---------- SPADE ---------- */
{
  const g = group(scene, 4.6, 0, 2.6); g.rotation.z = -0.18;
  part(g, box(0.55, 0.7, 0.07), 0xffd400, 0, 0.3, 0);
  part(g, cyl(0.06, 0.06, 1.2, 10), 0x2255ff, 0, 1.2, 0);
  part(g, new THREE.TorusGeometry(0.17, 0.055, 8, 16), 0x2255ff, 0, 1.95, 0, { ink: false });
  target(g, 'spade', cyl(0.6, 0.6, 2.4, 8), 0, 1.1, 0, 2.5);
  blob(4.6, 2.6, 0.5);
}

/* ---------- BEACH BALL ---------- */
{
  const g = group(scene, -3, 0.75, 11);
  const cols = [0xff2e2e, 0xffffff, 0x1f6bff, 0xffd400, 0x1fcf5a, 0xffffff];
  cols.forEach((c, i) => g.add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 14, (i / 6) * Math.PI * 2, Math.PI / 3), toon(c))));
  g.add(new THREE.Mesh(ball(0.8), INK));
  part(g, ball(0.16, 10, 8), 0xffffff, 0, 0.72, 0, { ink: false });
  g.rotation.z = 0.4;
  target(g, 'ball', ball(1.0, 10, 8), 0, 0, 0, 1.2);
  const sh = blob(-3, 11, 0.7);
  animated.push(t => { const b = Math.abs(Math.sin(t * 2.2)); g.position.y = 0.75 + b * 0.5; g.rotation.y = t * 0.6; sh.scale.setScalar(1 - b * 0.25); });
  block(-3, 11, 0.9);
}

/* ---------- FLIP-FLOPS ---------- */
{
  const g = group(scene, -5.0, 0, 13.0, 0.35);
  for (const [x, ry] of [[-0.34, 0.12], [0.34, -0.1]]) {
    const f = group(g, x, 0, 0, ry);
    part(f, cyl(0.25, 0.25, 0.1, 18), 0xff3fa4, 0, 0.06, 0, { s: [1, 1, 2.1] });
    for (const sgn of [-1, 1]) part(f, box(0.06, 0.06, 0.5), 0xffe600, sgn * 0.1, 0.17, -0.02, { r: [0, sgn * -0.45, 0], ink: false });
    part(f, ball(0.06, 8, 6), 0xffe600, 0, 0.15, -0.26, { ink: false });
  }
  target(g, 'flipflops', box(1.6, 0.8, 1.5), 0, 0.3, 0, 1.2);
}

/* ---------- TOWEL + GOGGLES ---------- */
{
  const g = group(scene, 9, 0, 9, 0.25);
  const tw = stripes(g, 3, 0.06, 5, 10, [0xff4fa3, 0xffffff, 0x18c7d8, 0xffffff, 0xffd400], 'z'); tw.position.y = 0.04;
  target(g, 'towel', box(3.2, 0.25, 5.2), 0, 0.1, 0, 1.6);
  const q = group(g, 0.2, 0.3, -1.0); q.rotation.x = -0.9; q.scale.setScalar(1.35);
  part(q, box(1.0, 0.46, 0.3), 0x1f4fff, 0, 0, 0);
  for (const x of [-0.25, 0.25]) part(q, box(0.38, 0.3, 0.06), 0x9ff3ff, x, 0, 0.16, { ink: false });
  part(q, new THREE.TorusGeometry(0.5, 0.05, 6, 18, Math.PI), 0x1b2a4a, 0, 0, -0.1, { r: [-Math.PI / 2, 0, 0], ink: false });
  part(q, cyl(0.07, 0.07, 1.1, 8), 0xff7a00, 0.68, 0.3, -0.1);
  target(g, 'goggles', ball(0.95, 8, 6), 0.3, 0.5, -1.0, 1.4);
}

/* ---------- CRAB ---------- */
{
  const g = group(scene, 6, 0, 13.2);
  const R = 0xff4a1c;
  part(g, ball(0.5), R, 0, 0.42, 0, { s: [1.15, 0.7, 0.85] });
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const l = part(g, cyl(0.045, 0.045, 0.6, 6), R, s * 0.62, 0.22, -0.2 + i * 0.2, { r: [0, 0, s * 0.9], ink: false }); legs.push([l, s, i]); }
    part(g, cyl(0.06, 0.06, 0.5, 6), R, s * 0.62, 0.62, 0.25, { r: [0, 0, s * -0.7], ink: false });
    part(g, ball(0.22, 12, 8), R, s * 0.85, 0.85, 0.25, { s: [1, 1.2, 0.8] });
    part(g, cyl(0.035, 0.035, 0.3, 6), R, s * 0.18, 0.85, 0.2, { ink: false });
    part(g, ball(0.12, 10, 8), 0xffffff, s * 0.18, 1.02, 0.2);
    part(g, ball(0.055, 8, 6), 0x1b2a4a, s * 0.18, 1.03, 0.3, { ink: false });
  }
  part(g, new THREE.TorusGeometry(0.16, 0.03, 6, 12, Math.PI), 0x1b2a4a, 0, 0.45, 0.42, { r: [0, 0, Math.PI], ink: false });
  target(g, 'crab', ball(1.0, 8, 6), 0, 0.6, 0, 1.6);
  const sh = blob(6, 13.2, 0.6);
  animated.push(t => {
    g.position.x = 6 + Math.sin(t * 0.7) * 1.6; sh.position.x = g.position.x;
    g.position.y = Math.abs(Math.sin(t * 7)) * 0.04;
    legs.forEach(([l, s, i]) => { l.rotation.z = s * (0.9 + Math.sin(t * 9 + i * 2) * 0.25); });
  });
}

/* ---------- STARFISH ---------- */
function starShape(R, r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  s.closePath(); return s;
}
function starfish(x, z, ry, color) {
  const g = group(scene, x, 0.2, z, ry);
  const tip = group(g); tip.rotation.x = -1.2;
  tip.add(new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(0.62, 0.3), { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), toon(color)));
  const o = new THREE.Mesh(new THREE.ShapeGeometry(starShape(0.78, 0.4)), flat(0x1b2a4a, { side: THREE.DoubleSide })); o.position.z = -0.06; tip.add(o);
  for (const ex of [-0.1, 0.1]) { const e = new THREE.Mesh(ball(0.035, 8, 6), flat(0x1b2a4a)); e.position.set(ex, 0.06, 0.19); tip.add(e); }
  const sm = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 6, 10, Math.PI), flat(0x1b2a4a)); sm.rotation.z = Math.PI; sm.position.set(0, -0.03, 0.19); tip.add(sm);
  target(g, 'starfish', ball(0.9, 8, 6), 0, 0.1, 0, 1.2);
}
starfish(5.5, -3.2, 0.2, 0xff7a1a); starfish(-6.5, -3.8, -0.3, 0xff4f8b); starfish(15, -2.6, 0.1, 0xff7a1a); starfish(-16, -3, 0.4, 0xffb01a);

/* ---------- SURFBOARD ---------- */
{
  const g = group(scene, 17, 0, 2, -0.75); g.rotation.z = 0.09;
  part(g, ball(1, 24, 16), 0x00cdbb, 0, 2.3, 0, { s: [0.8, 2.5, 0.1], t: 0.05 });
  part(g, box(0.16, 4.5, 0.24), 0xffef3a, 0, 2.3, 0, { ink: false });
  part(g, box(1.2, 0.2, 0.23), 0xff3fa4, 0, 3.2, 0, { ink: false });
  part(g, ball(1, 16, 8), 0xffc93c, 0, 0, 0, { s: [1.3, 0.35, 1.0], ink: false });
  target(g, 'surfboard', box(2.0, 5.0, 1.0), 0, 2.4, 0, 5.2);
  blob(17, 2, 1.1); block(17, 2, 0.9);
}

/* ---------- BOAT ---------- */
{
  const g = group(scene, 20, 0, -46); g.scale.setScalar(1.6);
  const hs = new THREE.Shape(); hs.moveTo(-3.6, 1.3); hs.lineTo(3.9, 1.3); hs.lineTo(2.6, 0); hs.lineTo(-2.6, 0); hs.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 1.8, bevelEnabled: false }), toon(0xff4a2e)); hull.position.z = -0.9; g.add(hull);
  const ho = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 2.0, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.02, bevelSegments: 1 }), INK); ho.position.z = -1.0; g.add(ho);
  part(g, box(7.5, 0.25, 1.9), 0xffffff, 0.15, 1.35, 0, { ink: false });
  part(g, cyl(0.1, 0.1, 7.5, 8), 0x6b3a12, 0, 5.0, 0, { ink: false });
  const tri = (pts, c) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.lineTo(...pts[1]); s.lineTo(...pts[2]); s.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), flat(c, { side: THREE.DoubleSide })); g.add(m); return m; };
  tri([[0.15, 1.5], [0.15, 8.7], [4.0, 1.5]], 0x1b2a4a).position.z = -0.03;
  tri([[0.3, 1.75], [0.3, 8.2], [3.6, 1.75]], 0xffffff);
  tri([[-0.15, 1.6], [-0.15, 7.4], [-3.0, 1.6]], 0x1b2a4a).position.z = -0.03;
  tri([[-0.3, 1.85], [-0.3, 6.8], [-2.6, 1.85]], 0xffd400);
  tri([[0, 8.2], [0, 9], [1.1, 8.6]], 0xff2b2b);
  target(g, 'boat', ball(5.5, 8, 6), 0, 4, 0, 10.5);
  animated.push(t => { g.position.x = 20 + Math.sin(t * 0.08) * 7; g.position.y = Math.sin(t * 1.3) * 0.3 - 0.2; g.rotation.z = Math.sin(t * 1.1) * 0.05; });
}

/* ---------- SEAGULLS ---------- */
function gull(parent, flying) {
  const g = new THREE.Group(); parent.add(g);
  part(g, ball(1, 16, 12), 0xffffff, 0, 0, 0, { s: [0.5, 0.48, 1.0], t: 0.06 });
  part(g, ball(0.4, 14, 10), 0xffffff, 0, 0.38, 0.85, { t: 0.06 });
  part(g, cone(0.14, 0.5, 8), 0xffb300, 0, 0.34, 1.4, { r: [Math.PI / 2, 0, 0], ink: false });
  for (const s of [-1, 1]) part(g, ball(0.06, 8, 6), 0x1b2a4a, s * 0.3, 0.5, 1.05, { ink: false });
  part(g, box(0.5, 0.06, 0.6), 0x9aa7b8, 0, 0.05, -1.1, { ink: false });
  const wings = [];
  for (const s of [-1, 1]) {
    const piv = group(g, s * 0.35, 0.2, 0);
    part(piv, box(2.0, 0.09, 0.9), 0xffffff, s * 1.0, 0, 0, { t: 0.05 });
    part(piv, box(0.7, 0.1, 0.92), 0x6f7d92, s * 2.2, 0, 0, { ink: false });
    if (!flying) { piv.rotation.z = s * -1.35; piv.scale.setScalar(0.55); piv.position.y = 0.3; }
    wings.push([piv, s]);
  }
  if (!flying) for (const s of [-1, 1]) part(g, cyl(0.04, 0.04, 0.6, 6), 0xff9d00, s * 0.2, -0.7, 0, { ink: false });
  if (flying) animated.push(t => wings.forEach(([p, s]) => { p.rotation.z = s * Math.sin(t * 5) * 0.55; }));
  return g;
}
[[0, 9, 0.2], [2.6, 12, 0.17]].forEach(([ph, y, sp]) => {
  const b = gull(scene, true); b.scale.setScalar(1.3);
  target(b, 'seagull', ball(2.6, 8, 6), 0, 0, 0, 2.6);
  animated.push(t => { const a = t * sp + ph; b.position.set(Math.cos(a) * 15, y + Math.sin(t * 0.7 + ph), -3 + Math.sin(a) * 13); b.rotation.y = -a; });
});
{
  part(scene, cyl(0.26, 0.3, 2.0, 10), 0x9c5a1c, -20, 1.0, 0);
  const b = gull(scene, false); b.scale.setScalar(0.7); b.position.set(-20, 2.75, 0); b.rotation.y = 0.9;
  target(b, 'seagull', ball(1.6, 8, 6), 0, 0, 0, 1.9);
  blob(-20, 0, 0.5); block(-20, 0, 0.6);
}

/* ---------- PALM TREES ---------- */
function palm(x, z, h, lean) {
  const g = group(scene, x, 0, z);
  const n = 7;
  let tx = 0;
  for (let i = 0; i < n; i++) {
    tx = lean * Math.pow(i / (n - 1), 2);
    part(g, cyl(0.36 - i * 0.02, 0.44 - i * 0.02, h / n + 0.08, 10), i % 2 ? 0xb5681f : 0xc97a2a, tx, (i + 0.5) * h / n, 0);
  }
  const top = group(g, tx, h, 0);
  for (let i = 0; i < 8; i++) {
    const p = group(top, 0, 0, 0, (i / 8) * Math.PI * 2); p.rotation.x = 0.5 + (i % 2) * 0.22;
    part(p, ball(1, 10, 8), i % 2 ? 0x18b84a : 0x2fd95c, 0, 0, 1.8, { s: [0.5, 0.1, 1.9], t: 0.05 });
  }
  for (const [cx, cz] of [[0.3, 0.2], [-0.25, 0.25], [0, -0.3]]) part(top, ball(0.26, 10, 8), 0x6b3a12, cx, -0.35, cz);
  target(g, 'palm', cyl(0.9, 0.9, h, 8), lean * 0.4, h / 2, 0, h + 3);
  target(g, 'palm', ball(3.4, 8, 6), tx, h - 0.4, 0, 3.6);
  blob(x, z, 1.6); block(x, z, 0.8);
}
palm(-27, 37, 8, 1.4); palm(-12, 39, 9.5, -1.2); palm(5, 38, 8.5, 1.0); palm(31, 38, 9, -1.4); palm(-40, 39, 9, 1.0); palm(44, 40, 8, 1.2);

/* ---------- ICE CREAM SHOP ---------- */
{
  const g = group(scene, 20, 0, 31, Math.atan2(START.x - 20, START.z - 31));
  part(g, box(4.4, 2.8, 3.2), 0xfff2d0, 0, 1.4, 0);
  for (let i = 0; i < 5; i++) part(g, box(0.44, 1.0, 0.06), 0xff6fb0, -1.76 + i * 0.88, 0.5, 1.61, { ink: false });
  part(g, box(3.2, 1.25, 0.08), 0x4a2c1a, 0, 1.85, 1.6, { ink: false });
  part(g, box(3.8, 0.16, 0.7), 0xffffff, 0, 1.15, 1.85);
  const aw = stripes(g, 4.8, 0.12, 1.5, 8, [0xff2e4d, 0xffffff]); aw.position.set(0, 2.75, 2.2); aw.rotation.x = 0.35;
  part(g, box(4.9, 0.3, 3.7), 0xff2e4d, 0, 2.95, 0);
  const ice = group(g, 0, 3.1, 0);
  part(ice, cone(0.95, 2.4, 18), 0xe9a047, 0, 1.2, 0, { r: [Math.PI, 0, 0] });
  part(ice, ball(1.1), 0xff6fb0, 0, 2.9, 0);
  part(ice, ball(0.92), 0x8df5d2, 0, 4.2, 0);
  part(ice, ball(0.28, 10, 8), 0xff1f1f, 0, 5.2, 0);
  // a little one on the counter too
  const sm = group(g, 1.2, 1.25, 1.85); sm.scale.setScalar(0.22);
  part(sm, cone(0.95, 2.4, 14), 0xe9a047, 0, 1.2, 0, { r: [Math.PI, 0, 0], ink: false });
  part(sm, ball(1.1, 12, 8), 0xfff7e0, 0, 2.9, 0, { ink: false });
  target(g, 'icecream', cyl(1.6, 1.4, 5.8, 10), 0, 5.8, 0, 6.2);
  target(g, 'icecream', ball(0.6, 8, 6), 1.2, 1.7, 1.85, 1.2);
  animated.push(t => { ice.rotation.y = t * 0.5; });
  blob(20, 31, 3.6); block(20, 31, 3.4);
}

/* ---------- LIGHTHOUSE ---------- */
{
  const g = group(scene, -30, 0, -52);
  const rock = (x, y, z, s) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: 0x8794a8, gradientMap: grad, flatShading: true })); m.position.set(x, y, z); m.scale.set(s * 1.3, s * 0.7, s); m.rotation.y = x; g.add(m); };
  rock(0, 0.5, 0, 7); rock(5, 0.3, 2, 4); rock(-5.5, 0.2, 1, 4.5); rock(2, 0.2, 4.5, 3.5); rock(-2, 0.3, -4, 4);
  let y = 3.2;
  for (let i = 0; i < 5; i++) {
    const r0 = 3.2 - i * 0.26, r1 = r0 - 0.26;
    part(g, cyl(r1, r0, 3.3, 24), i % 2 ? 0xffffff : 0xff2e2e, 0, y + 1.65, 0, { t: 0.14 }); y += 3.3;
  }
  part(g, cyl(2.7, 2.7, 0.45, 24), 0x1b2a4a, 0, y + 0.2, 0, { ink: false });
  const lamp = new THREE.Mesh(cyl(1.5, 1.5, 2.2, 16), flat(0xfff36b)); lamp.position.y = y + 1.5; ink(lamp, 0.14); g.add(lamp);
  part(g, cone(2.1, 2.0, 24), 0xff2e2e, 0, y + 3.6, 0, { t: 0.14 });
  part(g, box(1.1, 2.0, 0.2), 0x4a2c1a, 0.6, 4.2, 3.0, { r: [0, 0.3, 0], ink: false });
  target(g, 'lighthouse', cyl(4.8, 5.5, 26, 10), 0, 12.5, 0, 27);
  animated.push(t => { lamp.material.color.setHex(Math.sin(t * 2.5) > 0 ? 0xfff36b : 0xffc400); });
}
/* a few rocks on the beach for fun */
[[-26, 6, 1.4], [27, 12, 1.1], [-30, 24, 1.7], [30, -1, 1.5]].forEach(([x, z, s]) => {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: 0x9aa6b8, gradientMap: grad, flatShading: true }));
  m.position.set(x, s * 0.35, z); m.scale.set(s * 1.3, s * 0.7, s); m.rotation.y = x; ink(m, 0.06); scene.add(m); block(x, z, s * 1.2);
});

/* ---------- clue arrow ---------- */
const arrow = new THREE.Group();
{
  const a = new THREE.Mesh(cone(0.45, 0.9, 16), flat(0xffe600)); a.rotation.x = Math.PI; a.position.y = 0.45; arrow.add(a);
  const s = new THREE.Mesh(cyl(0.18, 0.18, 0.7, 12), flat(0xffe600)); s.position.y = 1.2; arrow.add(s);
  const ao = new THREE.Mesh(cone(0.58, 1.1, 16), INK); ao.rotation.x = Math.PI; ao.position.y = 0.45; arrow.add(ao);
  const so = new THREE.Mesh(cyl(0.26, 0.26, 0.8, 12), INK); so.position.y = 1.2; arrow.add(so);
  arrow.visible = false; scene.add(arrow);
}
const v3 = new THREE.Vector3();
function nearestAnchor(key) {
  let best = null, bd = Infinity;
  for (const a of anchors[key]) { a.obj.getWorldPosition(v3); const d = v3.distanceToSquared(camera.position); if (d < bd) { bd = d; best = a; } }
  return best;
}

/* ---------- sound ---------- */
const clips = {};
let current = null, currentDone = null;
function say(name) {
  if (current) { current.pause(); current.onended = null; }
  if (currentDone) { const d = currentDone; currentDone = null; d(false); }
  return new Promise(res => {
    const a = clips[name] || (clips[name] = new Audio(`audio/${name}.mp3`));
    current = a; currentDone = res;
    const done = ok => { if (currentDone === res) { currentDone = null; res(ok); } };
    a.onended = () => done(true); a.onerror = () => done(false);
    try { a.currentTime = 0; } catch (e) {}
    const p = a.play(); if (p && p.catch) p.catch(() => done(false));
  });
}
const preload = name => { if (!clips[name]) { const a = new Audio(`audio/${name}.mp3`); a.preload = 'auto'; clips[name] = a; } };
let actx = null;
function startAmbience() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const len = actx.sampleRate * 2, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    const gain = actx.createGain(); gain.gain.value = 0.03;
    const lfo = actx.createOscillator(); lfo.frequency.value = 0.13; const lg = actx.createGain(); lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(gain.gain); src.connect(lp); lp.connect(gain); gain.connect(actx.destination); src.start(); lfo.start();
  } catch (e) { actx = null; }
}
function ding(good) {
  if (!actx) return;
  const notes = good ? [660, 880, 1320] : [300, 240];
  notes.forEach((f, i) => {
    const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 0.11;
    o.type = good ? 'triangle' : 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 0.4);
  });
}

/* ---------- game flow ---------- */
const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
let state = 'menu', idx = 0, wrongs = 0, askedAt = 0, run = 0, toastTimer = 0;
const found = new Set();

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }
function confetti(n = 46) {
  const box = $('confetti'), cols = ['#ff3b30', '#ffd400', '#18c7d8', '#ff4fa3', '#18b85a', '#1f6bff'];
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'); e.style.left = Math.random() * 100 + 'vw'; e.style.background = cols[i % cols.length];
    e.style.animationDuration = 1.4 + Math.random() * 1.6 + 's'; e.style.animationDelay = Math.random() * 0.4 + 's';
    box.appendChild(e); setTimeout(() => e.remove(), 3600);
  }
}
function ask(i) {
  idx = i; state = 'hunt'; wrongs = 0; askedAt = performance.now(); arrow.visible = false;
  const it = ITEMS[i];
  $('findLine').innerHTML = `Find ${it.the} <span id="word">${it.word}</span>`;
  $('hintLine').textContent = it.hint;
  if (ITEMS[i + 1]) { preload('find_' + ITEMS[i + 1].key); preload('found_' + ITEMS[i + 1].key); }
  preload('found_' + it.key);
  say('find_' + it.key);
}
async function begin() {
  const my = ++run;
  found.clear(); $('count').textContent = '0'; arrow.visible = false;
  pos.x = START.x; pos.z = START.z; yaw = 0; pitch = 0;
  $('menu').classList.add('hidden'); $('end').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('findLine').innerHTML = 'Welcome to the <span id="word">beach</span>!'; $('hintLine').textContent = 'Listen carefully, look around, and tap the things you find.';
  if (!actx) startAmbience(); else if (actx.state === 'suspended') actx.resume();
  state = 'intro'; preload('find_' + ITEMS[0].key); preload('wrong1'); preload('wrong2');
  const ok = await say('intro'); if (my !== run) return;
  if (!ok) await wait(1500);
  if (my === run && state === 'intro') ask(0);
}
async function onFound(it) {
  const my = run;
  state = 'celebrate'; arrow.visible = false; found.add(it.key);
  $('count').textContent = found.size; ding(true); confetti();
  $('cardWord').textContent = it.word; $('card').classList.add('show');
  const ok = await say('found_' + it.key); if (my !== run) return;
  await wait(ok ? 500 : 1800); if (my !== run) return;
  $('card').classList.remove('show');
  if (idx + 1 < ITEMS.length) ask(idx + 1); else finish();
}
async function finish() {
  state = 'done'; confetti(120);
  $('wordList').innerHTML = ITEMS.map(i => `<span>${i.word}</span>`).join('');
  $('hud').classList.add('hidden'); $('end').classList.remove('hidden');
  say('win'); setTimeout(() => confetti(80), 1200);
}
function onWrong(key) {
  const it = BY_KEY[key]; wrongs++; ding(false);
  toast(`${it.plural ? 'Those are' : 'That is'} ${it.the} ${it.word}. Try again!`);
  say(wrongs % 2 ? 'wrong1' : 'wrong2');
  if (wrongs >= 2) showArrow();
}
function showArrow() { if (state === 'hunt') arrow.visible = true; }

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(cx, cy) {
  if (state !== 'hunt') return;
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(hits, false);
  if (!h.length) return;
  const want = ITEMS[idx].key;
  // be kind to small fingers: the wanted thing wins if it is anywhere along the tap
  const key = h.some(x => x.object.userData.key === want) && h[0].object.userData.key !== want && h.findIndex(x => x.object.userData.key === want) < 3
    ? want : h[0].object.userData.key;
  if (key === want) onFound(ITEMS[idx]); else onWrong(key);
}

$('start').addEventListener('click', begin);
$('replay').addEventListener('click', begin);
$('again').addEventListener('click', () => { if (state === 'hunt') { askedAt = performance.now(); say('find_' + ITEMS[idx].key); } });
$('hintBtn').addEventListener('click', () => { if (state === 'hunt') { showArrow(); say('find_' + ITEMS[idx].key); } });

/* ---------- controls ---------- */
const pos = { x: START.x, z: START.z };
let yaw = 0, pitch = 0, bob = 0;
const keys = new Set();
window.addEventListener('keydown', e => { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

let look = null;
canvas.addEventListener('pointerdown', e => {
  if (look) return;
  look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!look || e.pointerId !== look.id) return;
  const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY;
  look.moved += Math.abs(dx) + Math.abs(dy);
  if (look.moved > 8) { yaw -= dx * 0.0045; pitch = Math.max(-1.0, Math.min(1.25, pitch - dy * 0.0045)); }
});
const endLook = e => {
  if (!look || e.pointerId !== look.id) return;
  const tap = look.moved <= 10 && performance.now() - look.t < 700 && e.type === 'pointerup';
  look = null; if (tap) pick(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);
canvas.addEventListener('contextmenu', e => e.preventDefault());

const stick = $('stick'), knob = $('knob'); const joy = { id: null, x: 0, y: 0 };
function joyMove(e) {
  const r = stick.getBoundingClientRect(), R = r.width / 2;
  let x = (e.clientX - (r.left + R)) / R, y = (e.clientY - (r.top + R)) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  joy.x = x; joy.y = y; knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
}
stick.addEventListener('pointerdown', e => { joy.id = e.pointerId; stick.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
stick.addEventListener('pointermove', e => { if (e.pointerId === joy.id) joyMove(e); });
const joyEnd = e => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; } };
stick.addEventListener('pointerup', joyEnd); stick.addEventListener('pointercancel', joyEnd);

function move(dt) {
  let f = 0, turn = 0;
  if (keys.has('ArrowUp') || keys.has('KeyW')) f += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) f -= 1;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) turn += 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) turn -= 1;
  if (Math.abs(joy.y) > 0.15) f -= joy.y;
  if (Math.abs(joy.x) > 0.2) turn -= joy.x;
  yaw += turn * 1.7 * dt;
  if (f && state !== 'menu' && state !== 'done') {
    const sp = 5.5 * Math.max(-1, Math.min(1, f)) * dt;
    pos.x -= Math.sin(yaw) * sp; pos.z -= Math.cos(yaw) * sp;
    bob += Math.abs(sp) * 1.6;
  }
  for (const o of obstacles) {
    const dx = pos.x - o.x, dz = pos.z - o.z, d = Math.hypot(dx, dz), m = o.r + 0.5;
    if (d < m && d > 1e-4) { pos.x = o.x + (dx / d) * m; pos.z = o.z + (dz / d) * m; }
  }
  pos.x = Math.max(-34, Math.min(34, pos.x)); pos.z = Math.max(-1.5, Math.min(34, pos.z));
  camera.position.set(pos.x, EYE + Math.sin(bob) * 0.05, pos.z);
  camera.rotation.set(pitch, yaw, 0);
}

/* ---------- loop ---------- */
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  if (state === 'menu') yaw = Math.sin(t * 0.15) * 0.5;       // gentle look-around behind the menu
  move(dt);
  for (const f of animated) f(t, dt);
  if (state === 'hunt') {
    if (!arrow.visible && performance.now() - askedAt > 30000) arrow.visible = true;   // stuck? show a clue
    if (arrow.visible) {
      const a = nearestAnchor(ITEMS[idx].key); a.obj.getWorldPosition(v3);
      const d = v3.distanceTo(camera.position), s = Math.max(1, Math.min(9, d / 11));
      arrow.position.set(v3.x, v3.y + a.y + (0.3 + Math.abs(Math.sin(t * 4)) * 0.6) * s, v3.z);
      arrow.scale.setScalar(s); arrow.rotation.y = t * 2;
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

/* small hook for testing */
window.__beach = { ITEMS, get state() { return state; }, get idx() { return idx; }, pos, camera, anchors, pick,
  look(y, p) { yaw = y; pitch = p; move(0); camera.updateMatrixWorld(true); scene.updateMatrixWorld(true); },
  probe(cx, cy) { ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObjects(hits, false).map(h => h.object.userData.key); },
findNow() { if (state === 'hunt') onFound(ITEMS[idx]); } };

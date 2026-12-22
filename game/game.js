/* 우리가족 마크게임
   1. 도구와 소리  2. 블록 무늬  3. 세상  4. 화면  5. 인물  6. 소품과 네 공간
   7. 상태와 저장  8. 말썽꾼과 행동  9. 조작  10. 매 프레임   (가족의 말과 할 일은 family.js) */
(() => {
'use strict';
const $ = i => document.getElementById(i);
const clamp = (n, a = 0, b = 100) => Math.max(a, Math.min(b, n));
const lerp = (a, b, k) => a + (b - a) * k;
const pick = a => a[Math.floor(Math.random() * a.length)];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // 마을 모양은 늘 같다

/* ───── 1. 소리 ───── */
let ac = null, mute = false;
function beep(f, d = .12, type = 'square', to = f, vol = .05, wait = 0) {
  if (!ac || mute) return;
  const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const SFX = {
  jump: () => beep(240, .13, 'square', 480, .03), hit: () => beep(160, .08, 'square', 70, .06),
  shout: () => { beep(300, .12, 'sawtooth', 190, .05); beep(220, .16, 'sawtooth', 140, .05, .07); },
  get: () => [523, 659, 784].forEach((f, i) => beep(f, .1, 'square', f, .04, i * .07)),
  bad: () => { beep(330, .18, 'sawtooth', 110, .06); beep(200, .3, 'sawtooth', 60, .05, .12); },
  pop: () => beep(600, .1, 'triangle', 1200, .07), win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, .16, 'square', f, .05, i * .13)),
  roar: () => { beep(520, .5, 'sawtooth', 120, .1); beep(390, .6, 'square', 90, .07, .05); }, shoot: () => beep(900, .07, 'square', 300, .03),
  song: () => [[392, 0], [440, .25], [523, .5], [523, .9], [440, 1.15], [392, 1.4], [330, 1.7], [392, 2.2], [523, 2.5], [587, 2.8], [659, 3.1], [587, 3.6], [523, 3.9]].forEach(([f, t]) => { beep(f, .24, 'triangle', f, .1, t); beep(f / 2, .2, 'square', f / 2, .02, t); }),
  latte: () => [392, 330, 294, 262].forEach((f, i) => beep(f, .3, 'triangle', f * .97, .09, i * .16)),
};

/* ───── 2. 블록 무늬: 16×16 그림을 코드로 그린다 ───── */
const atlas = document.createElement('canvas'); atlas.width = atlas.height = 256;
const actx = atlas.getContext('2d'); let tiles = 0;
const mix = (hex, k) => { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map(s => { const v = n >> s & 255; return Math.round(clamp(k > 0 ? v + (255 - v) * k : v * (1 + k), 0, 255)).toString(16).padStart(2, '0'); }).join(''); };
function tile(fn) { const i = tiles++, ox = i % 16 * 16, oy = (i >> 4) * 16; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { actx.fillStyle = fn(x, y); actx.fillRect(ox + x, oy + y, 1, 1); } return i; }
const noise = (c, v = .1) => () => mix(c, (rnd() - .5) * 2 * v);
const brick = (c, m) => (x, y) => y % 4 == 3 || (x + (y >> 2) % 2 * 4) % 8 == 7 ? m : mix(c, (rnd() - .5) * .16);
const plank = c => (x, y) => y % 5 == 4 ? mix(c, -.35) : mix(c, (rnd() - .5) * .14);
const frame = (c, e) => (x, y) => x == 0 || y == 0 || x == 15 || y == 15 ? e : mix(c, (rnd() - .5) * .06);
const pane = (g, f) => (x, y) => x < 2 || y < 2 || x > 13 || y > 13 ? f : x == 7 || x == 8 ? f : mix(g, (x + y) % 11 < 2 ? .35 : 0);
const B = [null]; const ID = {};
function block(name, side, top = side, o = {}) { const s = tile(side); ID[name] = B.length; B.push({ name, s, t: top === side ? s : tile(top), ...o }); }
block('grass', (x, y) => y < 4 + (x * 7 % 3) ? mix('#62b648', (rnd() - .5) * .2) : mix('#94623b', (rnd() - .5) * .2), noise('#6cc04f', .1));
block('road', noise('#5b5f69', .09)); block('line', (x) => x > 5 && x < 10 ? '#ffe778' : mix('#5b5f69', (rnd() - .5) * .15));
block('walk', (x, y) => x == 0 || y == 0 ? '#aeb2ba' : mix('#cdd0d6', (rnd() - .5) * .08));
block('brick', brick('#d2603c', '#e9cdb8')); block('cream', noise('#ffe9c2', .04)); block('roof', plank('#a93226'));
block('blue', frame('#2f58b5', '#24469a')); block('white', frame('#f4f4f1', '#dcdcd6')); block('red', frame('#d81e26', '#ad151c'));
block('yellow', frame('#ffd21f', '#dfae00')); block('wood', plank('#a8703f')); block('dark', noise('#3c3f49', .08));
block('trunk', (x) => x % 4 == 3 ? '#5f3e22' : mix('#7d5430', (rnd() - .5) * .2)); block('leaf', (x, y) => rnd() < .16 ? '#2f7a2f' : mix('#4aa03e', (rnd() - .5) * .3));
block('water', (x, y) => (x + y * 3) % 13 < 2 ? '#9adcff' : mix('#3f9fe6', (rnd() - .5) * .08)); block('sand', noise('#ecd9a0', .07));
block('win', pane('#7fb4e6', '#e6ebf2')); block('lit', pane('#8cc0ee', '#e6ebf2'), undefined, { glow: 1 });
block('glass', (x, y) => x == 0 || y == 0 ? '#1f4f9c' : mix('#4d8fe0', (x + y) % 16 < 3 ? .35 : (rnd() - .5) * .05)); block('glasslit', (x, y) => x == 0 || y == 0 ? '#1f4f9c' : mix('#5fa0ea', (x + y) % 16 < 3 ? .35 : 0), undefined, { glow: 1 });
block('box', (x, y) => x == 0 || y == 0 || x == 15 || y == 15 ? '#8f6536' : y > 6 && y < 9 ? '#e8d3a4' : mix('#c99757', (rnd() - .5) * .08), (x, y) => x > 6 && x < 9 ? '#e8d3a4' : mix('#d3a364', (rnd() - .5) * .08));
block('books', (x, y) => y == 0 || y == 8 ? '#6d4323' : ['#d81e26', '#1746d1', '#f4f4f1', '#2f9e5a', '#ffd21f', '#7b3fa0'][((x >> 1) + (y > 8 ? 3 : 0)) % 6]);
block('paper', noise('#fbfbf7', .02)); block('rule', (x, y) => y == 8 ? '#9fb7e8' : '#fbfbf7'); block('pad', (x, y) => x < 1 || y < 1 || x > 14 || y > 14 ? '#1746d1' : '#dbe5ff');
block('coffee', noise('#8a5227', .1)); block('step', frame('#ffe778', '#17171a')); block('step2', frame('#ffb347', '#17171a'));
block('tile', (x, y) => x == 0 || y == 0 ? '#b9c0cc' : mix('#dfe3ea', (rnd() - .5) * .05)); block('oak', plank('#b87c48')); block('teal', frame('#3d8f8a', '#2c6d69')); block('olive', frame('#5d6b3c', '#46522d'));
block('carpet', noise('#8fa3c0', .08)); block('dirt', noise('#b59a6a', .1)); block('slab', (x, y) => x == 0 || y == 0 ? '#8b9186' : mix('#aab0a4', (rnd() - .5) * .07)); block('rug', noise('#d9774f', .06)); block('rug2', (x, y) => (x + y) % 8 < 2 ? '#fff0d8' : mix('#e58f62', (rnd() - .5) * .08));
block('sack', (x, y) => y % 8 == 7 || (x + (y >> 3) * 8) % 16 == 15 ? '#7a6a45' : mix('#a89566', (rnd() - .5) * .14)); block('doll', (x, y) => (x == 4 || x == 11) && y > 4 && y < 8 ? '#17171a' : y == 10 && x > 5 && x < 10 ? '#d81e26' : x == 0 || y == 0 || x == 15 || y == 15 ? ((x + y) % 2 ? '#ffffff' : '#e0709a') : mix('#ff9dbb', (rnd() - .5) * .06), noise('#ff9dbb', .06));
const HID = 250; // 보이지 않지만 단단한 칸 (책상, 가전, 울타리)

/* ───── 3. 세상: 28×28 정사각형 공간 네 개가 맞붙어 56×56 정사각형이 된다 ───── */
const W = 72, H = 26, vox = new Uint8Array(W * W * H);
const at = (x, y, z) => x + z * W + y * W * W;
const get = (x, y, z) => x < 0 || z < 0 || x >= W || z >= W || y < 0 ? 1 : y >= H ? 0 : vox[at(x, y, z)];
const put = (x, y, z, n) => { if (x >= 0 && z >= 0 && x < W && z < W && y >= 0 && y < H) vox[at(x, y, z)] = typeof n == 'string' ? ID[n] : n; };
const fill = (x0, y0, z0, x1, y1, z1, n) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, typeof n == 'function' ? n(x, y, z) : n); };
{
  fill(0, 0, 0, W - 1, 0, W - 1, 'grass');
  const zone = (x, z, floor, edge) => { fill(x, 0, z, x + 27, 0, z + 27, floor); fill(x, 0, z, x + 27, 0, z, edge); fill(x, 0, z + 27, x + 27, 0, z + 27, edge); fill(x, 0, z, x, 0, z + 27, edge); fill(x + 27, 0, z, x + 27, 0, z + 27, edge); };
  zone(8, 8, 'tile', 'blue'); zone(36, 8, 'cream', 'yellow'); zone(8, 36, 'oak', 'teal'); zone(36, 36, 'dirt', 'olive');
  fill(37, 0, 9, 48, 0, 20, 'wood'); fill(52, 0, 9, 62, 0, 20, 'carpet'); // 초등 교실, 학원
  fill(50, 1, 9, 50, 2, 16, 'wood'); // 두 교실 사이 낮은 칸막이
  fill(18, 0, 46, 25, 0, 53, 'rug'); fill(19, 0, 47, 24, 0, 52, 'rug2'); // 배림이 방 러그
  fill(44, 0, 38, 56, 0, 44, 'slab'); fill(38, 0, 56, 49, 0, 61, 'wood'); // 상황실, 생활관
  fill(46, 0, 46, 53, 0, 53, (x, y, z) => (x - 49.5) ** 2 + (z - 49.5) ** 2 < 17 ? 'grass' : 'dirt');
  // 바깥 울타리: 아부지, 엄니, 배림이 쪽은 낮은 생울타리와 벽
  fill(8, 1, 7, 63, 2, 7, 'leaf'); fill(7, 1, 7, 7, 2, 35, 'leaf'); fill(64, 1, 7, 64, 2, 35, 'leaf'); fill(7, 1, 36, 7, 3, 64, 'brick'); fill(7, 1, 64, 35, 3, 64, 'brick');
  const house = (x, z, w, d) => { const h = 4 + Math.floor(rnd() * 7), c = ['cream', 'brick', 'white', 'yellow'][Math.floor(rnd() * 4)]; fill(x, 1, z, x + w - 1, h, z + d - 1, (X, Y, Z) => Y > 1 && Y < h && Y % 2 == 0 && (X + Z) % 2 ? (rnd() < .5 ? 'lit' : 'win') : c); fill(x, h + 1, z, x + w - 1, h + 1, z + d - 1, 'roof'); };
  for (let i = 0; i < W; i += 6) { house(i, 0, 5, 4); if (i < 34) house(0, i, 4, 5); if (i < 34) house(W - 4, i, 4, 5); if (i < 34) house(i, W - 4, 5, 4); if (i > 33) house(0, i, 4, 5); }
  // 똘이 쪽은 산
  for (let x = 38; x < W; x++) for (let z = 38; z < W; z++) { const e = Math.max(x - 64, z - 64); if (e < 1) continue; const h = Math.floor(e * 1.1 + Math.sin(x * .55) * 1.4 + Math.cos(z * .5) * 1.4 + rnd()); if (h > 0) fill(x, 1, z, x, h, z, 'grass'); if (rnd() < .09) { fill(x, h + 1, z, x, h + 2, z, 'trunk'); fill(x - 1, h + 3, z - 1, x + 1, h + 3, z + 1, 'leaf'); put(x, h + 4, z, 'leaf'); } }
  for (const [x, z] of [[5, 12], [5, 26], [66, 14], [66, 28], [20, 5], [44, 5], [5, 44], [5, 58], [18, 66], [30, 66]]) { fill(x, 1, z, x, 3, z, 'trunk'); fill(x - 1, 4, z - 1, x + 1, 5, z + 1, 'leaf'); put(x, 6, z, 'leaf'); }
}

/* ───── 4. 화면 ───── */
if (!window.THREE) { $('title').hidden = true; $('fail').hidden = false; return; }
const T = THREE, coarse = matchMedia('(pointer:coarse)').matches;
let R; try { R = new T.WebGLRenderer({ canvas: $('view'), antialias: !coarse, powerPreference: 'high-performance' }); } catch { $('title').hidden = true; $('fail').hidden = false; return; }
R.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(62, 1, .1, 170); scene.fog = new T.Fog('#8fd0ff', 45, 120); scene.background = new T.Color('#8fd0ff');
const hemi = new T.HemisphereLight('#ffffff', '#8a8f70', 1.7), sun = new T.DirectionalLight('#fff2d6', 2.4);
sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 110 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .03; scene.add(hemi, sun, sun.target);
const tex = new T.CanvasTexture(atlas); tex.magFilter = tex.minFilter = T.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = T.SRGBColorSpace;
const mat = new T.MeshLambertMaterial({ map: tex, vertexColors: true }), matG = new T.MeshLambertMaterial({ map: tex, vertexColors: true, emissive: '#ffc04d', emissiveIntensity: 0 });
const FACES = [[[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]], [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]], [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]]];
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]], AO = [.52, .7, .86, 1], CH = 12, chunks = {};
const vis = (x, y, z) => { const v = get(x, y, z); return v && v != HID; };
function mesh(cx, cz) { // 보이는 면만 모아 한 덩어리로 만든다
  const key = cx + ',' + cz; (chunks[key] || []).forEach(m => { scene.remove(m); m.geometry.dispose(); });
  const out = [0, 1].map(() => ({ p: [], n: [], c: [], u: [], i: [] }));
  for (let y = 0; y < H; y++) for (let z = cz * CH; z < cz * CH + CH; z++) for (let x = cx * CH; x < cx * CH + CH; x++) {
    const v = get(x, y, z); if (!v || v == HID) continue; const b = B[v], o = out[b.glow ? 1 : 0];
    for (const [n, cs] of FACES) {
      if (vis(x + n[0], y + n[1], z + n[2]) || (n[1] < 0 && !y)) continue;
      const t = n[1] ? b.t : b.s, base = o.p.length / 3, ax = [0, 1, 2].filter(a => !n[a]), ao = [];
      cs.forEach((c, k) => {
        const q = [x + n[0], y + n[1], z + n[2]], a = q.slice(), d = q.slice(), e = q.slice(); a[ax[0]] += c[ax[0]] * 2 - 1; d[ax[1]] += c[ax[1]] * 2 - 1; e[ax[0]] = a[ax[0]]; e[ax[1]] = d[ax[1]];
        const s1 = vis(...a) ? 1 : 0, s2 = vis(...d) ? 1 : 0, s = AO[s1 && s2 ? 0 : 3 - s1 - s2 - (vis(...e) ? 1 : 0)]; ao.push(s);
        o.p.push(x + c[0], y + c[1], z + c[2]); o.n.push(...n); o.c.push(s, s, s);
        o.u.push((t % 16 * 16 + .05 + UV[k][0] * 15.9) / 256, 1 - ((t >> 4) * 16 + .05 + (1 - UV[k][1]) * 15.9) / 256);
      });
      ao[0] + ao[2] > ao[1] + ao[3] ? o.i.push(base, base + 1, base + 2, base, base + 2, base + 3) : o.i.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  chunks[key] = out.map((o, g) => { const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); G.setAttribute('color', new T.Float32BufferAttribute(o.c, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); G.setIndex(o.i); const m = new T.Mesh(G, g ? matG : mat); m.castShadow = m.receiveShadow = true; if (o.i.length) scene.add(m); return m; });
}
for (let x = 0; x < W / CH; x++) for (let z = 0; z < W / CH; z++) mesh(x, z);
function setBlock(x, y, z, n) { put(x, y, z, n); const s = new Set(); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < W && Z < W) s.add(Math.floor(X / CH) + ',' + Math.floor(Z / CH)); } s.forEach(k => mesh(...k.split(',').map(Number))); }

const cube = new T.BoxGeometry(1, 1, 1), mats = {};
const M = (c, basic) => mats[c + !!basic] ||= basic ? new T.MeshBasicMaterial({ color: c }) : new T.MeshLambertMaterial({ color: c });
function box(par, c, w, h, d, x = 0, y = 0, z = 0) { const m = new T.Mesh(cube, typeof c == 'string' ? M(c) : c); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; }
function pixels(rows, pal) { const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const g = c.getContext('2d'); rows.forEach((r, y) => [...r].forEach((k, x) => { g.fillStyle = pal[k]; g.fillRect(x, y, 1, 1); })); const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.colorSpace = T.SRGBColorSpace; return new T.MeshLambertMaterial({ map: t }); }
function label(text, bg = '#ffffff', fg = '#17171a', size = .42) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), L = text.split('\n'), f = '900 40px "Noto Sans KR","Malgun Gothic",sans-serif'; g.font = f;
  c.width = Math.ceil(Math.max(...L.map(l => g.measureText(l).width))) + 36; c.height = L.length * 50 + 22; g.font = f; g.fillStyle = '#17171a'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = bg; g.fillRect(5, 5, c.width - 10, c.height - 10); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((l, i) => g.fillText(l, c.width / 2, 38 + i * 50));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, fog: false })); const k = size / 50; s.scale.set(c.width * k, c.height * k, 1); return s;
}
const drop = o => { scene.remove(o); o.traverse?.(m => { if (m.isSprite) { m.material.map.dispose(); m.material.dispose(); } }); };

/* ───── 5. 인물 ───── */
const FACE = {
  abu: ['HHHHHHHH', 'HHHHHHHH', 'HHSSSSHH', 'HSKSSKSH', 'SSBSSBSS', 'SSSDDSSS', 'SSSSSSSS', 'SSMMMMSS'],
  eom: ['HHHHHHHH', 'HHHHSSSH', 'HHSSSSSH', 'HSKSSKSH', 'HSBSSBSH', 'HPSDDSPH', 'HSSSSSSH', 'HSSMMSSH'],
  bae: ['HHHHHHHH', 'HHHHHHHH', 'HHHSHHSH', 'HSSSSSSH', 'SWBSSBWS', 'SSSSSSSS', 'SSSDDSSS', 'SSSMMSSS'],
  ttol: ['CCCCCCCC', 'CCCCCCCC', 'NNNNNNNN', 'SKKSSKKS', 'SWBSSBWS', 'SSSSSSSS', 'SPSDDSPS', 'SSMWWMSS'],
};
function human(id, skin, hair, shirt, pants, front) {
  const g = new T.Group(), pal = { S: skin, H: hair, K: '#17171a', W: '#ffffff', B: '#2b2b33', M: '#a8443c', D: mix(skin, -.18), P: '#ff9d82', G: '#8b8b93', R: '#b5323c', C: '#5d6b3c', N: '#46522d' };
  const hs = M(hair), sk = M(skin), face = pixels(FACE[id], pal);
  const top = id == 'gi' ? pixels(['HSSSSSSH', 'HSSSSSSH', 'HSHHHHSH', 'HSSSSSSH', 'HSHHHHSH', 'HSSSSSSH', 'HHSSSSHH', 'HHHHHHHH'], pal) : id == 'oh' ? pixels(['SHSHSHSS', 'SHSHSHSS', 'SHSHSHSS', 'SHSHSHSS'], pal) : hs;
  const head = new T.Mesh(cube, [hs, hs, top, sk, face, hs]); head.castShadow = true; head.scale.set(.56, .56, .56); head.position.y = 1.5; g.add(head);
  const body = new T.Mesh(cube, [M(shirt), M(shirt), M(shirt), M(shirt), front || M(shirt), M(shirt)]); body.castShadow = true; body.scale.set(.56, .62, .32); body.position.y = .92; g.add(body);
  const limb = (c, x, y, w, h, tip) => { const p = new T.Group(); p.position.set(x, y, 0); box(p, c, w, h, .24, 0, -h / 2, 0); box(p, tip, w, .13, .26, 0, -h + .05, .01); g.add(p); return p; };
  g.arms = [limb(shirt, -.39, 1.2, .2, .62, skin), limb(shirt, .39, 1.2, .2, .62, skin)]; g.legs = [limb(pants, -.15, .62, .25, .62, '#17171a'), limb(pants, .15, .62, .25, .62, '#17171a')]; g.head = head; return g;
}

const plaid = pixels(['BDWWWWDB', 'DBDWWDBD', 'BDBDBDBD', 'DBDBDBDB', 'BDBDBDBD', 'NNNNNNNN', 'NYNNNNRN', 'NNNNNNNN'], { B: '#3f6fd0', D: '#2f58b5', W: '#f4f4f1', N: '#8a5a33', Y: '#ffd21f', R: '#d81e26' });
const camo = (() => { const q = ['A', 'B', 'C', 'A', 'D', 'B', 'A', 'C']; return pixels(Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) => q[(x * 3 + y * 5 + (x >> 1) * (y >> 1)) % 8]).join('')), { A: '#6b7a45', B: '#4c5930', C: '#8d8a5a', D: '#3b4427' }); })();
const cast = {
  abu: human('abu', '#f3c69d', '#17171c', '#2f58b5', '#4a4f5c', plaid),
  eom: human('eom', '#f8d3b1', '#5a3524', '#e8a92c', '#7b3fa0', pixels(['YYWWWWYY', 'YYWRRWYY', 'YYWWWWYY', 'YYWWWWYY', 'YYWWWWYY', 'YYWWWWYY'], { Y: '#e8a92c', W: '#fff6e6', R: '#d81e26' })),
  bae: human('bae', '#f5cda6', '#1f1d24', '#3d8f8a', '#3c3f49', pixels(['TTWTTWTT', 'TTWTTWTT', 'TTTTTTTT', 'TTTYYTTT', 'TTTYYTTT', 'TTTTTTTT', 'TDDDDDDT', 'TTTTTTTT'], { T: '#3d8f8a', W: '#ffffff', Y: '#ffd21f', D: '#2c6d69' })),
  ttol: human('ttol', '#e9b88b', '#26232b', '#5d6b3c', '#5d6b3c', camo) };
function glasses(g, c) { for (const s of [-1, 1]) { const x = s * .115; box(g, c, .2, .026, .03, x, 1.55, .3); box(g, c, .2, .026, .03, x, 1.395, .3); box(g, c, .026, .17, .03, x - .095, 1.472, .3); box(g, c, .026, .17, .03, x + .095, 1.472, .3); box(g, c, .026, .026, .3, s * .29, 1.5, .16); } box(g, c, .05, .026, .03, 0, 1.49, .3); }
glasses(cast.abu, '#17171a'); glasses(cast.eom, '#a3212b');
box(cast.abu, '#17171c', .6, .14, .6, 0, 1.79, 0); box(cast.abu, '#17171c', .6, .1, .08, 0, 1.7, .28); box(cast.abu, '#aab2c0', .07, .42, .07, .52, .66, .08); box(cast.abu, '#aab2c0', .2, .1, .07, .52, .88, .08); box(cast.abu, '#8a5a33', .62, .1, .38, 0, .64, 0);
// 엄니 머리: 어깨까지
box(cast.eom, '#5a3524', .64, .12, .62, 0, 1.79, 0); box(cast.eom, '#5a3524', .64, .62, .14, 0, 1.5, -.27); for (const s of [-1, 1]) box(cast.eom, '#5a3524', .1, .6, .4, s * .31, 1.5, -.06);
box(cast.eom, '#7b3fa0', .62, .3, .38, 0, .5, 0); box(cast.eom, '#d81e26', .1, .3, .24, .5, .66, .1); box(cast.eom, '#ffffff', .05, .26, .2, .54, .66, .1);
box(cast.bae, '#17171a', .66, .08, .12, 0, 1.8, 0); for (const s of [-1, 1]) box(cast.bae, '#d81e26', .1, .24, .22, s * .33, 1.52, 0); box(cast.bae, '#17171a', .7, .05, .26, 0, .82, .34); box(cast.bae, '#f4f4f1', .62, .03, .18, 0, .85, .34);
box(cast.ttol, '#5d6b3c', .64, .16, .64, 0, 1.8, 0); box(cast.ttol, '#46522d', .56, .05, .22, 0, 1.75, .38); box(cast.ttol, '#4c5930', .5, .56, .22, 0, .95, -.28); box(cast.ttol, '#8d8a5a', .56, .16, .2, 0, 1.28, -.28); cast.ttol.legs.concat(cast.ttol.arms).forEach(l => l.children[0].material = camo);
const tags = {}; for (const k in cast) { scene.add(cast[k]); tags[k] = label(FAMILY[k].name, '#ffd21f'); tags[k].position.y = 2.3; cast[k].add(tags[k]); }
let man = cast.abu;
const bot = new T.Group(); box(bot, '#8fd0fb', .5, .42, .42); { const f = new T.Mesh(cube, pixels(['KKKKKKKK', 'KGGKKGGK', 'KGGKKGGK', 'KKKKKKKK', 'KGKKKKGK', 'KKGGGGKK'], { K: '#17171a', G: '#7dffd0' })); f.scale.set(.4, .3, .02); f.position.z = .22; bot.add(f); } box(bot, '#17171a', .04, .16, .04, 0, .28, 0); box(bot, '#ffd21f', .12, .12, .12, 0, .4, 0); bot.scale.setScalar(.78); scene.add(bot);

/* ───── 6. 소품: 작은 상자를 한 덩어리로 구워 가볍게 그린다 ───── */
const matK = new T.MeshLambertMaterial({ vertexColors: true }), matB = new T.MeshBasicMaterial({ vertexColors: true }), kc = {};
function kit() {
  const p = [], n = [], c = [], ix = []; const f = (col, w, h, d, x, y, z) => { const q = kc[col] ||= new T.Color(col); for (const [N, cs] of FACES) { const b = p.length / 3; for (const v of cs) { p.push(x + (v[0] - .5) * w, y + (v[1] - .5) * h, z + (v[2] - .5) * d); n.push(...N); c.push(q.r, q.g, q.b); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } return f; };
  f.mesh = (basic, par = scene) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); const m = new T.Mesh(g, basic ? matB : matK); m.castShadow = !basic; m.receiveShadow = !basic; par.add(m); return m; }; return f;
}
const D = kit(), G = kit(); // D: 보통 소품, G: 스스로 빛나는 화면
const hid = (x0, z0, x1 = x0, z1 = z0, h = 1) => { for (let y = 1; y <= h; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!get(x, y, z)) put(x, y, z, HID); };
const signs = [], sign = (t, x, y, z, bg, fg, s = .8) => { const l = label(t, bg, fg, s); l.position.set(x, y, z); scene.add(l); signs.push(l); return l; };
let sd = 11; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647, rp = a => a[Math.floor(rr() * a.length)];
/* 탁자: 칸 x0..x1, z0..z1을 덮는다 */
function table(x0, z0, x1, z1, top = '#c99757', leg = '#5a4a3c', h = .88) { const w = x1 - x0 + 1, d = z1 - z0 + 1, cx = x0 + w / 2, cz = z0 + d / 2; D(top, w - .06, .1, d - .1, cx, 1 + h, cz); for (const a of [-1, 1]) for (const b of [-1, 1]) D(leg, .1, h, .1, cx + a * (w / 2 - .14), 1 + h / 2, cz + b * (d / 2 - .16)); hid(x0, z0, x1, z1); }
/* 모니터: 화면이 +z(남쪽)를 본다 */
function monitor(x, y, z, w = .86, h = .54, bg = '#12203a', ink = ['#7dffd0', '#ffd21f', '#8fd0fb', '#ff9d82']) { D('#17171a', w, h, .07, x, y + h / 2 + .12, z); D('#33363f', .1, .14, .08, x, y + .07, z - .02); D('#33363f', .34, .03, .2, x, y + .015, z); G(bg, w - .08, h - .08, .02, x, y + h / 2 + .12, z + .035); for (let i = 0; i < 5; i++) { const L = (w - .2) * (.35 + rr() * .6); G(rp(ink), L, .032, .01, x - (w - .2) / 2 + L / 2, y + h + .02 - i * (h - .14) / 5, z + .048); } }
function chair(x, z, c = '#33363f') { D(c, .5, .08, .5, x, 1.5, z); D(c, .5, .56, .08, x, 1.82, z + .24); D('#55555c', .08, .46, .08, x, 1.25, z); D('#55555c', .46, .05, .46, x, 1.04, z); }
const pc = (x, z, c = '#22242b') => { D(c, .3, .66, .6, x, 1.36, z); G('#7dffd0', .05, .05, .02, x - .06, 1.58, z + .305); G('#8fd0fb', .18, .02, .02, x, 1.3, z + .305); };

const C0 = { abu: [22, 22], eom: [50, 22], bae: [22, 50], ttol: [50, 50] }, O = { abu: [8, 8], eom: [36, 8], bae: [8, 36], ttol: [36, 36] }, KS = Object.keys(C0);
const zoneOf = (x, z) => (z < 36 ? (x < 36 ? 'abu' : 'eom') : x < 36 ? 'bae' : 'ttol');

/* 6-1. 아부지 작업실 */
const screens = {}; const apps = [], racks = [];
{
  const [X, Z] = O.abu;
  for (const [a, b, z, n] of [[3, 8, 3, 4], [11, 16, 3, 4], [19, 24, 3, 4], [3, 7, 9, 3], [20, 24, 9, 3]]) { // 컴퓨터 책상 다섯 줄
    table(X + a, Z + z, X + b, Z + z, '#d9c3a0', '#33363f'); const w = (b - a + 1) / n; for (let i = 0; i < n; i++) { const x = X + a + w * (i + .5); monitor(x, 1.93, Z + z + .3, Math.min(1.05, w - .12), .6); D('#e6e6e2', .5, .04, .18, x - .08, 1.95, Z + z + .74); D('#e6e6e2', .1, .04, .14, x + .3, 1.95, Z + z + .74); if (i % 2 == 0) { chair(x, Z + z + 1.7, rp(['#2f58b5', '#33363f', '#d81e26'])); pc(x + .42, Z + z + .5); } }
  }
  D('#8a5227', .12, .16, .12, X + 13.1, 2, Z + 3.75); D('#ffffff', .15, .18, .15, X + 13.1, 2.01, Z + 3.75);
  for (let i = 0; i < 4; i++) { // 서버 랙
    const x = X + 1.5, z = Z + 12.5 + i * 2; D('#17171a', .9, 2.1, .95, x, 2.05, z); for (let k = 0; k < 8; k++) { D('#3c3f49', .04, .18, .8, x + .46, 1.25 + k * .24, z); G('#8fd0fb', .02, .04, .1, x + .49, 1.25 + k * .24, z - .28); } hid(X + 1, Math.floor(z), X + 1, Math.floor(z), 2);
    const led = [0, 1].map(on => { const q = kit(); for (let k = 0; k < 8; k++) q(on ? '#4dff88' : '#ff3b3b', .03, .06, .2, x + .5, 1.25 + k * .24, z + .2); return q.mesh(1); }); racks.push({ x: x + 1, z, led, bad: i != 1 });
  }
  D('#2f58b5', 1.2, .03, 8, X + 3, 1.01, Z + 15.5);
  table(X + 11, Z + 24, X + 16, Z + 24, '#8a5a33', '#5a4a3c'); D('#d81e26', .7, .3, .4, X + 12, 2.08, Z + 24.5); D('#17171a', .3, .05, .05, X + 12, 2.27, Z + 24.5); D('#aab2c0', .5, .05, .08, X + 13.6, 1.97, Z + 24.4); D('#ffd21f', .3, .06, .08, X + 13.9, 1.97, Z + 24.6); D('#3c3f49', .4, .3, .4, X + 15.4, 2.08, Z + 24.5); // 공구 작업대
  const spot = [['LCD TV', 5, 21], ['진공청소기', 9, 18.5], ['선풍기', 19, 19], ['LCD TV', 22, 22], ['진공청소기', 18.5, 25], ['선풍기', 6, 25], ['라디오', 3, 23.5], ['LCD TV', 25, 18], ['선풍기', 24.5, 25], ['진공청소기', 12, 21]];
  spot.forEach(([n, x, z], i) => { const g = new T.Group(), q = kit(); g.position.set(X + x, 1, Z + z); g.rotation.y = (rr() - .5) * 1.1; const o = { n, m: g, x: X + x, z: Z + z, bad: i < 6, hp: 5, sh: 0 };
    if (n == 'LCD TV') { q('#17171a', 1.5, .92, .1, 0, .72, 0)('#33363f', .5, .06, .4, 0, .03, 0)('#33363f', .12, .3, .08, 0, .16, 0); const a = kit(); a('#3b3f4a', 1.38, .8, .02, 0, .72, .055)('#c9ced8', .02, .5, .01, -.2, .8, .068)('#c9ced8', .34, .02, .01, -.1, .7, .068)('#c9ced8', .02, .3, .01, .15, .58, .068); o.off = a.mesh(1, g); const b = kit(); b('#3fa7ff', 1.38, .8, .02, 0, .72, .055)('#62b648', 1.38, .28, .01, 0, .46, .068)('#ffd21f', .2, .2, .01, .42, .94, .068)('#ffffff', .36, .1, .01, -.3, .92, .068); o.on = b.mesh(1, g); }
    if (n == '진공청소기') { q('#d81e26', .5, .38, .7, 0, .26, 0)('#17171a', .54, .16, .2, 0, .12, .24)('#17171a', .12, .12, .5, 0, .5, .1)('#aab2c0', .07, 1.2, .07, .42, .72, .42)('#aab2c0', .07, .07, .5, .2, .4, .42)('#17171a', .5, .1, .24, .42, .06, .52); const b = kit(); b('#7dffd0', .16, .06, .02, 0, .36, .36); o.on = b.mesh(1, g); }
    if (n == '선풍기') { q('#f4f4f1', .55, .08, .55, 0, .04, 0)('#f4f4f1', .08, .9, .08, 0, .5, 0)('#c4cedb', .2, .2, .24, 0, 1.12, -.08)('#8fa3c0', .86, .04, .04, 0, 1.55, .1)('#8fa3c0', .86, .04, .04, 0, .7, .1)('#8fa3c0', .04, .86, .04, -.43, 1.12, .1)('#8fa3c0', .04, .86, .04, .43, 1.12, .1); const b = kit(); b('#5cb8f5', .72, .16, .03, 0, 0, 0)('#5cb8f5', .16, .72, .03, 0, 0, 0)('#ffffff', .14, .14, .06, 0, 0, 0); o.fan = b.mesh(0, g); o.fan.position.set(0, 1.12, .1); }
    if (n == '라디오') q('#a8703f', .8, .5, .34, 0, .27, 0)('#17171a', .3, .3, .02, -.2, .27, .18)('#ffe778', .26, .1, .02, .2, .36, .18);
    q.mesh(0, g); scene.add(g); put(Math.floor(o.x), 1, Math.floor(o.z), HID); o.l = label('고장 난 ' + n, '#ffe778', '#17171a', .36); o.l.position.y = 2; g.add(o.l); apps.push(o); });
}
/* 6-2. 엄니 교실: 왼쪽 초등학교, 오른쪽 중등 학원 */
const kids = [], teens = [];
{
  const [X, Z] = O.eom;
  const board = (x0, x1, c, edge, rows, ink) => { const cx = X + (x0 + x1 + 1) / 2, w = x1 - x0 + 1; D(edge, w + .2, 1.9, .16, cx, 2.75, Z + 1.4); D(c, w, 1.7, .06, cx, 2.75, Z + 1.5); D(edge, w, .08, .2, cx, 1.86, Z + 1.55); for (const x of [x0 + .3, x1 + .7]) D('#5a4a3c', .12, 1.9, .12, X + x, 1.9, Z + 1.35); hid(X + x0, Z + 1, X + x1, Z + 1, 2); rows.forEach((t, i) => { const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 64; const g = c2.getContext('2d'); g.fillStyle = ink; g.font = '700 46px "Noto Sans KR","Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.fillText(t, 256, 48); const tx = new T.CanvasTexture(c2); tx.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(6.4, .8), new T.MeshBasicMaterial({ map: tx, transparent: true })); m.position.set(cx, 3.2 - i * .72, Z + 1.545); scene.add(m); }); };
  board(3, 10, '#1f5b45', '#a8703f', ['A a   B b   C c', 'I am happy!'], '#f6fff8'); board(17, 24, '#fbfbf7', '#8a93a5', ['to부정사 vs 동명사', '내일 단어 시험 50개'], '#1746d1');
  table(X + 6, Z + 3, X + 7, Z + 3, '#a8703f'); D('#d81e26', .3, .08, .4, X + 6.5, 1.98, Z + 3.5); D('#2f9e5a', .16, .22, .16, X + 7.5, 2.05, Z + 3.5); table(X + 20, Z + 3, X + 21, Z + 3, '#e6e6e2', '#55555c'); monitor(X + 21.1, 1.93, Z + 3.4, .7, .44);
  const sit = (o, small) => { const { x, z, skin, hair, girl, top, bot: bt } = o, s = small ? .84 : 1, y = 1; D(small ? rp(['#ffd21f', '#5cb8f5', '#ff8fb0', '#62b648']) : '#55555c', .52, .07, .5, x, y + .42, z + .08); D(small ? '#c99757' : '#55555c', .5, .5, .07, x, y + .72, z + .33); D('#8a93a5', .06, .42, .06, x - .2, y + .2, z + .28); D('#8a93a5', .06, .42, .06, x + .2, y + .2, z + .28); D(bt, .4 * s, .16, .5 * s, x, y + .54, z - .1); D(bt, .36 * s, .4, .14, x, y + .3, z - .32); D(top, .44 * s, .5 * s, .28 * s, x, y + .62 + .25 * s, z + .04); if (!small) { D('#ffffff', .18, .2, .02, x, y + 1, z - .11); D(girl ? '#d81e26' : '#1746d1', .07, .2, .03, x, y + .96, z - .125); }
    const q = kit(), h = small ? .4 : .42; q(skin, h, h, h, 0, 0, 0)(hair, h + .05, .14, h + .05, 0, h / 2, .01)(hair, h + .05, h * .8, .1, 0, .04, h / 2)('#17171a', .05, .07, .02, -.09, 0, -h / 2 - .005)('#17171a', .05, .07, .02, .09, 0, -h / 2 - .005)('#a8443c', .1, .025, .02, 0, -.1, -h / 2 - .005); if (girl) q(hair, .1, .46, .2, -h / 2 - .03, -.1, .06)(hair, .1, .46, .2, h / 2 + .03, -.1, .06); o.head = q.mesh(); o.hy = y + .62 + .5 * s + h / 2; o.head.position.set(x, o.hy, z + .02); hid(Math.floor(x), Math.floor(z)); };
  const desk = (x, z, c) => { D(c, .92, .07, .62, x, 1.74, z); for (const a of [-1, 1]) D('#8a93a5', .06, .74, .5, x + a * .4, 1.37, z); D('#ffffff', .3, .02, .36, x - .1, 1.785, z); D(rp(['#d81e26', '#1746d1', '#ffd21f', '#2f9e5a']), .22, .05, .28, x + .27, 1.8, z); hid(Math.floor(x), Math.floor(z)); };
  const skins = ['#f8d3b1', '#f3c69d', '#eebb90'], hairs = ['#26232b', '#3a2a20', '#1d1d22', '#5a3524'];
  [[3, 6], [6, 6], [9, 6], [3, 9], [6, 9], [9, 9]].forEach(([x, z], i) => { desk(X + x + .5, Z + z + .5, '#e9cfa0'); if (i == 5) return; const o = { x: X + x + .5, z: Z + z + 1.4, skin: skins[i % 3], hair: hairs[i % 4], girl: i % 2 == 0, top: ['#ff7a59', '#5cb8f5', '#ffd21f', '#62b648', '#ff8fb0'][i], bot: ['#3a4b73', '#8a5227', '#55555c', '#1746d1', '#7b3fa0'][i] }; sit(o, 1); const q = kit(); q(o.top, .12, .34, .12, 0, .12, 0)(o.skin, .13, .16, .13, 0, .36, 0); o.arm = q.mesh(); o.arm.position.set(o.x + .27, 2.05, o.z); o.l = label('쌤!', '#ffd21f', '#17171a', .4); o.l.position.set(o.x, 3.15, o.z); scene.add(o.l); kids.push(o); });
  [[18, 6], [21, 6], [24, 6], [18, 9], [21, 9], [24, 9]].forEach(([x, z], i) => { desk(X + x + .5, Z + z + .5, '#dfe6ee'); if (i == 3) return; const girl = [1, 0, 1, 0, 0, 1][i] == 1, o = { x: X + x + .5, z: Z + z + 1.4, skin: skins[(i + 1) % 3], hair: hairs[(i + 2) % 4], girl, top: '#26335c', bot: girl ? '#7a2f3a' : '#55555c', zz: false, t: 0 }; sit(o, 0); o.l = label('Zzz…', '#7b3fa0', '#ffffff', .42); o.l.position.set(o.x, 2.75, o.z); scene.add(o.l); teens.push(o); });
  sign('초등학교 방과후 교실', X + 7, 4.8, Z + 1.4, '#1f5b45', '#ffffff', .5); sign('중등 영어 학원', X + 21, 4.8, Z + 1.4, '#ffffff', '#1746d1', .5);
  // 재봉틀과 봉제인형
  table(X + 3, Z + 21, X + 6, Z + 21, '#a8703f'); D('#17171a', .8, .1, .34, X + 4.4, 1.99, Z + 21.5); D('#17171a', .16, .5, .2, X + 4.7, 2.25, Z + 21.5); D('#17171a', .7, .16, .2, X + 4.4, 2.48, Z + 21.5); D('#aab2c0', .04, .3, .04, X + 4.12, 2.25, Z + 21.5); D('#ffd21f', .14, .14, .06, X + 4.86, 2.36, Z + 21.5); D('#ff8fb0', .8, .03, .5, X + 5.9, 1.95, Z + 21.5);
  const doll = (x, y, z, c, e = c) => { D(c, .34, .34, .26, x, y + .17, z); D(c, .3, .3, .28, x, y + .48, z); D(e, .1, .14, .08, x - .11, y + .68, z); D(e, .1, .14, .08, x + .11, y + .68, z); D('#17171a', .04, .05, .02, x - .07, y + .5, z + .145); D('#17171a', .04, .05, .02, x + .07, y + .5, z + .145); D('#ffffff', .12, .08, .02, x, y + .41, z + .145); };
  D('#a8703f', 7, .1, 1, X + 12.5, 1.6, Z + 21.5); D('#a8703f', 7, .1, 1, X + 12.5, 2.4, Z + 21.5); D('#8a5a33', 7, 1.5, .1, X + 12.5, 1.75, Z + 21.05); hid(X + 9, Z + 21, X + 15, Z + 21, 2);['#ff8fb0', '#ffd21f', '#8fd0fb', '#c99757', '#ffffff', '#b8a0e8', '#62b648'].forEach((c, i) => { doll(X + 9.5 + i, 1.65, Z + 21.5, c); if (i % 2) doll(X + 9.5 + i, 2.45, Z + 21.5, ['#d9774f', '#8a93a5', '#ff7a59'][i >> 1]); }); doll(X + 3.5, 1.93, Z + 21.4, '#ffb3a7');
  for (let i = 0; i < 6; i++) { D('#a8703f', .9, 1.6, .5, X + 19.5 + i, 1.8, Z + 21.3); for (let k = 0; k < 2; k++) for (let j = 0; j < 5; j++) D(rp(['#d81e26', '#1746d1', '#ffd21f', '#2f9e5a', '#7b3fa0', '#ff8a1f']), .13, .5, .1, X + 19.2 + i + j * .15, 1.45 + k * .7, Z + 21.53); } hid(X + 19, Z + 21, X + 24, Z + 21, 2);
}
/* 6-3. 배림이 방 */
const targets = []; const pan = { t: 0, st: 0 };
{
  const [X, Z] = O.bae;
  table(X + 11, Z + 6, X + 15, Z + 6, '#33363f', '#17171a'); monitor(X + 12.7, 1.93, Z + 6.3, 1.3, .74, '#10131f', ['#ffffff', '#c9ced8', '#8fd0fb']); monitor(X + 14.2, 1.93, Z + 6.3, 1.3, .74, '#3a2a1a', ['#ffb347', '#62b648', '#d81e26']); D('#17171a', .9, .05, .26, X + 13.2, 1.96, Z + 6.76); for (let i = 0; i < 10; i++) G(rp(['#ff8fb0', '#7dffd0', '#8fd0fb', '#ffd21f']), .06, .02, .06, X + 12.85 + i * .08, 1.99, Z + 6.76); D('#17171a', .12, .05, .18, X + 14, 1.96, Z + 6.76); pc(X + 15.5, Z + 6.5, '#e6e6ea'); D('#d81e26', .16, .3, .16, X + 11.6, 2.08, Z + 6.6);
  D('#d81e26', .7, .1, .66, X + 13.4, 1.55, Z + 8); D('#d81e26', .7, 1, .12, X + 13.4, 2.1, Z + 8.36); D('#17171a', .2, .9, .02, X + 13.4, 2.1, Z + 8.29); D('#55555c', .1, .5, .1, X + 13.4, 1.27, Z + 8); D('#55555c', .7, .06, .7, X + 13.4, 1.04, Z + 8); // 게임 의자
  table(X + 19, Z + 11, X + 23, Z + 13, '#c98a52', '#8a5a33'); D('#17171a', 1.3, .1, 1.3, X + 20.4, 1.99, Z + 12.5); D('#2a2c33', 1.14, .06, 1.14, X + 20.4, 2.04, Z + 12.5); D('#17171a', .16, .08, .9, X + 20.4, 2.02, Z + 13.5); // 프라이팬
  const meat = (c, fat) => { const q = kit(); for (let i = 0; i < 4; i++) { q(c, .84, .08, .1, 0, 0, -.36 + i * .24)(fat, .84, .085, .05, 0, 0, -.29 + i * .24)(c, .84, .08, .05, 0, 0, -.24 + i * .24); } const m = q.mesh(); m.position.set(X + 20.4, 2.11, Z + 12.5); return m; }; pan.m = [meat('#f08a8a', '#ffe1da'), meat('#c0703a', '#f2c178'), meat('#4a2c1c', '#6b4a30')]; pan.x = X + 20.4; pan.z = Z + 12.5; pan.l = null;
  D('#d9a92c', .9, .42, .9, X + 22, 2.14, Z + 12.2); D('#ff7a3d', .78, .03, .78, X + 22, 2.35, Z + 12.2); for (let i = 0; i < 6; i++) D('#ffe08a', .6, .04, .05, X + 22, 2.375, Z + 11.95 + i * .1); D('#d9a92c', .24, .08, .1, X + 21.46, 2.25, Z + 12.2); D('#d9a92c', .24, .08, .1, X + 22.54, 2.25, Z + 12.2); D('#ffffff', .2, .05, .2, X + 22.1, 2.39, Z + 12.3); D('#ffb300', .1, .06, .1, X + 22.1, 2.41, Z + 12.3); // 라면 냄비
  for (const [x, z] of [[23.3, 11.6], [23.5, 12.2], [19.4, 11.5]]) { D('#3a1c12', .2, .42, .2, X + x, 2.15, Z + z); D('#d81e26', .21, .16, .21, X + x, 2.14, Z + z); D('#3a1c12', .1, .14, .1, X + x, 2.42, Z + z); D('#d81e26', .11, .05, .11, X + x, 2.51, Z + z); } // 콜라병
  D('#ffffff', .4, .05, .4, X + 23.1, 1.96, Z + 13.3); D('#62b648', .3, .08, .3, X + 23.1, 2.01, Z + 13.3); D('#ffffff', .3, .06, .3, X + 21.5, 1.96, Z + 13.45); D('#b5323c', .2, .06, .2, X + 21.5, 2, Z + 13.45); D('#aab2c0', .04, .03, .5, X + 22.2, 1.95, Z + 13.4); D('#aab2c0', .04, .03, .5, X + 22.3, 1.95, Z + 13.4); chair(X + 20.4, Z + 15, '#a8703f'); chair(X + 22.4, Z + 15, '#a8703f');
  for (let i = 0; i < 6; i++) { D('#6d4323', .96, 2.2, .6, X + 2.5 + i, 2.1, Z + 2.4); for (let k = 0; k < 3; k++) for (let j = 0; j < 5; j++) D(rp(['#d81e26', '#1746d1', '#ffd21f', '#2f9e5a', '#7b3fa0', '#ffffff']), .14, .5, .1, X + 2.18 + i + j * .16, 1.4 + k * .68, Z + 2.72); } hid(X + 2, Z + 2, X + 7, Z + 2, 2);
  D('#3d8f8a', 3.6, .5, 1.3, X + 4.8, 1.35, Z + 12.6); D('#2c6d69', 3.6, .8, .4, X + 4.8, 1.8, Z + 13.1); D('#2c6d69', .4, .7, 1.3, X + 3, 1.6, Z + 12.6); D('#2c6d69', .4, .7, 1.3, X + 6.6, 1.6, Z + 12.6); hid(X + 3, Z + 12, X + 6, Z + 12); // 소파
  for (let i = 0; i < 6; i++) { const g = new T.Group(), q = kit(); for (const [c, w] of [['#ffffff', 1.3], ['#d81e26', 1], ['#ffffff', .7], ['#d81e26', .4]]) q(c, w, w, .06 + (1.4 - w) * .06, 0, 1.15, 0); q('#8a5a33', .1, .6, .1, 0, .3, -.05); q.mesh(0, g); g.position.set(X + 4 + i * 4, 1, Z + 24.5); scene.add(g); targets.push({ m: g, x: X + 4 + i * 4, z: Z + 24.5, y: 2.1, up: true, t: 0, r: 0 }); } D('#ffd21f', 24, .02, .16, X + 14, 1.01, Z + 19);
}
/* 6-4. 똘이 부대: 상황실, 생활관, 철책 */
const beds = [], alarm = { i: 0, st: 0, t: 0 }, POINTS = [];
{
  const [X, Z] = O.ttol, wire = '#9aa3ad', post = '#5b6b4a';
  const fence = (x0, z0, x1, z1) => { const h = x0 == x1, n = h ? z1 - z0 + 1 : x1 - x0 + 1, len = n, cx = h ? x0 + .5 : x0 + n / 2, cz = h ? z0 + n / 2 : z0 + .5; for (let i = 0; i <= n; i += 2) { const x = h ? x0 + .5 : x0 + i, z = h ? z0 + i : z0 + .5; D(post, .16, 3.1, .16, x, 2.55, z); D(post, .1, .5, .1, x + (h ? .16 : 0), 4.25, z + (h ? 0 : .16)); } for (let y = 0; y < 7; y++) D(wire, h ? .03 : len, .03, h ? len : .03, cx, 1.35 + y * .42, cz); for (let i = 0; i < n * 3; i++) D(wire, h ? .02 : .025, 2.6, h ? .025 : .02, h ? x0 + .5 : x0 + i / 3 + .16, 2.55, h ? z0 + i / 3 + .16 : z0 + .5); for (let i = 0; i < n * 2; i++) { const x = h ? x0 + .6 : x0 + i / 2 + .25, z = h ? z0 + i / 2 + .25 : z0 + .6, s = i % 2; D('#c4cad2', h ? .3 : .04, .34, h ? .04 : .3, x, 4.3 + s * .06, z); D('#c4cad2', .12, .03, .12, x, 4.5 - s * .3, z); } hid(x0, z0, x1, z1, 3); };
  fence(X + 27, Z, X + 27, Z + 27); fence(X, Z + 27, X + 27, Z + 27); fence(X, Z + 18, X, Z + 26); fence(X + 9, Z, X + 26, Z); // 바깥은 모두, 안쪽은 드나드는 길을 남긴다
  // 상황실 (가운데 밥상을 가리지 않게 안쪽으로)
  const A = X + 6;
  fill(A + 2, 1, Z + 2, A + 14, 4, Z + 2, 'olive'); fill(A + 2, 1, Z + 3, A + 2, 3, Z + 6, 'olive'); fill(A + 14, 1, Z + 3, A + 14, 3, Z + 6, 'olive');
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) { const x = A + 3.7 + c * 1.38, y = 2.35 + r * 1; D('#17171a', 1.26, .88, .1, x, y + .35, Z + 3.06); const kind = (r * 8 + c) % 3; G(kind == 0 ? '#1c3b2a' : kind == 1 ? '#26303f' : '#2d3326', 1.14, .76, .02, x, y + .35, Z + 3.12); const ink = kind == 0 ? '#7dffa8' : kind == 1 ? '#b8c7dc' : '#d8e2a8'; G(ink, 1.1, .03, .01, x, y + .18 + rr() * .1, Z + 3.135); for (let k = 0; k < 4; k++) G(ink, .03, .16 + rr() * .2, .01, x - .45 + k * .28, y + .3, Z + 3.135); G(ink, .16, .03, .01, x + .42, y + .64, Z + 3.135); }
  const red = kit(); red('#ff2b2b', 1.14, .76, .02, 0, 0, 0)('#ffffff', .12, .34, .01, 0, .08, .015)('#ffffff', .12, .1, .01, 0, -.22, .015); alarm.m = red.mesh(1); alarm.at = i => [A + 3.7 + (i * 3 % 8) * 1.38, 2.7 + i % 2, Z + 3.14]; alarm.x = A + 8.5; alarm.z = Z + 7;
  table(A + 4, Z + 5, A + 12, Z + 5, '#6b7a45', '#33363f'); for (let i = 0; i < 4; i++) { monitor(A + 5.1 + i * 2.25, 1.93, Z + 5.3, 1, .5, '#122a1c', ['#7dffa8', '#ffd21f']); D('#e6e6e2', .5, .04, .18, A + 5.1 + i * 2.25, 1.95, Z + 5.75); if (i != 1) chair(A + 5.1 + i * 2.25, Z + 7, '#4c5930'); } D('#17171a', .3, .14, .2, A + 6.2, 2, Z + 5.7); D('#d81e26', .24, .06, .08, A + 6.2, 2.1, Z + 5.7); sign('상황실', A + 8.5, 5.6, Z + 2.5, '#4c5930', '#ffffff', .6);
  // 생활관
  fill(X + 2, 1, Z + 25, X + 13, 3, Z + 25, 'olive'); sign('생활관', X + 7.5, 4.8, Z + 25, '#4c5930', '#ffffff', .6);
  for (let i = 0; i < 4; i++) { const x = X + 3.5 + i * 3, z = Z + 22.4; D('#8a93a5', 1, .1, 2.1, x, 1.42, z); for (const a of [-1, 1]) for (const b of [-1, 1]) D('#55555c', .08, .5, .08, x + a * .42, 1.22, z + b * .95); D('#e9ecef', .96, .2, 2.04, x, 1.56, z); D('#8a93a5', 1, .6, .08, x, 1.7, z + 1.04); hid(Math.floor(x), Z + 21, Math.floor(x), Z + 23);
    D('#7c8a94', .96, 2.2, .7, x + 1.5, 2.1, Z + 24.5); D('#5f6c76', .03, 2, .02, x + 1.5, 2.1, Z + 24.14); D('#e9ecef', .3, .1, .02, x + 1.28, 2.9, Z + 24.14); D('#e9ecef', .3, .1, .02, x + 1.72, 2.9, Z + 24.14); D('#17171a', .05, .14, .03, x + 1.4, 2.1, Z + 24.13); D('#17171a', .05, .14, .03, x + 1.6, 2.1, Z + 24.13); hid(Math.floor(x + 1.5), Z + 24, Math.floor(x + 1.5), Z + 24, 2); // 사물함
    D('#17171a', .16, .16, .34, x - .2, 1.08, z - 1.3); D('#17171a', .16, .16, .34, x + .06, 1.08, z - 1.3);
    const a = kit(); a('#6b7a45', .8, .16, .7, .12, 0, -.3)('#7c8c52', .6, .24, .5, -.16, .06, .2)('#6b7a45', .3, .3, .6, .3, .02, -.75)('#ffffff', .5, .14, .3, -.1, .02, .75); const bad = a.mesh(); const b = kit(); b('#6b7a45', .9, .1, 1.5, 0, -.04, -.2)('#5d6b3c', .8, .26, .44, 0, .1, .4)('#ffffff', .7, .16, .34, 0, .3, .4); const ok = b.mesh(); for (const m of [bad, ok]) m.position.set(x, 1.72, z); beds.push({ x, z: z - 1.4, bad, ok, done: false }); }
  // 초소
  fill(X + 21, 1, Z + 20, X + 23, 3, Z + 22, 'olive'); fill(X + 21, 1, Z + 20, X + 23, 2, Z + 22, 'olive'); for (let i = 0; i < 3; i++) fill(X + 18 + i, 1, Z + 21, X + 18 + i, i + 1, Z + 21, 'sack'); for (const a of [21.1, 23.9]) for (const b of [20.1, 22.9]) D('#5a4a3c', .14, 2.6, .14, X + a, 5.3, Z + b); D('#4c5930', 3.6, .18, 3.6, X + 22.5, 6.6, Z + 21.5); D('#4c5930', 2.4, .18, 2.4, X + 22.5, 6.78, Z + 21.5);
  for (const [x, z] of [[17, 12], [18, 12], [19, 12], [17, 13], [22, 8], [23, 8], [24, 8]]) put(X + x, 1, Z + z, 'sack'); put(X + 18, 2, Z + 12, 'sack'); put(X + 23, 2, Z + 8, 'sack');
  POINTS.push([X + 26, Z + 4, 1, 0], [X + 26, Z + 12, 1, 0], [X + 26, Z + 17, 1, 0], [X + 17, Z + 26, 0, 1], [X + 25, Z + 26, 0, 1]);
}
/* 6-5. 가운데 밥상 */
const dishes = {}; const TB = { x: 36, z: 36 };
{
  D('#8a5227', 2.7, .14, 2.7, 36, 1.62, 36); D('#a8703f', 2.4, .04, 2.4, 36, 1.7, 36); for (const a of [-1, 1]) for (const b of [-1, 1]) D('#6d4323', .16, .6, .16, 36 + a * 1.1, 1.3, 36 + b * 1.1); hid(35, 35, 36, 36);
  for (const [a, b, c] of [[-2, -2, '#2f58b5'], [2, -2, '#e8a92c'], [-2, 2, '#3d8f8a'], [2, 2, '#5d6b3c']]) D(c, .8, .14, .8, 36 + a, 1.08, 36 + b);
  const dish = (k, x, z, f) => { const q = kit(); f(q, 36 + x, 36 + z); dishes[k] = q.mesh(); };
  dish('abu', -.62, -.62, (q, x, z) => { for (const [a, b] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) q('#ffffff', .3, .16, .3, x + a, 1.8, z + b)('#fffdf5', .24, .14, .24, x + a, 1.93, z + b); });
  dish('eom', .62, -.62, (q, x, z) => q('#33363f', .74, .3, .74, x, 1.87, z)('#d9432b', .64, .03, .64, x, 2.03, z)('#ffffff', .14, .06, .14, x - .15, 2.06, z)('#ffffff', .14, .06, .14, x + .15, 2.06, z + .1)('#62b648', .2, .05, .08, x, 2.06, z - .18));
  dish('bae', -.62, .62, (q, x, z) => q('#17171a', .8, .08, .8, x, 1.76, z)('#c0703a', .6, .08, .14, x, 1.83, z - .2)('#c0703a', .6, .08, .14, x, 1.83, z)('#c0703a', .6, .08, .14, x, 1.83, z + .2)('#3a1c12', .16, .42, .16, x + .52, 1.93, z + .2)('#d81e26', .17, .14, .17, x + .52, 1.92, z + .2));
  dish('ttol', .62, .62, (q, x, z) => { q('#ffffff', .8, .05, .5, x, 1.75, z); for (let i = 0; i < 5; i++) q('#ffd64d', .12, .18, .36, x - .28 + i * .14, 1.86, z)('#f0a830', .02, .19, .37, x - .21 + i * .14, 1.86, z); });
}
D.mesh(); G.mesh(1);
for (const k of KS) sign(FAMILY[k].place, C0[k][0], 7.4, C0[k][1] - 8, FAMILY[k].color, '#ffffff', 1); const tbL = sign('가족 밥상', 36, 3.6, 36, '#ffd21f', '#17171a', .5);
for (const k in chunks) mesh(...k.split(',').map(Number));
const beam = new T.Mesh(cube, new T.MeshBasicMaterial({ color: '#ffe14d', transparent: true, opacity: .3, depthWrite: false, fog: false })); beam.scale.set(.6, 60, .6); scene.add(beam);
const sky = new T.Group(); const sunB = new T.Mesh(cube, new T.MeshBasicMaterial({ color: '#fff3a8', fog: false })), moonB = new T.Mesh(cube, new T.MeshBasicMaterial({ color: '#e8eeff', fog: false })); sunB.scale.setScalar(11); moonB.scale.setScalar(8); sky.add(sunB, moonB); scene.add(sky);
const clouds = new T.Group(), cm = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85, fog: false }); for (let i = 0; i < 16; i++) { const c = new T.Group(); for (let k = 0; k < 3; k++) { const m = new T.Mesh(cube, cm); m.scale.set(5 + rnd() * 6, 1.4, 3 + rnd() * 4); m.position.set(rnd() * 6, 0, rnd() * 4); c.add(m); } c.position.set(rnd() * 160 - 44, 32 + rnd() * 8, rnd() * 160 - 44); clouds.add(c); } scene.add(clouds);
// 철책 너머의 손님들
const guest = [q => q('#b07a48', .5, .5, 1, 0, .9, 0)('#b07a48', .34, .4, .36, 0, 1.4, .6)('#b07a48', .1, .3, .08, -.12, 1.7, .55)('#b07a48', .1, .3, .08, .12, 1.7, .55)('#17171a', .06, .06, .02, -.1, 1.45, .79)('#17171a', .06, .06, .02, .1, 1.45, .79)('#8a5a33', .1, .66, .1, -.16, .33, .36)('#8a5a33', .1, .66, .1, .16, .33, .36)('#8a5a33', .1, .66, .1, -.16, .33, -.36)('#8a5a33', .1, .66, .1, .16, .33, -.36),
  q => q('#ffffff', .6, .5, .3, 0, 1.6, 0)('#e6e6ea', .14, .3, .1, -.18, 2, 0)('#e6e6ea', .14, .3, .1, .18, 2, 0),
  q => { q('#5a4636', .7, .7, 1.2, 0, .65, 0)('#5a4636', .5, .5, .5, 0, .7, .8)('#8a6a52', .3, .24, .2, 0, .6, 1.1)('#ffffff', .06, .16, .06, -.18, .6, 1.12)('#ffffff', .06, .16, .06, .18, .6, 1.12); for (let i = 0; i < 4; i++) q('#7d6248', .3, .28, .5, -1.4 + i * .5, .3, -1.1); },
  q => q('#5f3e22', .16, 2, .16, 0, 1, 0)('#4aa03e', 1, .5, .6, .3, 2, 0)('#4aa03e', .6, .4, .5, -.4, 1.6, 0)].map(f => { const q = kit(); f(q); const m = q.mesh(); m.visible = false; return m; });

/* ───── 7. 상태와 저장 ───── */
const KEY = 'our-family-mark', DAYSEC = 720; // 아침 7시부터 밤 10시까지 12분
const fresh = (who = 'abu') => ({ who, t: 0, hp: 100, lat: 30, box: 20, m: { abu: [0, 0, 0], eom: [0, 0, 0], bae: [0, 0, 0], ttol: [0, 0, 0] }, dish: {}, met: {}, bad: 0, end: false, pos: null, fixed: [], boot: [], beds: [] });
let S = fresh(), F = FAMILY.abu, on = false, mons = [], parts = [], rings = [], placed = [], shots = [], fp = 0, dance = 0, botT = 6, warnT = 0, lure = null, typing = 0, colaT = 0;
const P = { x: 22, y: 1, z: 22, vx: 0, vy: 0, vz: 0, r: .29, h: 1.75, g: true, yaw: 0, safe: 3, swing: 0, walk: 0 };
let snap = '{}'; function save() { S.pos = [P.x, P.y, P.z]; snap = S.end ? '{}' : JSON.stringify(S); try { S.end ? localStorage.removeItem(KEY + '-' + S.who) : localStorage.setItem(KEY + '-' + S.who, snap); } catch {} }
const load = k => { try { const s = JSON.parse(localStorage.getItem(KEY + '-' + k)); return s && s.m && !s.end ? { ...fresh(k), ...s } : null; } catch { return null; } };
function pop(t, bad) { const b = document.createElement('b'); b.textContent = t; if (bad) b.className = 'bad'; $('pops').append(b); while ($('pops').children.length > 5) $('pops').firstChild.remove(); setTimeout(() => b.remove(), 2500); }
let msgT = 0; const queue = []; function say(t, who = '또봇이', now) { if (now) { queue.length = 0; msgT = 0; } if (queue.length < 4) queue.push([who, t]); }
function gain(hp, lat) { if (hp) { S.hp = clamp(S.hp + hp); pop(`체력 ${hp > 0 ? '+' : '−'}${Math.abs(hp)}`, hp < 0); } if (lat) S.lat = clamp(S.lat + lat); }
const need = (z, i) => FAMILY[z].jobs[i][2], HELP = 2, sum = z => S.m[z].reduce((a, b) => a + b, 0);
const own = () => FAMILY[S.who].jobs.every((j, i) => S.m[S.who][i] >= j[2]), helped = z => sum(z) >= HELP, all = () => KS.every(k => S.dish[k]);
/* 어떤 공간의 i번째 일을 한 번 해냈다 */
function did(z, i, text) {
  S.m[z][i]++; gain(0, 12); SFX.get(); if (text) say(text, FAMILY[z].jobs[i][1], 1); const me = z == S.who, n = S.m[z][i];
  if (me) { if (n <= need(z, i)) pop(`${FAMILY[z].jobs[i][1]} ${n}/${need(z, i)}`); } else if (!S.dish[z]) pop(`${FAMILY[z].name} 돕기 ${Math.min(HELP, sum(z))}/${HELP}`);
  if (!S.dish[z] && (me ? own() : helped(z))) { S.dish[z] = 1; showDishes(); SFX.win(); burst(P.x, P.y + 1.5, P.z, ['#ffd21f', '#fff', F.color], 26); say(me ? `내 공간의 일을 모두 마쳤습니다! ${F.dish}이(가) 밥상에 올라갔습니다.`.replace('이(가)', josa(F.dish, '이', '가')) : FAMILY[z].thanks, me ? '또봇이' : FAMILY[z].name); if (all()) say('네 가지 음식이 다 모였습니다! 네 공간이 만나는 한가운데 밥상으로 가세요.'); else if (me) say('이제 다른 식구들의 공간에 놀러 가서 일을 두 번씩 도와주세요.'); }
  save();
}
const josa = (w, a, b) => (w.charCodeAt(w.length - 1) - 44032) % 28 ? a : b;
const showDishes = () => KS.forEach(k => dishes[k].visible = !!S.dish[k]);
function burst(x, y, z, c, n = 12) { for (let i = 0; i < n; i++) { const m = new T.Mesh(cube, M(Array.isArray(c) ? pick(c) : c)); m.scale.setScalar(.1 + Math.random() * .14); m.position.set(x, y, z); scene.add(m); parts.push({ m, vx: (Math.random() - .5) * 7, vy: 2 + Math.random() * 5, vz: (Math.random() - .5) * 7, t: .9 }); } }
function ring(c, max) { const m = new T.Mesh(new T.RingGeometry(.86, 1, 4, 1, Math.PI / 4), new T.MeshBasicMaterial({ color: c, transparent: true, side: 2 })); m.rotation.x = -Math.PI / 2; m.position.set(P.x, P.y + .5, P.z); scene.add(m); rings.push({ m, t: 0, max }); }
const drawApp = o => { if (o.on) o.on.visible = !o.bad; if (o.off) o.off.visible = o.bad; o.l.visible = o.bad; }, drawRack = o => { o.led[0].visible = o.bad; o.led[1].visible = !o.bad; }, drawBed = o => { o.bad.visible = !o.done; o.ok.visible = o.done; }, drawTeen = o => { o.head.position.set(o.x, o.zz ? 1.98 : o.hy, o.zz ? o.z - .62 : o.z + .02); o.head.rotation.z = o.zz ? .5 : 0; };
let kid = 0, kidT = 0;
function reset() {
  F = FAMILY[S.who]; man = cast[S.who]; mons.forEach(o => drop(o.m)); mons = []; shots.forEach(o => scene.remove(o.m)); shots = []; placed.forEach(([x, y, z]) => setBlock(x, y, z, 0)); placed = []; fp = dance = typing = 0; lure = null; $('bQ').textContent = F.key; $('aim').hidden = true;
  apps.forEach((o, i) => { o.bad = i < 6 && !S.fixed.includes(i); o.hp = 5; drawApp(o); }); racks.forEach((o, i) => { o.bad = i != 1 && !S.boot.includes(i); drawRack(o); }); beds.forEach((o, i) => { o.done = S.beds.includes(i); drawBed(o); }); teens.forEach((o, i) => { o.zz = i % 2 == 0; o.t = 0; drawTeen(o); }); targets.forEach(o => { o.up = true; o.r = 0; }); kid = 1; kidT = 0; alarm.st = 0; alarm.t = 0; alarm.i = 0; guest.forEach(g => g.visible = false); pan.t = 0; showDishes();
  for (const k of KS) { cast[k].position.set(C0[k][0], 1, C0[k][1]); cast[k].rotation.set(0, 0, 0); cast[k].visible = true; tags[k].visible = k != S.who; swing(cast[k], 0); }
  const s = S.pos || [C0[S.who][0], 1, C0[S.who][1]]; Object.assign(P, { x: s[0], y: s[1] + .02, z: s[2], vx: 0, vy: 0, vz: 0, yaw: 0, safe: 3, blink: 0 }); let k = 0; while (hitWorld(P) && k++ < 20) P.y++; man.position.set(P.x, P.y, P.z);
}

/* ───── 8. 말썽꾼과 행동 ───── */
const PEST = {
  abu: { k: 'bug', n: '버그', v: 2.7, job: 2, say: 'Error!', f: q => q('#2f9e5a', .7, .5, .8, 0, .5, 0)('#17171a', .5, .3, .3, 0, .5, .48)('#ff3b3b', .1, .1, .04, -.12, .56, .64)('#ff3b3b', .1, .1, .04, .12, .56, .64)('#17171a', .9, .06, .08, 0, .22, -.2)('#17171a', .9, .06, .08, 0, .22, .1)('#17171a', .04, .3, .04, -.12, .8, .5)('#17171a', .04, .3, .04, .12, .8, .5) },
  eom: { k: 'nap', n: '졸음 요정', v: 2.2, job: 2, say: '한숨 자자…', f: q => q('#b8a0e8', .8, .6, .6, 0, .9, 0)('#cdbcf0', .5, .34, .5, 0, 1.3, 0)('#17171a', .16, .04, .02, -.16, .96, .31)('#17171a', .16, .04, .02, .16, .96, .31)('#ffffff', .3, .3, .06, -.5, 1.1, -.1)('#ffffff', .3, .3, .06, .5, 1.1, -.1)('#ffd21f', .14, .14, .14, 0, 1.6, 0) },
  bae: { k: 'typo', n: '오타', v: 2.8, job: -1, say: '안녕하세용', f: q => q('#ffffff', .8, .8, .4, 0, .7, 0)('#d81e26', .6, .08, .02, 0, .5, .21)('#17171a', .1, .12, .02, -.16, .84, .21)('#17171a', .1, .12, .02, .16, .84, .21)('#17171a', .16, .24, .16, -.2, .14, 0)('#17171a', .16, .24, .16, .2, .14, 0) },
  ttol: { k: 'mos', n: '모기떼', v: 3.2, job: 2, say: '위이잉', f: q => { for (const [x, y, z] of [[0, 1.2, 0], [.4, 1.5, .1], [-.4, 1, .2], [.1, .8, -.3], [-.3, 1.6, -.2]]) q('#33363f', .14, .12, .3, x, y, z)('#c9ced8', .36, .03, .14, x, y + .08, z)('#d81e26', .03, .03, .14, x, y - .04, z + .2); } } };
let spawnT = 9;
function spawn(z = zoneOf(P.x, P.z)) { const t = PEST[z], [ox, oz] = O[z]; for (let n = 0; n < 40; n++) { const x = ox + 2 + Math.floor(Math.random() * 24) + .5, y = oz + 2 + Math.floor(Math.random() * 24) + .5; if (Math.hypot(x - P.x, y - P.z) < 6 || get(Math.floor(x), 1, Math.floor(y)) || get(Math.floor(x), 2, Math.floor(y))) continue; const g = new T.Group(), q = kit(); t.f(q); const b = q.mesh(0, g); const l = label(t.say, '#d81e26', '#ffffff', .34); l.position.y = 2.1; g.add(l); g.position.set(x, 1, y); scene.add(g); mons.push({ t, zone: z, m: g, b, l, x, y: 1.02, z: y, vx: 0, vy: 0, vz: 0, r: .32, h: 1.4, hp: 2, kb: 0, wa: Math.random() * 6.28, age: 0 }); burst(x, 1.5, y, '#d81e26', 6); return; } }
function kill(o) { burst(o.x, o.y + 1, o.z, ['#ffd21f', '#fff', '#8fd0fb'], 16); drop(o.m); mons.splice(mons.indexOf(o), 1); S.bad++; SFX.pop(); if (o.t.job >= 0) did(o.zone, o.t.job); else gain(0, 12); }
function bite(o) { P.safe = P.blink = 2.6; gain(-14); SFX.bad(); say(LINES.hurt[o.t.k], o.t.n, 1); const a = Math.atan2(P.x - o.x, P.z - o.z); P.vx = Math.sin(a) * 9; P.vz = Math.cos(a) * 9; P.vy = 5; o.kb = 1.6; o.vx = -Math.sin(a) * 4; o.vz = -Math.cos(a) * 4; if (S.hp <= 0) { S.hp = 70; Object.assign(P, { x: C0[S.who][0], y: 1.02, z: C0[S.who][1], vx: 0, vy: 0, vz: 0 }); say('지쳐서 잠깐 쉬었습니다. 눈을 뜨니 내 공간 한가운데입니다. 누가 이불을 덮어 주고 갔네요.', '또봇이', 1); } }
let cool = 0, boxWant = 0; const face = () => [Math.sin(P.yaw), Math.cos(P.yaw)];
const near = (o, r, dot = -.1) => { const [dx, dz] = face(), x = o.x - P.x, z = o.z - P.z, d = Math.hypot(x, z); return d < r && Math.abs((o.y || 1) - P.y) < 2.6 && (d < .9 || (x * dx + z * dz) / d > dot); };
const boxAhead = () => { const [dx, dz] = face(), y = Math.floor(P.y + .1); return placed.some(q => q[0] == Math.floor(P.x + dx * .95) && q[2] == Math.floor(P.z + dz * .95) && Math.abs(q[1] - y) < 2); };
const keyc = ['#ffffff', '#ffd21f', '#7dffd0', '#ff8fb0'];
function fire() { // 배림이: 키보드 자판 발사
  cool = fp > 0 ? .13 : .34; let d = new T.Vector3(); const o = new T.Vector3(P.x, P.y + 1.2, P.z); if (fp > 0) { cam.getWorldDirection(d); o.copy(cam.position).addScaledVector(d, .5); o.y -= .15; } else d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  let best = fp > 0 ? .975 : .8; const to = new T.Vector3(); let aim = null; [...mons.map(q => [q.x, q.y + .9, q.z]), ...targets.filter(q => q.up).map(q => [q.x, q.y, q.z])].forEach(q => { to.set(q[0] - o.x, q[1] - o.y, q[2] - o.z); const l = to.length(); if (l > 20) return; const c = to.dot(d) / l; if (c > best) { best = c; aim = to.clone().divideScalar(l); } }); if (aim) d = aim; if (aim && fp <= 0) P.yaw = Math.atan2(d.x, d.z);
  const m = new T.Mesh(cube, M(pick(keyc), 1)); m.scale.setScalar(.22); m.position.copy(o); scene.add(m); shots.push({ m, d, t: .95 }); SFX.shoot(); if (fp <= 0 && Math.random() < .25) shout(pick(F.shouts));
}
function downT(o) { o.up = false; o.t = 5; burst(o.x, o.y, o.z, ['#d81e26', '#fff'], 14); did('bae', 1); shout(pick(LINES.target)); }
function wake(o) { o.zz = false; o.t = 9 + Math.random() * 8; drawTeen(o); burst(o.x, 2.6, o.z, ['#ffd21f', '#fff'], 8); did('eom', 1, pick(LINES.teen)); }
function hit() {
  if (!on || cool > 0) return; cool = .34; P.swing = .3; const app = apps.find(o => o.bad && near(o, 2.2, .1)), rg = S.who == 'eom' ? 5.8 : 3.5;
  if (S.who == 'bae' && (fp > 0 || !(app || boxAhead() || teens.some(o => o.zz && near(o, 3.5, 0))))) return fire();
  const m = mons.filter(o => near(o, rg)); if (m.length) { SFX.shout(); ring(S.who == 'eom' ? '#ffd21f' : '#ffffff', rg); shout(pick(F.shouts)); m.forEach(o => { o.hp -= dance > 0 ? 2 : 1; const x = o.x - P.x, z = o.z - P.z, d = Math.hypot(x, z) || 1; o.kb = .4; o.vx = x / d * 9; o.vz = z / d * 9; o.vy = 5; burst(o.x, o.y + 1, o.z, '#fff', 4); if (o.hp <= 0) kill(o); }); return; }
  const te = teens.filter(o => o.zz && near(o, rg, 0)); if (te.length) { SFX.shout(); ring('#ffd21f', rg); shout(S.who == 'eom' ? pick(['Wake up!', '쳐맞을것들!!']) : '일어나!'); wake(te[0]); return; }
  if (app) { SFX.hit(); app.sh = .25; app.hp -= S.who == 'abu' ? 3 : 1; burst(app.x, 2, app.z, ['#ffd21f', '#aab2c0'], 5); if (app.hp <= 0) fix(app); return; }
  const tg = targets.find(o => o.up && near(o, 2.4, 0)); if (tg) return downT(tg);
  const [dx, dz] = face(), f = [Math.floor(P.x + dx * .95), Math.floor(P.z + dz * .95)]; for (const y of [Math.floor(P.y + .1) + 1, Math.floor(P.y + .1), Math.floor(P.y + .1) - 1]) { const i = placed.findIndex(q => q[0] == f[0] && q[1] == y && q[2] == f[1]); if (i >= 0) { placed.splice(i, 1); setBlock(f[0], y, f[1], 0); S.box++; SFX.hit(); burst(f[0] + .5, y + .5, f[1] + .5, F.color, 8); return; } }
  beep(120, .05, 'square', 90, .02);
}
function fix(o) { o.bad = false; S.fixed.push(apps.indexOf(o)); drawApp(o); burst(o.x, 2, o.z, ['#7dffd0', '#fff', '#ffd21f'], 18); did('abu', 0, pick(LINES.fix)); }
const BLK = { abu: 'blue', eom: 'doll', bae: 'teal', ttol: 'sack' };
function putBox() {
  if (!on) return; if (S.box < 1) return say('블록이 없습니다. 놓은 블록을 치면 다시 챙깁니다.', '또봇이', 1);
  const [dx, dz] = face(); let c; if (!P.g) { c = [Math.floor(P.x), Math.floor(P.y) - 1, Math.floor(P.z)]; if (c[1] < 1 || get(...c)) { if (P.vy > 0) boxWant = .3; return; } boxWant = 0; } else { c = [Math.floor(P.x + dx * 1.05), Math.floor(P.y + .1), Math.floor(P.z + dz * 1.05)]; if (get(...c)) c[1]++; }
  if (get(...c) || c[1] < 1 || c[1] > 20) return; put(...c, BLK[S.who]); if (hitWorld(P)) { put(...c, 0); return; } put(...c, 0); setBlock(...c, BLK[S.who]); placed.push(c); S.box--; SFX.hit(); if (S.who == 'eom') { lure = { x: c[0] + .5, z: c[2] + .5, t: 7 }; pop('봉제인형이 말썽꾼을 꾀는 중'); }
}
function special() {
  if (!on || fp > 0 || dance > 0) return; if (S.lat < 100) return say(`${F.gauge} 게이지가 아직 부족합니다. 일을 하나씩 해낼 때마다 찹니다.`, '또봇이', 1);
  S.lat = 0; const around = r => mons.slice().filter(o => Math.hypot(o.x - P.x, o.z - P.z) < r); say(F.roarSay, F.special, 1); shout(F.roar);
  if (S.who == 'abu') { SFX.win(); ring('#7dffd0', 16); around(16).forEach(kill); apps.filter(o => o.bad).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 2).forEach(fix); }
  if (S.who == 'eom') { SFX.roar(); ring('#d81e26', 20); setTimeout(() => ring('#ffd21f', 20), 140); around(20).forEach(kill); teens.filter(o => o.zz).forEach(wake); }
  if (S.who == 'bae') { fp = 10; look = 9; cp = .1; SFX.win(); }
  if (S.who == 'ttol') { dance = 4.4; SFX.song(); ring('#7b3fa0', 14); }
}
let sh = null, shT = 0, shBy = null; function shout(t) { if (sh) { shBy.remove(sh); drop(sh); } sh = label(t, '#ffd21f', '#17171a', .5); sh.position.y = 2.4; shBy = man; man.add(sh); shT = 1.1; }
const meatState = () => pan.t < 5 ? 0 : pan.t < 9 ? 1 : 2;
/* 지금 E로 할 수 있는 일 */
function nearUse() {
  const d = (x, z) => Math.hypot(P.x - x, P.z - z); if (P.y > 2.6) return null;
  if (d(TB.x, TB.z) < 3 && all()) return ['다 같이 저녁 먹기', finish];
  const r = racks.find(o => o.bad && d(o.x, o.z) < 1.7); if (r) return ['서버 다시 켜기', () => { r.bad = false; S.boot.push(racks.indexOf(r)); drawRack(r); burst(r.x, 2, r.z, '#4dff88', 14); did('abu', 1, pick(LINES.server)); }];
  const k = kids[kid]; if (kidT <= 0 && d(k.x, k.z) < 2.3) return ['질문 받아 주기', () => { kidT = 1.6; burst(k.x, 2.8, k.z, '#ffd21f', 8); let n; do n = Math.floor(Math.random() * kids.length); while (n == kid); kid = n; did('eom', 0, pick(LINES.kid)); }];
  if (d(O.bae[0] + 13.4, O.bae[1] + 7.4) < 2.4) return [`블로그 쓰기 ${typing}/8 (연타)`, () => { typing++; beep(500 + Math.random() * 400, .04, 'square', 400, .03); burst(O.bae[0] + 13.2, 2.1, O.bae[1] + 6.7, keyc, 2); if (typing >= 8) { typing = 0; did('bae', 0, pick(LINES.blog)); } }];
  if (d(pan.x, pan.z) < 2.9) { const s = meatState(); return [['삼겹살 뒤집기', '지금! 삼겹살 뒤집기', '삼겹살 새로 올리기'][s], () => { if (s == 1) { pan.t = 0; burst(pan.x, 2.4, pan.z, ['#f2c178', '#fff'], 12); did('bae', 2, pick(LINES.meat)); } else { say(s ? LINES.burnt : LINES.raw, '삼겹살', 1); if (s) pan.t = 0; } }]; }
  if (d(O.bae[0] + 23, O.bae[1] + 12) < 2.6 && colaT <= 0 && S.hp < 100) return ['콜라 한 잔 (체력 회복)', () => { colaT = 20; gain(40); SFX.get(); }];
  if (alarm.st == 0 && alarm.t <= 0 && d(alarm.x, alarm.z) < 3.4) return ['빨간 화면 확인하기', () => { alarm.st = 1; SFX.hit(); const p = POINTS[alarm.i], g = guest[alarm.i % 4]; g.position.set(p[0] + .5 + p[2] * 3, 1, p[1] + .5 + p[3] * 3); g.rotation.y = p[2] ? -1.57 : 3.14; g.visible = true; say('철책 너머에 움직임이 있습니다. 노란 빛기둥으로 뛰어가 확인하세요!', '상황실', 1); }];
  if (alarm.st == 1 && d(POINTS[alarm.i][0] + .5, POINTS[alarm.i][1] + .5) < 2.6) return ['철책 확인하기', () => { const i = alarm.i; alarm.st = 0; alarm.t = 5; alarm.i = (i + 1) % POINTS.length; setTimeout(() => { if (alarm.st == 0) guest[i % 4].visible = false; }, 4500); did('ttol', 0, LINES.fence[i % 4]); }];
  const b = beds.find(o => !o.done && d(o.x, o.z) < 1.7); if (b) return ['침대 정리하기', () => { b.done = true; S.beds.push(beds.indexOf(b)); drawBed(b); burst(b.x, 2.2, b.z + 1, '#fff', 10); did('ttol', 1, pick(LINES.bed)); }];
  for (const q of KS) if (q != S.who && !S.met[q] && d(...C0[q]) < 2.5) return [`${FAMILY[q].name}에게 말 걸기`, () => { S.met[q] = 1; gain(10, 10); SFX.get(); say(MEET[q][S.who], FAMILY[q].name, 1); say(FAMILY[q].hint, FAMILY[q].name); save(); }];
  return null;
}
/* 다음에 갈 곳 */
const close = a => a.reduce((m, o) => !m || Math.hypot(o[0] - P.x, o[1] - P.z) < Math.hypot(m[0] - P.x, m[1] - P.z) ? o : m, null), xy = o => [o.x, o.z];
function spot(z, i) {
  if (z == 'abu') return i == 0 ? close(apps.filter(o => o.bad).map(xy)) : i == 1 ? close(racks.filter(o => o.bad).map(xy)) : close(mons.filter(o => o.zone == z).map(xy)) || C0[z];
  if (z == 'eom') return i == 0 ? xy(kids[kid]) : i == 1 ? close(teens.filter(o => o.zz).map(xy)) || [57, 15] : close(mons.filter(o => o.zone == z).map(xy)) || C0[z];
  if (z == 'bae') return i == 0 ? [21.4, 43.8] : i == 1 ? close(targets.filter(o => o.up).map(xy)) : [pan.x, pan.z + 2];
  return i == 0 ? (alarm.st ? [POINTS[alarm.i][0] + .5, POINTS[alarm.i][1] + .5] : [alarm.x, alarm.z + .5]) : i == 1 ? close(beds.filter(o => !o.done).map(xy)) : close(mons.filter(o => o.zone == z).map(xy)) || C0[z];
}
function goalNow() { if (all()) return [36, 36]; if (!S.dish[S.who]) return close([0, 1, 2].filter(i => S.m[S.who][i] < need(S.who, i)).map(i => spot(S.who, i)).filter(Boolean)); const z = zoneOf(P.x, P.z); if (z != S.who && !S.dish[z]) return S.met[z] ? close([0, 1].map(i => spot(z, i)).filter(Boolean)) : C0[z]; return close(KS.filter(k => !S.dish[k]).map(k => C0[k])); }

function finish() {
  on = false; S.end = true; $('hud').hidden = true; const h = hour(), t = h < 13 ? ['번개 가족', '점심도 되기 전에 저녁상을 차렸다. 다들 손이 너무 빨랐다.'] : h < 19 ? ['저녁이 있는 가족', '해가 지기 전에 네 식구가 모두 모였다. 요즘 이런 집 드물다.'] : ['야식 가족', '조금 늦었지만 다 같이 먹으면 그게 저녁이다.'];
  fp = dance = 0; dinner = true; KS.forEach((k, i) => { const x = 36 + [-2, 2, -2, 2][i], z = 36 + [-2, -2, 2, 2][i]; cast[k].position.set(x, .72, z); cast[k].rotation.y = Math.atan2(36 - x, 36 - z); cast[k].visible = true; tags[k].visible = false; cast[k].legs.forEach(l => l.rotation.x = -1.5); }); tbL.visible = false; beam.visible = false; mons.forEach(o => drop(o.m)); mons = []; P.x = P.z = 36;
  $('endc').innerHTML = `<p>${F.name}의 하루</p><h2>${t[0]}</h2><p style="font-weight:500">${t[1]} ${F.win}</p><dl><dt>저녁 먹은 시각</dt><dd>${Math.floor(h)}시 ${Math.floor(h % 1 * 60)}분</dd><dt>오늘의 밥상</dt><dd>${KS.map(k => FAMILY[k].dish).join(', ')}</dd><dt>해낸 일</dt><dd>${KS.reduce((a, k) => a + sum(k), 0)}가지</dd><dt>쫓아낸 말썽꾼</dt><dd>${S.bad}마리</dd></dl><div class="btns"><button class="go" id="swap">다른 가족으로 로그인</button><button id="again">한 번 더</button><button id="home">메인 화면</button></div>`;
  $('end').hidden = false; $('again').onclick = () => { $('end').hidden = true; S = fresh(S.who); begin(); }; $('swap').onclick = () => { $('end').hidden = true; login(); }; $('home').onclick = toTitle; SFX.win(); save();
}
let dinner = false;

/* ───── 9. 조작 ───── */
const K = {}; let cy = 0, cp = .34, look = 0, jx = 0, jz = 0, jbuf = 0, coyote = 0; const CODE = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code == 'Escape') { if (e.repeat) return; if (on) askQuit(); else if (!$('quit').hidden) stay(); else if (!$('help').hidden) unpause(); else if (!$('login').hidden || !$('end').hidden) toTitle(); return; } if (e.code == 'KeyP') { if (on) pause(); else if (!$('help').hidden) unpause(); return; } if (!on) return; if (CODE[e.code]) { K[CODE[e.code]] = 1; e.preventDefault(); } if (e.repeat) return; if (e.code == 'Space') { jbuf = .14; e.preventDefault(); } if (e.code == 'KeyF') hit(); if (e.code == 'KeyR') putBox(); if (e.code == 'KeyQ') special(); if (e.code == 'KeyE' && ctx) { ctx[1](); e.preventDefault(); } });
addEventListener('keyup', e => { if (CODE[e.code]) K[CODE[e.code]] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; });
const V = $('view'), ptr = new Map(); let stickId = null;
V.addEventListener('pointerdown', e => { if (e.pointerType == 'touch') document.body.classList.add('touch'); if (!on) return; V.setPointerCapture(e.pointerId); const r = $('stick').getBoundingClientRect(); if (e.pointerType == 'touch' && stickId == null && e.clientX < innerWidth * .45 && e.clientY > innerHeight * .4) { stickId = e.pointerId; stick(e, r); return; } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, m: 0 }); });
function stick(e, r = $('stick').getBoundingClientRect()) { let x = (e.clientX - r.left - 64) / 46, z = (e.clientY - r.top - 64) / 46; const d = Math.hypot(x, z); if (d > 1) { x /= d; z /= d; } jx = x; jz = z; $('stick').firstChild.style.transform = `translate(${x * 38}px,${z * 38}px)`; }
V.addEventListener('pointermove', e => { if (e.pointerId === stickId) return stick(e); const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.m += Math.abs(dx) + Math.abs(dy); cy -= dx * .0062; cp = clamp(cp + dy * .0045, -.15, 1.25); look = 1.5; });
const up = e => { if (e.pointerId === stickId) { stickId = null; jx = jz = 0; $('stick').firstChild.style.transform = ''; return; } const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && p.m < 6 && e.type == 'pointerup' && e.pointerType != 'touch') hit(); };
V.addEventListener('pointerup', up); V.addEventListener('pointercancel', up); V.addEventListener('contextmenu', e => e.preventDefault()); V.addEventListener('wheel', e => { dist = clamp(dist + Math.sign(e.deltaY) * .7, 3.5, 13); e.preventDefault(); }, { passive: false });
for (const [b, f] of [['bJ', () => jbuf = .14], ['bF', hit], ['bR', putBox], ['bQ', special]]) $(b).addEventListener('pointerdown', e => { e.preventDefault(); f(); });
let ctx = null; $('use').onclick = () => { ctx && ctx[1](); $('use').blur(); };
/* 스테이지 나가기: 진행 상황은 저장해 두고 메인 화면으로 */
const askQuit = () => { on = false; for (const k in K) K[k] = 0; save(); $('quit').hidden = false; $('qgo').focus(); }, stay = () => { $('quit').hidden = true; on = true; $('qstay').blur(); };
function toTitle() { on = dinner = false; for (const i of ['quit', 'help', 'end', 'login', 'hud']) $(i).hidden = true; $('title').hidden = false; queue.length = 0; msgT = 0; $('msg').hidden = true; if (sh) { shBy.remove(sh); drop(sh); sh = null; } sel = S.who; S = fresh(sel); reset(); $('start').focus(); }
$('qgo').onclick = toTitle; $('qstay').onclick = stay; $('out').onclick = () => { $('out').blur(); if (on) askQuit(); };
const pause = () => { on = false; $('help').hidden = false; $('resume').focus(); save(); }, unpause = () => { $('help').hidden = true; on = true; $('resume').blur(); };
$('hlp').onclick = () => { $('hlp').blur(); pause(); }; $('resume').onclick = unpause; $('snd').onclick = () => { mute = !mute; $('snd').textContent = mute ? '소리 끔' : '소리 켬'; $('snd').blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && on) pause(); }); if (coarse) document.body.classList.add('touch');
function begin() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch {} $('title').hidden = $('login').hidden = true; $('hud').hidden = false; dinner = false; const first = !S.pos; reset(); cy = 0; cp = .36; camD = dist; on = true; document.activeElement?.blur?.(); if (first) { say(F.intro[0], F.name, 1); say(F.intro[1]); say('내 공간의 일을 마치면 다른 식구를 도와주러 가세요. 네 공간은 모두 이어져 있어 자유롭게 다닐 수 있습니다.'); } }
let sel = 'abu';
function login() { on = false; dinner = false; $('hud').hidden = true; $('title').hidden = true; $('login').hidden = false; for (const k of KS) if (cast[k].position.y < 1) cast[k].position.y = 1; choose(sel); }
function choose(k) {
  sel = k; const f = FAMILY[k], s = load(k); S = fresh(k); reset();
  $('who').innerHTML = KS.map(q => `<button data-k="${q}" aria-pressed="${q == k}"><b>${FAMILY[q].name}</b><span>${FAMILY[q].job}</span></button>`).join(''); for (const b of $('who').children) b.onclick = () => { choose(b.dataset.k); beep(440, .08, 'square', 660, .03); $('who').querySelector(`[data-k=${sel}]`).focus({ preventScroll: true }); };
  $('info').innerHTML = `<dt>공간</dt><dd>${f.place}: ${f.jobs.map(j => j[0]).join(', ')}</dd><dt>능력</dt><dd>${f.perk}</dd><dt>필살기</dt><dd>${f.special}</dd>`; $('in').textContent = `${f.name}로 로그인`; $('cont').hidden = !s; if (s) $('cont').textContent = `${Math.floor(7 + 15 * s.t)}시부터 이어하기`;
}
$('start').onclick = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); } catch {} login(); }; $('in').onclick = () => { S = fresh(sel); begin(); }; $('cont').onclick = () => { S = load(sel) || fresh(sel); begin(); };

/* ───── 10. 매 프레임 ───── */
function hitWorld(e) { for (let y = Math.floor(e.y); y <= Math.floor(e.y + e.h); y++) for (let z = Math.floor(e.z - e.r); z <= Math.floor(e.z + e.r); z++) for (let x = Math.floor(e.x - e.r); x <= Math.floor(e.x + e.r); x++) if (get(x, y, z)) return true; return false; }
function move(e, dt) { e.vy = Math.max(-22, e.vy - 25 * dt); e.wall = false; let o = e.x; e.x += e.vx * dt; if (hitWorld(e)) { e.x = o; e.wall = true; } o = e.z; e.z += e.vz * dt; if (hitWorld(e)) { e.z = o; e.wall = true; } o = e.y; e.y += e.vy * dt; e.g = false; if (hitWorld(e)) { if (e.vy < 0) { e.g = true; e.y = Math.floor(o + .001) + .001; if (hitWorld(e)) e.y = o; } else e.y = o; e.vy = 0; } }
const hour = () => 7 + 15 * S.t, C1 = new T.Color(), DAY = new T.Color('#8fd0ff'), DUSK = new T.Color('#ff9a5c'), NIGHT = new T.Color('#141c46'); let dist = 7.2, time = 0, last = 0, hudT = 0, orbit = 0, saveT = 5, goal = null; const C2 = new T.Vector3();
function swing(g, a) { g.legs[0].rotation.x = Math.sin(a) * .8; g.legs[1].rotation.x = -Math.sin(a) * .8; g.arms[0].rotation.x = -Math.sin(a) * .7; g.arms[1].rotation.x = Math.sin(a) * .7; }
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k);
function update(dt) {
  cool -= dt; P.safe -= dt; look -= dt; jbuf -= dt; colaT -= dt; if (boxWant > 0 && (boxWant -= dt) > 0) putBox(); S.t = Math.min(1, S.t + dt / DAYSEC); S.lat = clamp(S.lat + dt * .7); if ((saveT -= dt) < 0) { saveT = 5; save(); }
  if (fp > 0) { fp -= dt; look = 1; P.yaw = cy + Math.PI; if (fp <= 0) cp = .36; } $('aim').hidden = fp <= 0;
  let ix = (K.r ? 1 : 0) - (K.l ? 1 : 0) + jx, iz = (K.d ? 1 : 0) - (K.u ? 1 : 0) + jz; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const sp = 5.6, sx = Math.sin(cy), cx = Math.cos(cy), tx = (ix * cx + iz * sx) * sp, tz = (-ix * sx + iz * cx) * sp, k = Math.min(1, dt * (P.g ? 14 : 5)); P.vx = lerp(P.vx, tx, k); P.vz = lerp(P.vz, tz, k);
  if (il > .1 && fp <= 0) { P.yaw = turn(P.yaw, Math.atan2(tx, tz), dt * 12); if (look < 0) cy -= ix * dt * 1.35; }
  coyote = P.g ? .1 : coyote - dt; if (jbuf > 0 && coyote > 0) { P.vy = S.who == 'ttol' ? 11 : 8.7; jbuf = 0; coyote = 0; SFX.jump(); }
  move(P, dt); P.x = clamp(P.x, 8.4, 63.6); P.z = clamp(P.z, 8.4, 63.6);
  P.walk += Math.hypot(P.vx, P.vz) * dt * 2.4; swing(man, P.g ? P.walk : 1.1); if (Math.hypot(P.vx, P.vz) < .4 && P.g) swing(man, 0); P.swing -= dt; if (P.swing > 0) man.arms[1].rotation.x = -2.2 + P.swing * 4; man.position.set(P.x, P.y, P.z); man.rotation.y = P.yaw; man.visible = !(P.blink > 0 && (P.blink -= dt) > 0) || time * 10 % 2 < 1.3; if (fp > 0) man.visible = false; if (sh && (shT -= dt) < 0) { shBy.remove(sh); drop(sh); sh = null; }
  // 가족은 저마다 자기 공간 한가운데에 있다
  for (const q of KS) if (q != S.who) { const m = cast[q], d = Math.hypot(P.x - m.position.x, P.z - m.position.z); if (d < 9) m.rotation.y = turn(m.rotation.y, Math.atan2(P.x - m.position.x, P.z - m.position.z), dt * 4); swing(m, 0); if (!S.met[q] && d < 16) m.arms[1].rotation.x = -2.6 + Math.sin(time * 7) * .35; else if (q == 'eom') m.arms[1].rotation.x = -1.4 + Math.sin(time * 2) * .3; else if (q == 'abu') m.arms[1].rotation.x = -1 + Math.sin(time * 9) * .4; else if (q == 'bae') m.arms[0].rotation.x = m.arms[1].rotation.x = -1.2 + Math.sin(time * 14) * .08; }
  bot.position.lerp(C2.set(P.x + Math.cos(P.yaw) * .95, P.y + 1.9 + Math.sin(time * 2.4) * .12, P.z - Math.sin(P.yaw) * .95), Math.min(1, dt * 5)); bot.rotation.y = P.yaw; bot.visible = fp <= 0;
  // 말썽꾼
  spawnT -= dt; if (spawnT < 0) { spawnT = 6.5; const z = zoneOf(P.x, P.z); if (mons.filter(o => o.zone == z).length < 3) spawn(z); }
  botT -= dt; if (S.who == 'abu' && botT < 0) { const m = mons.find(o => Math.hypot(o.x - P.x, o.z - P.z) < 7); if (m) { botT = 9; burst(m.x, m.y + 1, m.z, '#7dffd0', 10); SFX.shoot(); if (Math.random() < .2) pop('또봇이: 버그입니다. 고치는 중', 1); else { pop('또봇이 자동 방어'); if (--m.hp <= 0) kill(m); else { m.kb = .5; m.vx = m.x - P.x; m.vz = m.z - P.z; } } } }
  warnT -= dt; if (S.who == 'ttol' && warnT < 0 && mons.some(o => { const d = Math.hypot(o.x - P.x, o.z - P.z); return d < 11 && d > 5; })) { warnT = 14; pop('똘이: 말썽꾼 접근!', 1); beep(880, .1, 'square', 880, .04); beep(880, .1, 'square', 880, .04, .16); }
  if (dance > 0 && (dance -= dt) <= 0) { mons.slice().forEach(o => { if (Math.hypot(o.x - P.x, o.z - P.z) < 16) kill(o); }); pop('앙코르!'); } if (lure && (lure.t -= dt) < 0) lure = null;
  for (const o of shots.slice()) { o.t -= dt; o.m.position.addScaledVector(o.d, dt * 24); o.m.rotation.x += dt * 14; const q = o.m.position, h = mons.find(m => Math.hypot(m.x - q.x, m.z - q.z) < m.r + .45 && q.y > m.y - .2 && q.y < m.y + 2.4), g = targets.find(m => m.up && Math.abs(m.x - q.x) < .75 && Math.abs(m.z - q.z) < .4 && Math.abs(m.y - q.y) < .8); if (h) { h.hp--; h.kb = .22; h.vx = o.d.x * 5; h.vz = o.d.z * 5; burst(q.x, q.y, q.z, keyc, 5); SFX.hit(); if (h.hp <= 0) kill(h); o.t = 0; } else if (g) { downT(g); o.t = 0; } if (o.t <= 0 || vis(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) { scene.remove(o.m); shots.splice(shots.indexOf(o), 1); } }
  for (const o of mons.slice()) {
    o.age += dt; const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz) || 1; if (d > 40) { drop(o.m); mons.splice(mons.indexOf(o), 1); continue; }
    if (o.kb > 0) o.kb -= dt; else if (dance > 0 && d < 16) { o.vx = o.vz = 0; o.m.rotation.y += dt * 7; if (o.g) o.vy = 4.5; } else { let a, v; if (lure && Math.hypot(lure.x - o.x, lure.z - o.z) < 10) { a = Math.atan2(lure.x - o.x, lure.z - o.z); v = Math.hypot(lure.x - o.x, lure.z - o.z) > 1.3 ? o.t.v : 0; } else if (d < 9 && P.safe <= 0) { a = Math.atan2(dx, dz); v = o.t.v; } else { if (Math.random() < dt * .5) o.wa = Math.random() * 6.28; a = o.wa; v = o.t.v * .45; } o.vx = Math.sin(a) * v; o.vz = Math.cos(a) * v; if (o.wall && o.g) { if (d < 9) o.vy = 8.4; else o.wa += 2; } o.m.rotation.y = turn(o.m.rotation.y, a, dt * 8); }
    move(o, dt); o.x = clamp(o.x, 9, 63); o.z = clamp(o.z, 9, 63); o.m.position.set(o.x, o.y, o.z); o.b.rotation.z = Math.sin(o.age * 9) * .1; o.b.position.y = o.t.k == 'nap' || o.t.k == 'mos' ? Math.sin(o.age * 4) * .15 : 0;
    if (d < .85 && Math.abs(P.y - o.y) < 1.5 && P.safe <= 0 && o.kb <= 0 && dance <= 0) bite(o);
  }
  // 공간마다 돌아가는 일
  const close2 = (o, r) => Math.hypot(P.x - o.x, P.z - o.z) < r; apps.forEach(o => { o.sh -= dt; o.m.rotation.z = o.sh > 0 ? Math.sin(time * 70) * .1 : 0; o.l.visible = o.bad && close2(o, 13); });
  kidT -= dt; teens.forEach(o => { if (!o.zz && (o.t -= dt) < 0 && teens.filter(q => q.zz).length < 3) { o.zz = true; drawTeen(o); } }); targets.forEach(o => { if (!o.up && (o.t -= dt) < 0) o.up = true; o.r = lerp(o.r, o.up ? 0 : -1.5, Math.min(1, dt * 9)); o.m.rotation.x = o.r; }); alarm.t -= dt;
  ctx = nearUse(); const u = $('use'); u.hidden = !ctx; if (ctx) { const t = (document.body.classList.contains('touch') ? '' : 'E  ') + ctx[0]; if (u.textContent != t) u.textContent = t; }
  goal = goalNow(); beam.visible = !!goal; if (goal) beam.position.set(goal[0], 32, goal[1]); beam.rotation.y += dt;
}
/* 게임이 멈춰 있어도 움직이는 장식 */
function live(dt) {
  time += dt; apps.forEach(o => { if (o.fan && !o.bad) o.fan.rotation.z -= dt * 16; else if (o.fan) o.fan.rotation.z = Math.sin(time * 2) * .1; }); kids.forEach((o, i) => { const u = i == kid && kidT <= 0; o.arm.visible = u; o.arm.rotation.z = Math.sin(time * 8) * .16; o.l.visible = u && (!on || Math.hypot(P.x - o.x, P.z - o.z) < 20); o.head.rotation.y = Math.sin(time * .8 + i * 2) * .3; }); teens.forEach(o => { o.l.visible = o.zz && (!on || Math.hypot(P.x - o.x, P.z - o.z) < 20); if (o.zz) o.l.position.y = 2.75 + Math.sin(time * 2 + o.x) * .1; });
  alarm.m.visible = alarm.st == 0 && alarm.t <= 0 && time * 2 % 1 < .6; alarm.m.position.set(...alarm.at(alarm.i)); if (on || !$('hud').hidden && !dinner) pan.t += dt; if (pan.t > 16) pan.t = 0; const s = meatState(); pan.m.forEach((m, i) => m.visible = i == s); if (pan.s != s) { pan.s = s; if (pan.l) { scene.remove(pan.l); drop(pan.l); } pan.l = label(['지글지글…', '지금 뒤집기!', '탄다!'][s], ['#ffffff', '#ffd21f', '#d81e26'][s], s == 2 ? '#ffffff' : '#17171a', .34); pan.l.position.set(pan.x, 3.3, pan.z); scene.add(pan.l); } pan.l.visible = Math.hypot(P.x - pan.x, P.z - pan.z) < 14;
}
const base = document.createElement('canvas'); base.width = base.height = 56; { const g = base.getContext('2d'), col = { wood: '#c99757', oak: '#a8703f', tile: '#dfe3ea', carpet: '#8fa3c0', cream: '#ffe9c2', dirt: '#b59a6a', slab: '#aab0a4', rug: '#d9774f', grass: '#8fd47a', blue: '#2f58b5', yellow: '#e8a92c', teal: '#3d8f8a', olive: '#5d6b3c' }; for (let z = 0; z < 56; z++) for (let x = 0; x < 56; x++) { const v = B[get(x + 8, 0, z + 8)].name, t = get(x + 8, 1, z + 8); g.fillStyle = t == HID ? '#5a5f6b' : t ? '#4c5930' : col[v] || '#cfd4dc'; g.fillRect(x, z, 1, 1); } }
function hud() {
  const h = hour(); $('day').textContent = F.name; $('clk').textContent = `${h < 12 ? '오전' : h < 18 ? '오후' : '저녁'} ${Math.floor(h) > 12 ? Math.floor(h) - 12 : Math.floor(h)}시`; $('cash').innerHTML = `${FAMILY[zoneOf(P.x, P.z)].place}<span>블록 ${S.box}</span>`;
  $('bars').innerHTML = [['체력', S.hp, 'hp'], [F.gauge, S.lat, 'lat']].map(([n, v, c]) => `<div class="g ${c}"><span>${n}</span><u><s style="width:${v}%"></s></u></div>`).join('');
  const t = all() ? '가운데 밥상에서 다 같이 저녁 먹기<small>네 공간이 만나는 곳입니다</small>' : !S.dish[S.who] ? `${F.place}의 일 마치기<small>${F.jobs.map((j, i) => S.m[S.who][i] >= j[2] ? `<del>${j[1]} 완료</del>` : `${j[1]} ${S.m[S.who][i]}/${j[2]}`).join(', ')}</small>` : `식구들 도와주기<small>${KS.filter(k => k != S.who).map(k => S.dish[k] ? `<del>${FAMILY[k].name} 완료</del>` : `${FAMILY[k].name} ${sum(k)}/${HELP}`).join(', ')}</small>`; if ($('quest').dataset.t != t) $('quest').innerHTML = $('quest').dataset.t = t;
  const c = $('map'), g = c.getContext('2d'), k = c.width / 56; g.imageSmoothingEnabled = false; g.drawImage(base, 0, 0, c.width, c.width); g.fillStyle = '#ffd21f'; g.fillRect(27 * k, 27 * k, 2 * k, 2 * k); const dot = (x, z, f, r) => { x -= 8; z -= 8; g.fillStyle = '#17171a'; g.fillRect(x * k - r - 2, z * k - r - 2, r * 2 + 4, r * 2 + 4); g.fillStyle = f; g.fillRect(x * k - r, z * k - r, r * 2, r * 2); };
  KS.forEach(q => q != S.who && dot(...C0[q], '#fff', 4)); mons.forEach(o => dot(o.x, o.z, '#d81e26', 4)); if (goal) dot(goal[0], goal[1], '#ffe14d', 5); g.save(); g.translate((P.x - 8) * k, (P.z - 8) * k); g.rotate(-P.yaw); g.fillStyle = '#17171a'; g.beginPath(); g.moveTo(0, 14); g.lineTo(-10, -9); g.lineTo(10, -9); g.fill(); g.fillStyle = '#5cb8ff'; g.beginPath(); g.moveTo(0, 9); g.lineTo(-6, -6); g.lineTo(6, -6); g.fill(); g.restore();
}
const lc = new T.Vector3(22, 1, 22);
function sight(dt) {
  const play = !$('hud').hidden, t = play || dinner ? S.t : .2, h = 7 + 15 * t, up = Math.sin((h - 6) / 14 * Math.PI), day = h < 19.9, k = day ? clamp(up * 3.2, 0, 1) : 0; C1.copy(NIGHT).lerp(DUSK, clamp(k * 2.4, 0, 1)).lerp(DAY, clamp(k * 1.6 - .5, 0, 1)); scene.background.copy(C1); scene.fog.color.copy(C1); hemi.intensity = lerp(.95, 1.7, k); hemi.color.set(day ? '#ffffff' : '#9fb0ff'); sun.intensity = day ? .5 + k * 2 : .6; sun.color.set(day ? (k < .7 ? '#ffc48a' : '#fff2d6') : '#9fb4ff'); matG.emissiveIntensity = lerp(.75, 0, k); cm.color.set('#ffffff').lerp(C1, .25 + (1 - k) * .55);
  const f = play ? P : !$('login').hidden ? { x: C0[sel][0], z: C0[sel][1] } : { x: 36, z: 36 }, a = day ? (h - 6) / 14 * Math.PI : 1.1, q = v => Math.round(v * 2) / 2; sun.position.set(q(f.x) + Math.cos(a) * 30, Math.max(18, Math.sin(a) * 44), q(f.z) + 20); sun.target.position.set(q(f.x), 0, q(f.z)); sky.position.copy(cam.position); sunB.position.set(Math.cos(a) * 110, Math.sin(a) * 95 + 4, -60); sunB.visible = day; moonB.visible = !day; moonB.position.set(-60, 70, -70); clouds.position.x = (clouds.position.x + dt * .7) % 60;
  signs.forEach(l => { const d = l.position.distanceTo(cam.position); l.visible = d > (l.scale.y > .8 ? 19 : 2.5) && (l.scale.y > .8 || d < 26) && !(l == tbL && dinner) && $('login').hidden; });
  if (dinner) { orbit += dt * .16; const w = innerWidth > 760; cam.position.set(36 + Math.sin(orbit) * 7, 5, 36 + Math.cos(orbit) * 7); cam.lookAt(36, 1.5, 36); cam.setViewOffset(innerWidth, innerHeight, w ? -innerWidth * .2 : 0, w ? 0 : innerHeight * .24, innerWidth, innerHeight); bot.visible = false; KS.forEach((q, i) => cast[q].arms[1].rotation.x = -1.1 + Math.sin(time * 5 + i * 2) * .35); return; }
  if (!$('login').hidden) { const wide = innerWidth > 760, m = cast[sel]; for (const q of KS) { swing(cast[q], 0); tags[q].visible = false; } lc.lerp(C2.set(C0[sel][0], 1, C0[sel][1]), Math.min(1, dt * 4)); m.position.y = 1 + Math.abs(Math.sin(time * 4)) * .2; m.rotation.y = Math.sin(time * 1.4) * .3; m.arms[1].rotation.x = -2.7 + Math.sin(time * 9) * .4; bot.visible = false; beam.visible = false; cam.position.set(lc.x, 3.3, lc.z + (wide ? 5.6 : 6.4)); cam.lookAt(lc.x, 1.9, lc.z); cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (wide ? .2 : .27), innerWidth, innerHeight); return; }
  if (!play) { orbit += dt * .08; beam.visible = bot.visible = false; const w = innerWidth > 620; cam.position.set(36 + Math.sin(orbit + .5) * 36, 27, 36 + Math.cos(orbit + .5) * 36); cam.lookAt(36, 0, 36); cam.setViewOffset(innerWidth, innerHeight, w ? -innerWidth * .19 : 0, w ? 0 : -innerHeight * .16, innerWidth, innerHeight); return; } if (cam.view) cam.clearViewOffset();
  const hx = P.x, hy = P.y + 1.55, hz = P.z, vx = Math.sin(cy) * Math.cos(cp), vy = Math.sin(cp), vz = Math.cos(cy) * Math.cos(cp); if (fp > 0) { cam.position.set(hx, hy, hz); cam.lookAt(hx - vx, hy - vy, hz - vz); return; } let d = .6; for (; d < dist; d += .2) if (vis(Math.floor(hx + vx * d), Math.floor(hy + vy * d), Math.floor(hz + vz * d))) { d -= .35; break; } camD = d < camD ? d : lerp(camD, d, Math.min(1, dt * 5)); cam.position.set(hx + vx * camD, Math.max(1.2, hy + vy * camD), hz + vz * camD); cam.lookAt(hx, hy, hz);
}
let camD = 6;
function size() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 74 : 62; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; tick(dt); R.render(scene, cam); }
function tick(dt) {
  if (on) { update(dt); hudT -= dt; if (hudT < 0) { hudT = .12; hud(); } } live(dt);
  for (const p of parts.slice()) { p.t -= dt; p.vy -= 14 * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; if (p.t < 0) { scene.remove(p.m); parts.splice(parts.indexOf(p), 1); } }
  for (const r of rings.slice()) { r.t += dt * 2.6; r.m.scale.setScalar(.3 + r.t * r.max); r.m.material.opacity = 1 - r.t; if (r.t >= 1) { scene.remove(r.m); r.m.geometry.dispose(); rings.splice(rings.indexOf(r), 1); } }
  if (on) { if (msgT > 0) msgT -= dt; if (msgT <= 0) { const m = queue.shift(); if (m) { const b = document.createElement('b'); b.textContent = m[0]; $('msg').replaceChildren(b, m[1]); $('msg').hidden = false; msgT = 2.4 + m[1].length * .055; } else $('msg').hidden = true; } }
  sight(dt);
}
function boot(o) { const s = o && o.m && FAMILY[o.who] ? o : null; if (s) { S = { ...fresh(s.who), ...s }; begin(); } }
const hot = window.claude?.hot; hot?.snapshot?.(() => $('hud').hidden ? {} : JSON.parse(snap)); reset(); hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {}); requestAnimationFrame(loop);
window.__game = { get S() { return S; }, P, K, get mons() { return mons; }, get goal() { return goal; }, get on() { return on; }, apps, racks, kids, teens, targets, beds, alarm, pan, POINTS, get kid() { return kid; }, tick, get, C0, O, cast, setCam: (a, b) => { cy = a; cp = b; look = 9; }, jump: () => jbuf = .14, hit, putBox, special, use: () => ctx && ctx[1](), ctx: () => ctx && ctx[0], info: () => R.info.render, spawn, mode: () => [fp, dance], cam }; // 점검용
})();

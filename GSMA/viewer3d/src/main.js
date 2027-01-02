/* GSMA 3D 스윙 뷰어 v2 – 실사형 인물(사진 텍스처·스키닝) + 실제 필드 360° 촬영 배경(IBL) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
const A = window.GSMA_ASSETS, D = window.GSMA_MOTION, $ = (i) => document.getElementById(i);
const ORDER = ['aaron', 'tiger', 'ryu', 'korda'];
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const dec = (s, k) => { const a = new Int16Array(bytes(s)), f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] / k; return f; };
const mobile = matchMedia('(pointer:coarse)').matches;

const canvas = $('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.GSMA_TEST });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
const ANISO = renderer.capabilities.getMaxAnisotropy();
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 400);
const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minDistance = 1.2; ctl.maxDistance = 14; ctl.maxPolarAngle = Math.PI * 0.497;

const TL = new THREE.TextureLoader();
const tex = (n, srgb) => new Promise((r) => TL.load(A[n], (t) => { t.flipY = false; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; r(t); }));

// ---------- 배경·조명·잔디 ----------
const YAW = 2.45; // 배경 방향
async function buildWorld() {
  const hdr = new HDRLoader().parse(bytes(A.hdr)); const ht = new THREE.DataTexture(hdr.data, hdr.width, hdr.height, THREE.RGBAFormat, hdr.type);
  ht.mapping = THREE.EquirectangularReflectionMapping; ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.flipY = true; ht.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(ht).texture; scene.environmentIntensity = 0.95; scene.environmentRotation.y = YAW;
  const bg = await new Promise((r) => TL.load(A.bg, r)); bg.colorSpace = THREE.SRGBColorSpace; bg.anisotropy = ANISO; bg.generateMipmaps = true; bg.minFilter = THREE.LinearMipmapLinearFilter;
  const sky = new GroundedSkybox(bg, 1.65, 60, 160); sky.material.toneMapped = false; sky.material.depthWrite = false; sky.position.y = 1.65; sky.rotation.y = YAW; sky.renderOrder = -10; scene.add(sky);
  const sun = new THREE.DirectionalLight(0xfff4e4, 1.9); sun.position.set(-3.2, 6.5, 3.8); sun.target.position.set(0, .7, .2); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16 }); sun.shadow.radius = 7; sun.shadow.blurSamples = 20; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.015; scene.add(sun, sun.target);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: .34, color: 0x0b1606 })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.009; sh.receiveShadow = true; scene.add(sh);
  // 짧게 깎은 실제 3D 잔디 (골퍼 주변) – 촬영 배경의 잔디색에 맞춤
  const N = mobile ? 45000 : 130000, RAD = 3.4;
  const bl = new THREE.BufferGeometry();
  bl.setAttribute('position', new THREE.Float32BufferAttribute([-.0016, 0, 0, .0016, 0, 0, -.0011, .55, .12, .0011, .55, .12, 0, 1, .42], 3));
  bl.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
  bl.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0, 1, 0]).flat(), 3));
  const gm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  gm.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.72, 1.1, vH);');
  };
  const g = new THREE.InstancedMesh(bl, gm, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
  const gc = document.createElement('canvas'); gc.width = 256; gc.height = 32; const gx = gc.getContext('2d'); gx.drawImage(bg.image, 0, bg.image.height * .70, bg.image.width, bg.image.height * .12, 0, 0, 256, 32); const gd = gx.getImageData(0, 0, 256, 32).data; // 배경 사진의 실제 잔디색
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) {
    const r = RAD * Math.pow(rnd(), .62), a = rnd() * 6.2832, fade = THREE.MathUtils.smoothstep(RAD - r, 0, 2.4);
    p.set(Math.cos(a) * r + .05, 0, Math.sin(a) * r + .25); e.set((rnd() - .5) * .7, rnd() * 6.28, (rnd() - .5) * .7); q.setFromEuler(e);
    const h = (.006 + rnd() * .011) * (.25 + .75 * fade); s.set(1 + rnd() * .5, h, h); m.compose(p, q, s); g.setMatrixAt(i, m);
    { const k = Math.floor(rnd() * 8192) * 4, b = .92 + rnd() * .22; c.setRGB(gd[k] / 255 * b, gd[k + 1] / 255 * b, gd[k + 2] / 255 * b, THREE.SRGBColorSpace); } g.setColorAt(i, c);
  }
  g.frustumCulled = false; scene.add(g);
}

// ---------- 인물 ----------
const LOOK = {
  aaron: { sex: 'male', body: 'body_aaron', head: 'head_male', op: 'op_male', cap: 0xf1f1ef }, tiger: { sex: 'male', body: 'body_tiger', head: 'head_male', op: 'op_male', cap: 0x15171b },
  ryu: { sex: 'female', body: 'body_ryu', head: 'head_ryu', op: 'op_ryu', cap: 0xf4f4f2, visor: true }, korda: { sex: 'female', body: 'body_korda', head: 'head_korda', op: 'op_female', cap: 0xf4f4f2, visor: true },
};
const actors = {};
function curlFingers(model, sex) {   // 그립을 쥔 손가락
  for (const sd of ['L', 'R']) for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) {
    const b = model.getObjectByName(`Bip01_${sd}_Finger${f}${j || ''}`); if (!b) continue;
    const C = window.GSMA_CURL || [[.15, .35, .5], [.95, 1.15, .75]]; const ang = (f === 0 ? C[0] : C[1])[j];
    b.rotateOnAxis(new THREE.Vector3(0, 0, 1), ang);
    if (f === 0 && j === 0) b.rotateOnAxis(new THREE.Vector3(1, 0, 0), (sd === 'L' ? 1 : -1) * .5);
  }
}
function makeCap(rad, hy, color, visor) {
  const g = new THREE.Group(), c2 = document.createElement('canvas'); c2.width = c2.height = 128; const x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) { x.fillStyle = i % 4 ? 'rgba(0,0,0,.07)' : 'rgba(0,0,0,.02)'; x.fillRect(i, 0, 1, 128); x.fillRect(0, i, 128, 1); }
  const t = new THREE.CanvasTexture(c2); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 9); t.anisotropy = ANISO; t.colorSpace = THREE.SRGBColorSpace;
  const mt = new THREE.MeshPhysicalMaterial({ color, map: t, roughness: .88, sheen: .4, sheenRoughness: .7, side: THREE.DoubleSide, bumpMap: t, bumpScale: .4 });
  const add = (geo) => { const m = new THREE.Mesh(geo, mt); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const NS = 48;
  const shell = (rows, f) => { const P = [], U = [], I = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= NS; i++) { const a = i / NS * Math.PI * 2; P.push(...f(a, j / rows)); U.push(i / NS, j / rows); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < NS; i++) { const k = j * (NS + 1) + i; I.push(k, k + 1, k + NS + 1, k + 1, k + NS + 2, k + NS + 1); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); b.setIndex(I); b.computeVertexNormals(); return b; };
  const rim = (a) => { const r = rad(a); return [Math.sin(a) * r, Math.cos(a) * r]; };
  if (visor) add(shell(4, (a, v) => { const [X, Z] = rim(a), k = 1 - v * .05; return [X * k, v * .036 - .004, Z * k]; }));
  else {
    add(shell(20, (a, v) => { const [X, Z] = rim(a), th = v * Math.PI / 2, r = Math.pow(Math.cos(th), .62), seam = 1 - .007 * Math.pow(Math.abs(Math.cos(a * 3)), 30) * (v < .97); return [X * r * seam, Math.sin(th) * hy, Z * r * seam]; }));
    const b = add(new THREE.SphereGeometry(.007, 12, 8)); b.scale.y = .6; b.position.y = hy;
  }
  // 챙: 얼굴 앞쪽으로 휘어진 판
  const P = [], U = [], I = [], nx = 28, ny = 8, W = .92;
  for (const th of [0, .0035]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = (i / nx * 2 - 1), a = u * W, [X, Z] = rim(a), v = j / ny, out = .072 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), .6); P.push(X * (1 + .03 * v), .001 - th - .012 * v * v - .014 * u * u * (.15 + v) , Z + out * v); U.push(i / nx, v * .3); }
  const st = (nx + 1) * (ny + 1); for (const o of [0, st]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = o + j * (nx + 1) + i; I.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); b.setIndex(I); b.computeVertexNormals(); add(b);
  return g;
}
// 어깨·팔뚝 축회전을 한 관절에서 한꺼번에 돌리면 살이 꼬여 짜부라지므로, 보조 뼈 2개씩으로 길이 방향에 나눠 준다
function addTwist(model, mesh) {
  const sk = mesh.skeleton, B = sk.bones.slice(), I = sk.boneInverses.slice(), G = mesh.geometry, P = G.attributes.position, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, out = [], v = new THREE.Vector3(), mi = new THREE.Matrix4();
  const conf = []; for (const sd of ['L', 'R']) conf.push([`Bip01_${sd}_UpperArm`, `Bip01_${sd}_Forearm`, 'u'], [`Bip01_${sd}_Forearm`, `Bip01_${sd}_Hand`, 'f']);
  const map = {}; for (const [a, b, k] of conf) { const i = B.findIndex((x) => x.name === a), src = B[i]; if (i < 0) continue; const ch = model.getObjectByName(b), len = ch.position.length(), n0 = new THREE.Bone(), n1 = new THREE.Bone(); n0.name = a + '_t0'; n1.name = a + '_t1';
    for (const n of [n0, n1]) { src.parent.add(n); n.position.copy(src.position); n.quaternion.copy(src.quaternion); n.scale.copy(src.scale); }
    map[i] = { i0: B.length, i1: B.length + 1, inv: I[i], len, k }; B.push(n0, n1); I.push(I[i].clone(), I[i].clone()); out.push({ src, n0, n1, k, rest: src.quaternion.clone().invert() }); }
  const ni = new Uint16Array(P.count * 4), nw = new Float32Array(P.count * 4);
  for (let q = 0; q < P.count; q++) { const L = []; v.fromBufferAttribute(P, q).applyMatrix4(mesh.bindMatrix); for (let c = 0; c < 4; c++) { const i = SI.getComponent(q, c), w = SW.getComponent(q, c); if (w <= 0) continue; const m = map[i]; if (!m) { L.push([i, w]); continue; }
      const x = v.clone().applyMatrix4(m.inv).x / m.len; let s = THREE.MathUtils.clamp(m.k === 'u' ? (x - .12) / .78 : (x - .04) / .9, 0, 1);
      const lo = m.k === 'u' ? [m.i0, m.i1, i] : [m.i0, i, m.i1]; if (s < .5) L.push([lo[0], w * (1 - 2 * s)], [lo[1], w * 2 * s]); else L.push([lo[1], w * (2 - 2 * s)], [lo[2], w * (2 * s - 1)]); }
    L.sort((a, b) => b[1] - a[1]); let t = 0; for (let c = 0; c < 4 && c < L.length; c++) t += L[c][1]; for (let c = 0; c < 4 && c < L.length; c++) { ni[q * 4 + c] = L[c][0]; nw[q * 4 + c] = L[c][1] / t; } }
  G.setAttribute('skinIndex', new THREE.BufferAttribute(ni, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(nw, 4)); const bm = mesh.bindMatrix.clone(); mesh.bind(new THREE.Skeleton(B, I), bm); return out;
}
const tq = new THREE.Quaternion(), tx = new THREE.Vector3(1, 0, 0);
function poseTwist(T) { for (const o of T) { tq.copy(o.rest).multiply(o.src.quaternion); let a = 2 * Math.atan2(tq.x, tq.w); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI;
  for (const [n, k] of o.k === 'u' ? [[o.n0, -1], [o.n1, -.5]] : [[o.n0, -1], [o.n1, 1]]) n.quaternion.copy(o.src.quaternion).multiply(tq.setFromAxisAngle(tx, a * k)); } }
async function makeActor(key) {
  const L = LOOK[key], sx = L.sex, gl = await new GLTFLoader().parseAsync(bytes(A['glb_' + sx]), '');
  const [body, head, op, bn, hn, bs, hs] = await Promise.all([tex(L.body, 1), tex(L.head, 1), tex(L.op, 1), tex('bn_' + sx), tex('hn_' + sx), tex('bs_' + sx), tex('hs_' + sx)]);
  const nv = new THREE.Vector2(1, 1), mats = {
    body: new THREE.MeshPhysicalMaterial({ map: body, normalMap: bn, normalScale: nv.clone().multiplyScalar(1.15), roughnessMap: bs, roughness: 1, sheen: .04, sheenRoughness: .9, sheenColor: 0xffffff, specularIntensity: .5 }),
    head: new THREE.MeshPhysicalMaterial({ map: head, normalMap: hn, normalScale: nv.clone(), roughnessMap: hs, roughness: .78, sheen: .35, sheenRoughness: .5, sheenColor: 0xff8a66, specularIntensity: .6 }),
    opacity: new THREE.MeshPhysicalMaterial({ map: op, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62 }) };
  const g = new THREE.Group(); g.add(gl.scene); let headMesh;
  gl.scene.traverse((o) => { if (o.isSkinnedMesh) { const k = o.material.name.split('_').pop(); o.material = mats[k] || mats.body; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (k === 'body') { // 셔츠 밑단에 덮이는 바지 윗부분을 안쪽으로 넣어, 허리가 돌아갈 때 옷 밖으로 뚫고 나오지 않게
      const P = o.geometry.attributes.position, Nn = o.geometry.attributes.normal, U = o.geometry.attributes.uv, hem = sx === 'male' ? .878 : .917;
      for (let i = 0; i < P.count; i++) { const u = U.getX(i), w = U.getY(i), y = P.getY(i), pants = (sx === 'male' ? (u < .305 || u > .695) && w < .462 : (u < .337 || u > .663) && w > .55) && y < 1.1 && Math.abs(P.getX(i)) < .25; if (!pants) continue;
        const d = -.018 * THREE.MathUtils.smoothstep(y, hem - .03, hem + .02); P.setXYZ(i, P.getX(i) + Nn.getX(i) * d, y, P.getZ(i) + Nn.getZ(i) * d); } } if (k === 'head') headMesh = o; } });
  g.updateMatrixWorld(true);
  // 머리 치수 측정 → 모자 맞춤
  const hb = gl.scene.getObjectByName('Bip01_Head'), v = new THREE.Vector3(), hp = hb.getWorldPosition(new THREE.Vector3()); const pos = headMesh.geometry.attributes.position, V = [];
  for (let i = 0; i < pos.count; i++) { headMesh.getVertexPosition(i, v); v.applyMatrix4(headMesh.matrixWorld); V.push(v.clone()); }
  const top = Math.max(...V.map((a) => a.y)), lv = top - (L.visor ? .062 : .064), ring = V.filter((a) => a.y > lv - .012 && a.y < lv + .035);
  const zf = Math.max(...ring.map((a) => a.z)), cz = hp.z + (sx === 'male' ? .012 : .015), NB = 36, R = new Array(NB).fill(0);
  ring.forEach((p) => { const r = Math.hypot(p.x, p.z - cz); if (r > (L.visor && p.z < cz ? .098 : .118)) return; const k = Math.round(Math.atan2(p.x, p.z - cz) / 6.2832 * NB); for (const d of [-1, 0, 1]) { const i = (k + d + NB) % NB; R[i] = Math.max(R[i], r); } });
  for (let q = 0; q < 3; q++) { const o = R.slice(); for (let i = 0; i < NB; i++) { const u = o[(i + 1) % NB] || o[i], w = o[(i + NB - 1) % NB] || o[i], m2 = o[(NB - i) % NB]; R[i] = o[i] ? Math.max((u + w + 2 * o[i]) / 4, (o[i] + m2) / 2 * .995) : Math.max(u, w, .09); } }
  const rad = (a) => { const x = ((a / 6.2832 * NB) % NB + NB) % NB, i = Math.floor(x), f = x - i; return R[i] * (1 - f) + R[(i + 1) % NB] * f + (L.visor ? .004 : .005); };
  const cap = makeCap(rad, top - lv + .014, L.cap, L.visor); const holder = new THREE.Group(); holder.position.set(0, lv, cz); holder.rotation.x = L.visor ? .02 : .04; holder.add(cap); g.add(holder); g.updateMatrixWorld(true); hb.attach(holder);
  curlFingers(gl.scene, sx);
  const bones = D.bones.map((n) => gl.scene.getObjectByName(n.replace(/ /g, '_')));
  const tw = []; gl.scene.updateMatrixWorld(true); gl.scene.traverse((o) => { if (o.isSkinnedMesh && o.material === mats.body) tw.push(o); }); const twist = tw.flatMap((o) => addTwist(gl.scene, o));
  g.visible = false; scene.add(g); return { g, bones, twist, sex: sx };
}

// ---------- 클럽 ----------
function makeClub(len, driver) {
  const g = new THREE.Group(), std = (o) => new THREE.MeshPhysicalMaterial(o), add = (geo, m, y = 0) => { const e = new THREE.Mesh(geo, m); e.position.y = y; e.castShadow = true; g.add(e); return e; };
  // 로컬 -Y 가 헤드 방향, 원점 = 두 손 중심
  const sh = len - .16; add(new THREE.CylinderGeometry(.0068, driver ? .0042 : .0047, sh, 16), driver ? std({ color: 0x1b1e24, roughness: .25, clearcoat: 1, metalness: .2 }) : std({ color: 0xd5d8dc, roughness: .18, metalness: 1 }), -(len - sh / 2));
  add(new THREE.CylinderGeometry(.0135, .0095, .27, 20), std({ color: 0x17181a, roughness: .92 }), -.035);
  const h = new THREE.Group(); h.position.y = -len; g.add(h);
  if (driver) {
    const geo = new THREE.SphereGeometry(1, 48, 32), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x > .55) x = .55 + (x - .55) * .18; if (y < 0) y *= .62; const tp = 1 - .28 * Math.max(0, -x) * Math.abs(z); p.setXYZ(i, x * .060, y * .034, z * .062 * tp); } geo.computeVertexNormals();
    const c = new THREE.Mesh(geo, std({ color: 0x0b0c0f, roughness: .16, clearcoat: 1, clearcoatRoughness: .04, metalness: .3 })); c.position.set(-.012, .012, .052); c.castShadow = true; h.add(c);
    const f = new THREE.Mesh(new THREE.CircleGeometry(.03, 32), std({ color: 0x53575e, metalness: .9, roughness: .38 })); f.scale.set(1.55, .82, 1); f.rotation.y = Math.PI / 2; f.position.set(.0249, .013, .052); h.add(f);
    const hz = new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0075, .04, 16), std({ color: 0x0b0c0f, roughness: .3 })); hz.position.set(0, .03, .004); h.add(hz);
  } else {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(.035, -.010, .070, -.002); s.quadraticCurveTo(.083, .018, .075, .050); s.quadraticCurveTo(.06, .056, .01, .024); s.lineTo(-.006, .03); s.lineTo(-.007, .004); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: .007, bevelEnabled: true, bevelSize: .0025, bevelThickness: .003, bevelSegments: 4, curveSegments: 20 });
    const c = new THREE.Mesh(geo, std({ color: 0xcfd3d8, metalness: 1, roughness: .24 })); c.rotation.set(0, -Math.PI / 2, 0); c.rotateX(-.45); c.castShadow = true; h.add(c);
    const hz = new THREE.Mesh(new THREE.CylinderGeometry(.0062, .0068, .055, 16), std({ color: 0xcfd3d8, metalness: 1, roughness: .24 })); hz.position.set(0, .035, 0); h.add(hz);
  }
  g.userData.head = h; g.visible = false; scene.add(g); return g;
}
const ball = new THREE.Mesh(new THREE.SphereGeometry(.02135, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .3, clearcoat: .8 })); ball.castShadow = true; scene.add(ball);
const tee = new THREE.Mesh(new THREE.CylinderGeometry(.0055, .0022, .036, 12), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: .6 })); scene.add(tee);
const TR = 46, trailG = new THREE.BufferGeometry(); trailG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR * 6), 3)); trailG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TR * 8), 4));
{ const I = []; for (let i = 0; i < TR - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trailG.setIndex(I); }
const trail = new THREE.Mesh(trailG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); trail.frustumCulled = false; scene.add(trail);

// ---------- 상태 ----------
const st = { key: 'aaron', model: 'auto', playing: true, speed: .25, t: 0, hold: 0 }; let M = null, act = null, club = null; const clubs = {};
const T = (k) => window.GSMA_LANG.t(k), isDriver = (k) => D[k].club === '드라이버';
const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>' };
{ const k = new URLSearchParams(location.search).get('player'); if (ORDER.includes(k)) st.key = k; }
const mot = {};
function motion(key, sex) { const id = key + sex; if (!mot[id]) { const m = D[key].motion[sex]; mot[id] = { ...m, q: dec(m.q, 32000), root: dec(m.root, 100), club: dec(m.club, 8000) }; } return mot[id]; }
function hudName() { const s = document.createElement('span'); s.className = 'g ' + st.sex; s.textContent = st.sex === 'male' ? 'Male golfer' : 'Female golfer'; $('hudName').replaceChildren(T('names')[st.key] + ' ', s); }
async function select() {
  const own = D[st.key].gender, sex = st.model === 'auto' ? own : st.model, look = sex === own ? st.key : (sex === 'male' ? 'tiger' : 'ryu');
  $('load').hidden = false; if (!actors[look]) actors[look] = await makeActor(look);
  Object.values(actors).forEach((a) => (a.g.visible = false)); act = actors[look]; act.g.visible = true;
  M = motion(st.key, sex); const dr = isDriver(st.key), ck = st.key + sex; Object.values(clubs).forEach((c) => (c.visible = false)); clubs[ck] ||= makeClub(M.L, dr); club = clubs[ck]; club.visible = true;
  tee.visible = dr; tee.position.set(M.ball[0], M.ball[1] - .038, M.ball[2]); $('load').hidden = true;
  document.querySelectorAll('#players button').forEach((b) => b.classList.toggle('on', b.dataset.k === st.key)); document.querySelectorAll('#modelSeg button').forEach((b) => b.classList.toggle('on', b.dataset.model === st.model));
  st.sex = sex; hudName();
  const PN = ['Address', 'Start Sweep', 'Back Alignment', 'Start Shoulder Back', 'Backswing Top', 'Transition', 'DB Alignment', 'Impact', 'Lowest Club Head', 'DF Alignment', 'Start Shoulder Forward', 'Downswing Top', 'Finish'];
  $('phases').replaceChildren(...M.tp.map((t, i) => { const b = document.createElement('button'), e = document.createElement('b'); e.textContent = 'P' + (i + 1); b.append(e, ' ' + PN[i]); b.dataset.t = t; b.onclick = () => { play(false); st.t = t - M.t0; }; return b; })); st.names = PN;
  $('scrub').max = (M.n - 1) / M.hz;
}
const playLabel = () => { $('play').innerHTML = (st.playing ? ICON.pause : ICON.play) + '<span></span>'; $('play').lastChild.textContent = T(st.playing ? 'pause' : 'play'); };
const play = (v) => { st.playing = v; playLabel(); };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vy = new THREE.Vector3(), vx = new THREE.Vector3(), vz = new THREE.Vector3(), mm = new THREE.Matrix4();
const l3 = (a, i, j, f, o, k, w) => o.set(a[i * w + k] + (a[j * w + k] - a[i * w + k]) * f, a[i * w + k + 1] + (a[j * w + k + 1] - a[i * w + k + 1]) * f, a[i * w + k + 2] + (a[j * w + k + 2] - a[i * w + k + 2]) * f);
function clubAt(t, G, V, F) { const x = THREE.MathUtils.clamp(t * M.hz, 0, M.n - 1), i = Math.floor(x), j = Math.min(M.n - 1, i + 1), f = x - i; l3(M.club, i, j, f, G, 0, 9); l3(M.club, i, j, f, V, 3, 9); V.normalize(); if (F) l3(M.club, i, j, f, F, 6, 9); }
function pose(t) {
  const x = THREE.MathUtils.clamp(t * M.hz, 0, M.n - 1), i = Math.floor(x), j = Math.min(M.n - 1, i + 1), f = x - i, nb = act.bones.length;
  for (let b = 0; b < nb; b++) { qa.fromArray(M.q, (i * nb + b) * 4); qb.fromArray(M.q, (j * nb + b) * 4); act.bones[b].quaternion.slerpQuaternions(qa, qb, f).normalize(); }
  l3(M.root, i, j, f, act.bones[0].position, 0, 3); poseTwist(act.twist);
  clubAt(t, va, vb); club.position.copy(va); vy.copy(vb).negate();
  // 페이스 방향: 왼손 그립에서 계산된 값
  const ga = new THREE.Vector3(), gb = new THREE.Vector3(), h0 = new THREE.Vector3(), h1 = new THREE.Vector3(), abs = t + M.t0, ti = M.tp[7];
  clubAt(t, va, vb, vx); vx.addScaledVector(vy, -vx.dot(vy)).normalize(); vz.crossVectors(vx, vy); mm.makeBasis(vx, vy, vz); club.quaternion.setFromRotationMatrix(mm);
  clubAt(-M.t0, ga, gb); club.userData.head.rotation.x = -Math.acos(Math.min(1, -gb.y)); // 라이각: 어드레스에서 솔이 지면과 평행
  const dt = abs - ti; if (dt < 0) { ball.visible = true; ball.position.fromArray(M.ball); } else { ball.visible = dt < .35; ball.position.set(M.ball[0] + 62 * dt, M.ball[1] + 13 * dt, M.ball[2]); } tee.visible = isDriver(st.key);
  // 궤적 리본
  trail.visible = $('optTrail').checked && abs > M.tp[0]; if (trail.visible) { const P = trailG.attributes.position, C = trailG.attributes.color; for (let k = 0; k < TR; k++) { const tt = Math.max(t - k / TR * .22, M.tp[0] - M.t0); clubAt(tt, ga, gb); h0.copy(ga).addScaledVector(gb, M.L); h1.copy(ga).addScaledVector(gb, M.L - .035); P.setXYZ(k * 2, h0.x, h0.y, h0.z); P.setXYZ(k * 2 + 1, h1.x, h1.y, h1.z); const al = .5 * (1 - k / TR) ** 1.5; C.setXYZW(k * 2, 1, 1, 1, al); C.setXYZW(k * 2 + 1, 1, 1, 1, al * .5); } P.needsUpdate = C.needsUpdate = true; }
  let pi = 0; M.tp.forEach((v, k) => { if (abs >= v - .002) pi = k; }); $('hudPhase').textContent = `P${pi + 1} ${st.names[pi]}`; [...$('phases').children].forEach((b, k) => b.classList.toggle('on', k === pi));
  $('scrub').value = t; $('frameInfo').textContent = T('time').replace('{t}', (abs >= 0 ? '+' : '') + abs.toFixed(2));
}
const VIEWS = { front: [0, 1.15, 6.6], dtl: [-6.6, 1.25, .45], side: [6.6, 1.25, .35], back: [0, 1.2, -6.6], top: [0.01, 8.2, .6], face: [1.3, 1.5, 2.6] }; let fly = null;
function view(n, now) { const p = new THREE.Vector3(...VIEWS[n]), tg = new THREE.Vector3(0, n === 'face' ? 1.35 : .98, n === 'top' ? .25 : .15); const asp = cam.aspect; if (asp < 1.05) p.sub(tg).multiplyScalar(Math.min(1.55, 1.15 / asp)).add(tg); if (now) { cam.position.copy(p); ctl.target.copy(tg); ctl.update(); } else fly = { p0: cam.position.clone(), t0: ctl.target.clone(), p, tg, u: 0 }; document.querySelectorAll('.views button').forEach((b) => b.classList.toggle('on', b.dataset.view === n)); }
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio()))) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); return true; } }
let last = 0; function tick(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; resize();
  if (M) { if (st.playing) { const end = (M.n - 1) / M.hz; if (st.t >= end) { st.hold += dt; if (st.hold > .8) { st.t = 0; st.hold = 0; } } else st.t = Math.min(end, st.t + dt * st.speed); } pose(st.t); }
  if (fly) { fly.u = Math.min(1, fly.u + dt / .8); const e = 1 - (1 - fly.u) ** 3, a = fly.p0.clone().sub(fly.t0), b = fly.p.clone().sub(fly.tg), sa = new THREE.Spherical().setFromVector3(a), sb = new THREE.Spherical().setFromVector3(b); let d = sb.theta - sa.theta; d = Math.atan2(Math.sin(d), Math.cos(d)); sa.set(sa.radius + (sb.radius - sa.radius) * e, sa.phi + (sb.phi - sa.phi) * e, sa.theta + d * e); ctl.target.lerpVectors(fly.t0, fly.tg, e); cam.position.setFromSpherical(sa).add(ctl.target); if (fly.u >= 1) fly = null; }
  ctl.autoRotate = $('optRotate').checked; ctl.autoRotateSpeed = 2.2; ctl.update(); if (cam.position.y < .12) cam.position.y = .12; renderer.render(scene, cam); requestAnimationFrame(tick);
}
// ---------- UI ----------
function playerList() {
  $('players').replaceChildren(...ORDER.map((k) => {
    const b = document.createElement('button'), d = D[k], s = document.createElement('span'), m = document.createElement('small'), g = document.createElement('span');
    b.dataset.k = k; b.classList.toggle('on', k === st.key); s.textContent = T('names')[k];
    m.textContent = `${T(isDriver(k) ? 'driver' : 'iron')} · ${T('tempo')} ${d.tempo}:1` + (d.k > 1.5 ? ` · ${T('slow').replace('{k}', d.k)}` : ''); s.append(m);
    g.className = 'g ' + d.gender; g.textContent = d.gender === 'male' ? 'Male' : 'Female'; b.append(s, g); b.onclick = () => pick(k); return b;
  }));
}
function pick(k) { st.key = k; st.model = 'auto'; st.t = 0; select(); }
// 언어 전환: viewer3d/lang.js 의 문구를 화면에 적용
function applyLang() { window.GSMA_LANG.apply(); playerList(); playLabel(); if (M) hudName(); }
addEventListener('message', (e) => { const m = e.data || {}; if (m.gsmaLang) { window.GSMA_LANG.set(m.gsmaLang); applyLang(); } if (ORDER.includes(m.gsmaPlayer)) pick(m.gsmaPlayer); });
document.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => { window.GSMA_LANG.set(b.dataset.lang); applyLang(); }));
applyLang();
document.querySelectorAll('#modelSeg button').forEach((b) => (b.onclick = () => { st.model = b.dataset.model; select(); }));
document.querySelectorAll('#speedSeg button').forEach((b) => (b.onclick = () => { st.speed = +b.dataset.speed; document.querySelectorAll('#speedSeg button').forEach((x) => x.classList.toggle('on', x === b)); }));
document.querySelectorAll('.views button').forEach((b) => (b.onclick = () => view(b.dataset.view)));
$('play').onclick = () => play(!st.playing); $('scrub').oninput = (e) => { play(false); st.t = +e.target.value; };
ctl.addEventListener('start', () => { fly = null; document.querySelectorAll('.views button').forEach((b) => b.classList.remove('on')); }); canvas.addEventListener('dblclick', () => view('front'));
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return; if (e.code === 'Space') { e.preventDefault(); play(!st.playing); } if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { play(false); st.t = THREE.MathUtils.clamp(st.t + (e.code === 'ArrowRight' ? 1 : -1) / 60, 0, (M.n - 1) / M.hz); } });
(async () => { resize(); await buildWorld(); await select(); view('front', true); requestAnimationFrame(tick); window.GSMA3D = { st, view, select, play, pose, cam, ctl, renderer, scene, get M() { return M; }, render: () => { ctl.update(); renderer.render(scene, cam); } }; })().catch((e) => { $('load').hidden = false; $('load').textContent = T('fail') + ' ' + e.message; console.error(e); });

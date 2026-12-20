/* GSMA 3D 스윙 뷰어 – 1단계 프로토타입
 * 데이터: swings.js (window.SWING3D) – 선수별 프레임 x 27점(25관절 + 그립 + 클럽헤드) 좌표(mm), Three.js 좌표계(Y 위, Z 정면 카메라 쪽)
 * 인물: 관절 위치에 원기둥·구를 맞춘 툰 셰이딩 일러스트 모델 (Male / Female 스타일) */
(function () {
  "use strict";
  const D = window.SWING3D;
  const ORDER = ["aaron", "tiger", "ryu", "korda"];
  // 관절 인덱스 (export3d.py KEEP 순서)
  const J = { nose: 0, lEye: 1, rEye: 2, lEar: 3, rEar: 4, lSh: 5, rSh: 6, lEl: 7, rEl: 8, lWr: 9, rWr: 10,
    lPinky: 11, rPinky: 12, lIdx: 13, rIdx: 14, lHip: 15, rHip: 16, lKn: 17, rKn: 18, lAn: 19, rAn: 20,
    lHeel: 21, rHeel: 22, lToe: 23, rToe: 24, grip: 25, head: 26 };
  const NJ = 27;

  // ---------- 렌더러 / 장면 ----------
  const canvas = document.getElementById("cv");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef3f8);
  scene.fog = new THREE.Fog(0xeef3f8, 9, 22);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c7b0, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2.5, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // 바닥 (잔디 톤 원판 + 옅은 격자)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(7, 64),
    new THREE.MeshToonMaterial({ color: 0xcfe3c6 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grid = new THREE.GridHelper(8, 16, 0x9fb79a, 0xb9ceb2);
  grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = 0.45; scene.add(grid);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), new THREE.MeshToonMaterial({ color: 0x8dbf7a }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.003, 0.05); mat.receiveShadow = true; scene.add(mat);
  // 타깃 방향 표시
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0.9, 0.01, 0.75), 0.6, 0x2563eb, 0.12, 0.07);
  scene.add(arrow);

  // ---------- 재질 ----------
  const grad = (() => {
    const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
    const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  })();
  const toon = (c, side) => new THREE.MeshToonMaterial({ color: c, gradientMap: grad, side: side || THREE.FrontSide });
  const OUT = new THREE.MeshBasicMaterial({ color: 0x1f2a37, side: THREE.BackSide });
  const OL = 0.0065; // 외곽선 두께 (m)

  // ---------- 부품 ----------
  // 모든 부품: Group(matrixAutoUpdate=false) 안에 채움 메쉬 + 외곽선(뒷면) 메쉬
  function part(geo, material, olScale) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    const m = new THREE.Mesh(geo, material); m.castShadow = true; g.add(m);
    if (olScale) { const o = new THREE.Mesh(geo, OUT); o.scale.copy(olScale); g.add(o); }
    return g;
  }
  function cyl(r1, r2, material, open) {      // 단위 길이 원기둥 (Y축, 중심 원점)
    const geo = new THREE.CylinderGeometry(r1, r2, 1, 18, 1, !!open);
    const k = (Math.max(r1, r2) + OL) / Math.max(r1, r2);
    return part(geo, material, open ? null : new THREE.Vector3(k, 1.0, k));
  }
  function ball(r, material, ol) {
    const k = (r + (ol === undefined ? OL : ol)) / r;
    return part(new THREE.SphereGeometry(r, 20, 14), material, ol === 0 ? null : new THREE.Vector3(k, k, k));
  }
  const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _M = new THREE.Vector3(), _R = new THREE.Vector3(0, 0, 1);
  function placeSeg(g, a, b, extA, extB) {   // a→b 선분에 원기둥 맞추기 (extA/extB: 양 끝 연장 m)
    _Y.subVectors(b, a); let len = _Y.length(); if (len < 1e-6) { g.visible = false; return; }
    _Y.divideScalar(len);
    const ea = extA || 0, eb = extB || 0;
    _M.copy(a).addScaledVector(_Y, (len + eb - ea) / 2);
    len += ea + eb;
    _R.set(0, 0, 1); if (Math.abs(_Y.z) > 0.9) _R.set(1, 0, 0);
    _X.crossVectors(_Y, _R).normalize(); _Z.crossVectors(_X, _Y);
    g.matrix.makeBasis(_X, _Y.multiplyScalar(len), _Z).setPosition(_M);
    g.matrixWorldNeedsUpdate = true; g.visible = true;
  }
  function placeBasis(g, center, X, Y, Z, sx, sy, sz) {
    g.matrix.makeBasis(_X.copy(X).multiplyScalar(sx), _Y.copy(Y).multiplyScalar(sy), _Z.copy(Z).multiplyScalar(sz)).setPosition(center);
    g.matrixWorldNeedsUpdate = true;
  }
  function placeAt(g, p) { g.matrix.makeTranslation(p.x, p.y, p.z); g.matrixWorldNeedsUpdate = true; }

  // ---------- 인물 스타일 ----------
  const STYLES = {
    male: { skin: 0xe9b48f, top: 0xe2482f, sleeve: "short", bottom: 0x232a3a, skirt: false, shoe: 0x1c2230,
      hair: 0x2b211b, hat: false, pony: false, build: 1.0, glove: 0xf4f4f4 },
    female: { skin: 0xf4c9ab, top: 0xd6dfb4, sleeve: "long", bottom: 0xf1d2bd, skirt: 0x9fd2b0, shoe: 0xe9ecef,
      hair: 0x3a2a22, hat: 0xf4f4f6, pony: true, build: 0.88, glove: 0x9aa0a8 },
  };

  class Golfer {
    constructor(st) {
      this.st = st; const b = st.build; const G = this.root = new THREE.Group(); scene.add(G);
      const skin = toon(st.skin), top = toon(st.top), bottom = toon(st.bottom), shoe = toon(st.shoe), hair = toon(st.hair);
      const add = (p) => (G.add(p), p);
      // 몸통: 가슴(어깨 축 기준) + 골반(엉덩이 축 기준) 두 덩어리 → X-Factor(어깨·골반 꼬임)가 보임
      this.chest = add(part(new THREE.CylinderGeometry(1, 0.78, 1, 22), top, new THREE.Vector3(1.06, 1.0, 1.08)));
      this.pelvis = add(part(new THREE.CylinderGeometry(0.86, 1, 1, 22), st.skirt ? top : bottom, new THREE.Vector3(1.06, 1.0, 1.08)));
      this.neck = add(cyl(0.045 * b, 0.05 * b, skin));
      this.head = add(new THREE.Group()); this.head.matrixAutoUpdate = false;
      const hr = 0.1 * (st.hat ? 0.95 : 1);
      const hm = ball(hr, skin); hm.matrixAutoUpdate = true; this.head.add(hm);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.07, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
      cap.rotation.x = -0.45; cap.position.y = 0.006; cap.castShadow = true; this.head.add(cap);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), skin); nose.position.set(0, -0.01, hr * 0.98); this.head.add(nose);
      if (st.hat) {
        const hatM = toon(st.hat, THREE.DoubleSide);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 1.55, hr * 1.55, 0.01, 26, 1, false, -Math.PI / 2, Math.PI), hatM);
        brim.position.set(0, 0.035, 0.025); brim.rotation.x = 0.12; brim.castShadow = true; this.head.add(brim);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.12, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), hatM);
        crown.position.y = 0.006; crown.rotation.x = -0.12; crown.castShadow = true; this.head.add(crown);
      }
      if (st.pony) {
        const pony = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.2, 6, 12), hair);
        pony.position.set(0, -0.08, -hr * 1.05); pony.rotation.x = 0.25; pony.castShadow = true; this.head.add(pony);
      }
      // 팔
      const armTop = st.sleeve === "long" ? top : skin;
      this.uArm = [add(cyl(0.047 * b, 0.04 * b, armTop)), add(cyl(0.047 * b, 0.04 * b, armTop))];
      this.sleeve = st.sleeve === "short" ? [add(cyl(0.058 * b, 0.052 * b, top)), add(cyl(0.058 * b, 0.052 * b, top))] : null;
      this.fArm = [add(cyl(0.038 * b, 0.031 * b, armTop)), add(cyl(0.038 * b, 0.031 * b, armTop))];
      this.elbow = [add(ball(0.04 * b, armTop)), add(ball(0.04 * b, armTop))];
      this.delt = [add(ball(0.062 * b, top)), add(ball(0.062 * b, top))];
      this.hand = [add(ball(0.043 * b, toon(st.glove))), add(ball(0.041 * b, skin))];   // 왼손 장갑
      // 다리
      const thighM = st.skirt ? skin : bottom;
      this.thigh = [add(cyl(0.078 * b, 0.058 * b, thighM)), add(cyl(0.078 * b, 0.058 * b, thighM))];
      this.shin = [add(cyl(0.055 * b, 0.04 * b, thighM)), add(cyl(0.055 * b, 0.04 * b, thighM))];
      this.knee = [add(ball(0.057 * b, thighM)), add(ball(0.057 * b, thighM))];
      this.hipJ = [add(ball(0.066 * b, st.skirt ? skin : bottom)), add(ball(0.066 * b, st.skirt ? skin : bottom))];
      this.foot = [add(part(new THREE.BoxGeometry(1, 1, 1), shoe, new THREE.Vector3(1.12, 1.15, 1.06))),
        add(part(new THREE.BoxGeometry(1, 1, 1), shoe, new THREE.Vector3(1.12, 1.15, 1.06)))];
      this.ankle = [add(ball(0.042 * b, shoe)), add(ball(0.042 * b, shoe))];
      if (st.skirt) {
        this.skirt = add(part(new THREE.CylinderGeometry(0.85, 1.35, 1, 24, 1, true), toon(st.skirt, THREE.DoubleSide), null));
        const hem = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.025, 6, 32), OUT);
        hem.rotation.x = Math.PI / 2; hem.position.y = -0.5; this.skirt.add(hem);
      }
      this.b = b;
      this.v = Array.from({ length: NJ }, () => new THREE.Vector3());
    }
    update(P, hands) {   // P: Vector3[NJ], hands: [왼손, 오른손] 그립 위 위치
      const v = (i) => P[i], b = this.b;
      const midSh = _a.addVectors(v(J.lSh), v(J.rSh)).multiplyScalar(0.5);
      const midHip = _b.addVectors(v(J.lHip), v(J.rHip)).multiplyScalar(0.5);
      // 가슴 기준축
      const up = _c.subVectors(midSh, midHip); const spine = up.length(); up.divideScalar(spine);
      const xs = _d.subVectors(v(J.lSh), v(J.rSh)); const shW = xs.length();
      xs.addScaledVector(up, -xs.dot(up)).normalize(); const zs = _e.crossVectors(xs, up);
      const waist = _f.copy(midHip).addScaledVector(up, spine * 0.42);
      const chestTop = _g.copy(midSh).addScaledVector(up, -0.035);
      const chestC = _h.addVectors(waist, chestTop).multiplyScalar(0.5);
      placeBasis(this.chest, chestC, xs, up, zs, shW * 0.5 * 0.86, chestTop.distanceTo(waist), 0.12 * b);
      // 골반 기준축
      const xh = _i.subVectors(v(J.lHip), v(J.rHip)); const hipW = xh.length();
      xh.addScaledVector(up, -xh.dot(up)).normalize(); const zh = _j.crossVectors(xh, up);
      const pBot = _k.copy(midHip).addScaledVector(up, -0.07);
      const pc = _l.addVectors(pBot, waist).multiplyScalar(0.5);
      placeBasis(this.pelvis, pc, xh, up, zh, hipW * 0.5 * 1.3, waist.distanceTo(pBot) + 0.02, 0.115 * b);
      if (this.skirt) {
        const sTop = _m.copy(midHip).addScaledVector(up, 0.07);
        const hang = _n.set(0, -1, 0).lerp(_o.copy(up).negate(), 0.5).normalize();
        const sc = _p.copy(sTop).addScaledVector(hang, 0.15);
        const sx = _q.copy(xh).addScaledVector(hang, -xh.dot(hang)).normalize(); const sz = _r.crossVectors(sx, _s.copy(hang).negate());
        placeBasis(this.skirt, sc, sx, _s, sz, hipW * 0.5 * 1.4, 0.3, 0.13 * b * 1.25);
      }
      // 머리
      const earM = _m.addVectors(v(J.lEar), v(J.rEar)).multiplyScalar(0.5);
      const hx = _n.subVectors(v(J.lEar), v(J.rEar)).normalize();
      const fw = _o.subVectors(v(J.nose), earM); fw.addScaledVector(hx, -fw.dot(hx)).normalize();
      const hy = _p.crossVectors(fw, hx).normalize();
      const hc = _q.copy(earM).addScaledVector(hy, 0.02).addScaledVector(fw, -0.005);
      placeBasis(this.head, hc, hx, hy, fw, 1, 1, 1);
      const neckTop = _r.copy(hc).addScaledVector(hy, -0.07).addScaledVector(fw, -0.02);
      placeSeg(this.neck, midSh, neckTop);
      // 팔·다리 (0 = 왼쪽, 1 = 오른쪽)
      const S = [J.lSh, J.rSh], E = [J.lEl, J.rEl], W = [J.lWr, J.rWr], I = [J.lIdx, J.rIdx];
      const H = [J.lHip, J.rHip], K = [J.lKn, J.rKn], A = [J.lAn, J.rAn], He = [J.lHeel, J.rHeel], T = [J.lToe, J.rToe];
      for (let s = 0; s < 2; s++) {
        placeSeg(this.uArm[s], v(S[s]), v(E[s]));
        if (this.sleeve) placeSeg(this.sleeve[s], v(S[s]), _t.lerpVectors(v(S[s]), v(E[s]), 0.5));
        placeSeg(this.fArm[s], v(E[s]), hands[s], 0, -0.03);
        placeAt(this.elbow[s], v(E[s])); placeAt(this.delt[s], _t.lerpVectors(v(S[s]), midSh, 0.08));
        placeAt(this.hand[s], hands[s]);
        placeSeg(this.thigh[s], v(H[s]), v(K[s]), this.skirt ? -0.02 : 0.04, 0);
        placeSeg(this.shin[s], v(K[s]), v(A[s]));
        placeAt(this.knee[s], v(K[s])); placeAt(this.hipJ[s], v(H[s])); this.hipJ[s].visible = !this.skirt; placeAt(this.ankle[s], v(A[s]));
        // 신발: 뒤꿈치 → 발끝 상자
        const fy = _u.subVectors(v(T[s]), v(He[s])); const fl = fy.length(); fy.divideScalar(fl || 1);
        const fx = _w.set(0, 1, 0).cross(fy).normalize(); const fz = _x.crossVectors(fy, fx);
        const fc = _y.addVectors(v(T[s]), v(He[s])).multiplyScalar(0.5).addScaledVector(fz, 0.0);
        placeBasis(this.foot[s], fc, fx, fz, fy, 0.09 * b, 0.065, fl + 0.06);
      }
    }
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(),
    _f = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3(), _i = new THREE.Vector3(), _j = new THREE.Vector3(),
    _k = new THREE.Vector3(), _l = new THREE.Vector3(), _m = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(),
    _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Vector3(),
    _u = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();

  const golfers = { male: new Golfer(STYLES.male), female: new Golfer(STYLES.female) };

  // ---------- 클럽 ----------
  const club = new THREE.Group(); scene.add(club);
  const shaft = cyl(0.0055, 0.004, toon(0xb9c0c8)); club.add(shaft);
  const gripM = cyl(0.012, 0.01, toon(0x22262c)); club.add(gripM);
  const chead = part(new THREE.BoxGeometry(1, 1, 1), toon(0x3b4250), new THREE.Vector3(1.08, 1.12, 1.12)); club.add(chead);
  const golfBall = ball(0.0214, toon(0xffffff), 0.003); scene.add(golfBall);

  // ---------- 궤적 / 스켈레톤 ----------
  const MAXN = 2000;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAXN * 3), 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf08c00, transparent: true, opacity: 0.85 }));
  trail.frustumCulled = false; scene.add(trail);
  const BONES = [[J.lSh, J.rSh], [J.lHip, J.rHip], [J.lSh, J.lHip], [J.rSh, J.rHip], [J.lSh, J.lEl], [J.lEl, J.lWr], [J.rSh, J.rEl], [J.rEl, J.rWr],
    [J.lHip, J.lKn], [J.lKn, J.lAn], [J.rHip, J.rKn], [J.rKn, J.rAn], [J.lAn, J.lToe], [J.rAn, J.rToe], [J.lEar, J.rEar], [J.grip, J.head]];
  const skelGeo = new THREE.BufferGeometry();
  skelGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BONES.length * 6), 3));
  const skel = new THREE.LineSegments(skelGeo, new THREE.LineBasicMaterial({ color: 0x1d4ed8, depthTest: false, transparent: true }));
  skel.renderOrder = 10; skel.frustumCulled = false; skel.visible = false; scene.add(skel);
  const jointPts = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(NJ * 3), 3)),
    new THREE.PointsMaterial({ color: 0xdc2626, size: 7, sizeAttenuation: false, depthTest: false }));
  jointPts.renderOrder = 11; jointPts.frustumCulled = false; jointPts.visible = false; scene.add(jointPts);

  // ---------- 카메라 조작 (드래그 회전 / 휠 확대 / 오른쪽 드래그 이동) ----------
  const orbit = { theta: 0, phi: 1.4, r: 6.2, target: new THREE.Vector3(0, 0.95, 0) };
  const VIEWS = { front: [0, 1.4, 6.2], dtl: [-Math.PI / 2, 1.4, 6.2], side: [Math.PI / 2, 1.4, 6.2], top: [0.0001, 0.1, 6.8] };
  let anim = null;
  function applyCam() {
    const { theta, phi, r, target } = orbit;
    camera.position.set(target.x + r * Math.sin(phi) * Math.sin(theta), target.y + r * Math.cos(phi), target.z + r * Math.sin(phi) * Math.cos(theta));
    camera.lookAt(target);
  }
  function setView(name) {
    const [t, p, r] = VIEWS[name];
    let dt = t - orbit.theta; dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    anim = { from: [orbit.theta, orbit.phi, orbit.r, orbit.target.clone()], to: [orbit.theta + dt, p, r, new THREE.Vector3(0, 0.95, 0)], t: 0 };
    document.querySelectorAll(".views button").forEach((b) => b.classList.toggle("on", b.dataset.view === name));
  }
  let drag = null; const pointers = new Map();
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey || e.button === 1 };
    canvas.classList.add("drag"); anim = null; markViewCustom();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || !pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    if (pointers.size === 2) {        // 두 손가락: 확대/축소
      const pts = [...pointers.values()]; const d0 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const q = [...pointers.values()]; const d1 = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y);
      if (d0 > 0) orbit.r = THREE.MathUtils.clamp(orbit.r * d0 / d1, 1.2, 14);
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y; pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.pan) {
      const k = orbit.r * 0.0016;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), upv = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      orbit.target.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k);
    } else {
      orbit.theta -= dx * 0.008;
      orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 0.008, 0.08, Math.PI - 0.15);
    }
  });
  const endDrag = (e) => { pointers.delete(e.pointerId); if (pointers.size === 0) { drag = null; canvas.classList.remove("drag"); } };
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.r = THREE.MathUtils.clamp(orbit.r * Math.exp(e.deltaY * 0.0012), 1.2, 14); anim = null; }, { passive: false });
  canvas.addEventListener("dblclick", () => setView("front"));
  function markViewCustom() { document.querySelectorAll(".views button").forEach((b) => b.classList.remove("on")); }
  document.querySelectorAll(".views button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));

  // ---------- 데이터 / 재생 상태 ----------
  const state = { key: ORDER[0], model: "auto", playing: true, speed: 0.25, t: 0, hold: 0, rotate: false };
  let cur = null;   // { d, pos(Float32Array m), n }
  function load(key) {
    const d = D[key]; const n = d.n; const pos = new Float32Array(d.pos.length);
    for (let i = 0; i < pos.length; i++) pos[i] = d.pos[i] / 1000;
    // 공 위치: 어드레스(P1) 클럽헤드 아래 바닥
    const p1 = d.phases[1].f; const h = (p1 * NJ + J.head) * 3;
    cur = { d, pos, n, ballPos: new THREE.Vector3(pos[h], 0.0214, pos[h + 2]) };
    state.key = key; state.t = 0; state.hold = 0;
    document.querySelectorAll(".players button").forEach((b) => b.classList.toggle("on", b.dataset.key === key));
    buildPhaseButtons();
    applyModel();
    const g = d.gender === "male" ? "Male" : "Female";
    document.getElementById("hudName").innerHTML = "";
    const nm = document.getElementById("hudName"); nm.textContent = d.name;
    const badge = document.createElement("span"); badge.className = "g " + d.gender; badge.textContent = g + " golfer"; nm.appendChild(badge);
    document.getElementById("ver").textContent = d.version;
    const sc = document.getElementById("scrub"); sc.max = String(n - 1);
  }
  function applyModel() {
    const g = state.model === "auto" ? cur.d.gender : state.model;
    const showBody = document.getElementById("optBody").checked;
    golfers.male.root.visible = showBody && g === "male";
    golfers.female.root.visible = showBody && g === "female";
  }
  function buildPhaseButtons() {
    const box = document.getElementById("phases"); box.innerHTML = "";
    cur.d.phases.forEach((p) => {
      const b = document.createElement("button"); b.dataset.f = p.f;
      const s = document.createElement("b"); s.textContent = p.id; b.appendChild(s); b.appendChild(document.createTextNode(p.name));
      b.addEventListener("click", () => { state.t = p.f; setPlaying(false); });
      box.appendChild(b);
    });
  }
  function setPlaying(on) {
    state.playing = on; document.getElementById("play").textContent = on ? "⏸ 일시정지" : "▶ 재생";
  }

  // 선수 버튼
  const pbox = document.getElementById("players");
  ORDER.filter((k) => D[k]).forEach((k) => {
    const d = D[k]; const b = document.createElement("button"); b.dataset.key = k;
    const left = document.createElement("span"); left.textContent = d.name;
    const sm = document.createElement("small"); sm.textContent = `${d.club} · 템포 ${d.tempo}:1` + (d.k > 1.2 ? ` · 슬로모션 영상 ×${d.k}` : ""); left.appendChild(sm);
    const g = document.createElement("span"); g.className = "g " + d.gender; g.textContent = d.gender === "male" ? "Male" : "Female";
    b.appendChild(left); b.appendChild(g); b.addEventListener("click", () => load(k)); pbox.appendChild(b);
  });
  document.querySelectorAll("#modelSeg button").forEach((b) => b.addEventListener("click", () => {
    state.model = b.dataset.model; document.querySelectorAll("#modelSeg button").forEach((x) => x.classList.toggle("on", x === b)); applyModel();
  }));
  document.querySelectorAll("#speedSeg button").forEach((b) => b.addEventListener("click", () => {
    state.speed = parseFloat(b.dataset.speed); document.querySelectorAll("#speedSeg button").forEach((x) => x.classList.toggle("on", x === b));
  }));
  document.getElementById("play").addEventListener("click", () => setPlaying(!state.playing));
  document.getElementById("scrub").addEventListener("input", (e) => { state.t = parseFloat(e.target.value); setPlaying(false); });
  document.getElementById("optSkel").addEventListener("change", (e) => { skel.visible = jointPts.visible = e.target.checked; });
  document.getElementById("optTrail").addEventListener("change", (e) => { trail.visible = e.target.checked; });
  document.getElementById("optBody").addEventListener("change", applyModel);
  document.getElementById("optRotate").addEventListener("change", (e) => { state.rotate = e.target.checked; });
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" && e.target.type !== "checkbox") return;
    if (e.code === "Space") { e.preventDefault(); setPlaying(!state.playing); }
    if (e.code === "ArrowRight") { state.t = Math.min(cur.n - 1, Math.floor(state.t) + 1); setPlaying(false); }
    if (e.code === "ArrowLeft") { state.t = Math.max(0, Math.ceil(state.t) - 1); setPlaying(false); }
  });

  // ---------- 프레임 갱신 ----------
  const P = Array.from({ length: NJ }, () => new THREE.Vector3());
  function framePose(t) {
    const n = cur.n, pos = cur.pos;
    const i0 = Math.max(0, Math.min(n - 1, Math.floor(t))), i1 = Math.min(n - 1, i0 + 1), f = t - i0;
    for (let j = 0; j < NJ; j++) {
      const a = (i0 * NJ + j) * 3, b = (i1 * NJ + j) * 3;
      P[j].set(pos[a] + (pos[b] - pos[a]) * f, pos[a + 1] + (pos[b + 1] - pos[a + 1]) * f, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * f);
    }
  }
  const HANDS = [new THREE.Vector3(), new THREE.Vector3()];
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpD = new THREE.Vector3();
  function updateScene() {
    const t = state.t; framePose(t);
    const g = state.model === "auto" ? cur.d.gender : state.model;
    // 클럽: 그립 끝(손 위로 9cm) → 헤드. 두 손은 그립 위에 겹쳐 쥔 위치(왼손 위, 오른손 아래)
    tmpD.subVectors(P[J.head], P[J.grip]).normalize();
    HANDS[0].copy(P[J.grip]).addScaledVector(tmpD, -0.04); HANDS[1].copy(P[J.grip]).addScaledVector(tmpD, 0.05);
    golfers[g].update(P, HANDS);
    const butt = tmpA.copy(P[J.grip]).addScaledVector(tmpD, -0.09);
    placeSeg(shaft, butt, P[J.head]);
    placeSeg(gripM, butt, tmpB.copy(P[J.grip]).addScaledVector(tmpD, 0.17));
    const hx = new THREE.Vector3().crossVectors(tmpD, new THREE.Vector3(0, 0, 1));
    if (hx.lengthSq() < 1e-4) hx.set(1, 0, 0); hx.normalize();
    const hz = new THREE.Vector3().crossVectors(hx, tmpD).normalize();
    const big = cur.d.club === "드라이버";
    const hc = tmpB.copy(P[J.head]).addScaledVector(hx, big ? -0.035 : -0.03).addScaledVector(tmpD, -0.012);
    placeBasis(chead, hc, hx, tmpD, hz, big ? 0.11 : 0.08, big ? 0.05 : 0.035, big ? 0.1 : 0.022);
    placeAt(golfBall, cur.ballPos);
    golfBall.visible = t < cur.d.phases[8].f; // 임팩트 이후 공은 날아감
    // 궤적 (P1 이후 클럽헤드)
    const p1 = cur.d.phases[1].f, i = Math.floor(t);
    const arr = trailGeo.attributes.position.array; let c = 0;
    for (let k = p1; k <= i && c < MAXN; k++, c++) { const a = (k * NJ + J.head) * 3; arr[c * 3] = cur.pos[a]; arr[c * 3 + 1] = cur.pos[a + 1]; arr[c * 3 + 2] = cur.pos[a + 2]; }
    if (c > 0) { arr[c * 3] = P[J.head].x; arr[c * 3 + 1] = P[J.head].y; arr[c * 3 + 2] = P[J.head].z; c++; }
    trailGeo.setDrawRange(0, c); trailGeo.attributes.position.needsUpdate = true;
    if (skel.visible) {
      const s = skelGeo.attributes.position.array;
      BONES.forEach(([a, b], k) => { s.set([P[a].x, P[a].y, P[a].z, P[b].x, P[b].y, P[b].z], k * 6); });
      skelGeo.attributes.position.needsUpdate = true;
      const jp = jointPts.geometry.attributes.position.array; P.forEach((p, k) => jp.set([p.x, p.y, p.z], k * 3));
      jointPts.geometry.attributes.position.needsUpdate = true;
    }
    // UI
    let ph = cur.d.phases[0];
    cur.d.phases.forEach((p) => { if (p.f <= t + 0.01 && p.id !== "P0") ph = p; });
    if (t < cur.d.phases[1].f) ph = cur.d.phases[0].f <= t ? cur.d.phases[0] : cur.d.phases[1];
    document.getElementById("hudPhase").textContent = `${ph.id} ${ph.name}`;
    document.querySelectorAll("#phases button").forEach((b) => b.classList.toggle("on", +b.dataset.f === ph.f));
    const sc = document.getElementById("scrub"); if (document.activeElement !== sc) sc.value = String(t);
    const realS = (t - p1) / cur.d.playFps;
    document.getElementById("frameInfo").textContent = `프레임 ${Math.round(t) + 1} / ${cur.n} · 어드레스 기준 ${realS >= 0 ? "+" : ""}${realS.toFixed(2)}초(실제 시간)`;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    }
  }
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (state.playing && cur) {
      if (state.hold > 0) { state.hold -= dt; if (state.hold <= 0) state.t = 0; }
      else {
        state.t += dt * cur.d.playFps * state.speed;
        if (state.t >= cur.n - 1) { state.t = cur.n - 1; state.hold = 0.9; }
      }
    }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / 0.6); const e = 1 - Math.pow(1 - anim.t, 3);
      orbit.theta = anim.from[0] + (anim.to[0] - anim.from[0]) * e; orbit.phi = anim.from[1] + (anim.to[1] - anim.from[1]) * e;
      orbit.r = anim.from[2] + (anim.to[2] - anim.from[2]) * e; orbit.target.lerpVectors(anim.from[3], anim.to[3], e);
      if (anim.t >= 1) anim = null;
    }
    if (state.rotate && !drag) orbit.theta += dt * 0.35;
    resize(); applyCam();
    if (cur) updateScene();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  load(ORDER.find((k) => D[k]));
  applyCam();
  requestAnimationFrame(loop);
  window.GSMA3D = { state, orbit, setView, load };   // 디버그·테스트용
})();

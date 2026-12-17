(function () {
  'use strict';
  const D = window.GSMA_DATA;
  const $ = (s) => document.querySelector(s);

  const PHASE_DEF = {
    P0: ['Ideal Address', '스윙 시작 전 가장 안정된 어드레스 프레임'],
    P1: ['Address', '스윙 시작 전 정지 상태'],
    P2: ['Start Sweep', '백스윙 중 샤프트가 지면과 45°'],
    P3: ['Back Alignment (Toe Up)', '백스윙 중 샤프트가 지면과 평행'],
    P4: ['Start Shoulder Back', '왼팔이 지면과 평행'],
    P5: ['Backswing Top', '클럽 헤드가 멈추는 백스윙 정점'],
    P6: ['Transition', '다운스윙 전환, 샤프트가 지면과 135°'],
    P7: ['DB Alignment (Toe Up)', '다운스윙 중 샤프트가 지면과 평행'],
    P8: ['Impact', '볼을 타격하는 순간'],
    P9: ['Lowest Club Head', '임팩트 직후 샤프트가 지면과 45°'],
    P10: ['DF Alignment (Toe Up)', '팔로스루 중 샤프트가 지면과 평행'],
    P11: ['Start Shoulder Forward', '오른팔이 지면과 평행'],
    P12: ['Downswing Top', '팔로스루에서 그립이 가장 높은 지점'],
    P13: ['Finish', '스윙이 끝난 뒤 정지 상태']
  };

  const METRICS = [
    ['ShoulderTilt', '어깨 기울기 (°)'],
    ['ShoulderRotation', '어깨 회전 (°)'],
    ['HipTilt', '골반 기울기 (°)'],
    ['HipRotation', '골반 회전 (°)'],
    ['XFactor', 'X-Factor (°)'],
    ['LeftElbow', '왼 팔꿈치 (°)'],
    ['RightElbow', '오른 팔꿈치 (°)'],
    ['LeftShoulder', '왼 어깨 (°)'],
    ['RightShoulder', '오른 어깨 (°)'],
    ['LeftKnee', '왼 무릎 (°)'],
    ['RightKnee', '오른 무릎 (°)'],
    ['ClubAngle', '클럽 각도 (°)'],
    ['HeadX', '머리 X (%)'],
    ['HeadY', '머리 Y (%)']
  ];

  const LABEL = { aaron: 'Aaron Rai', tiger: 'Tiger Woods', ryu: '류해란', korda: 'Nelly Korda' };
  const state = { player: 'aaron', idx: 8, timer: null };

  const fmt = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v)) ? '–' : Number(v).toFixed(d);
  const signed = (v) => (v === null || v === undefined) ? '–' : (v > 0 ? '+' : '') + v.toFixed(1);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const imgPath = (p, i) => `./img/${p}/P${String(i).padStart(2, '0')}.jpg`;

  /* ---------- summary ---------- */
  function renderSummary() {
    const p = D[state.player];
    const items = [
      ['템포 (백스윙:다운스윙)', p.tempo.toFixed(1) + ' : 1'],
      ['프레임 속도', p.fps + ' fps'],
      ['슬로모션 배율 추정', 'k = ' + p.k],
      ['샤프트 검출률', p.club + '%'],
      ['분석 구간', `프레임 ${p.range[0]}~${p.range[1]}`],
      ['분석 시간', Math.round(p.elapsed) + '초']
    ];
    $('#summary').innerHTML = items.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  }

  /* ---------- phase strip ---------- */
  function renderStrip() {
    const ph = D[state.player].phases;
    $('#phase-strip').innerHTML = ph.map((x, i) =>
      `<button role="tab" data-i="${i}" aria-selected="${i === state.idx}" title="${esc(x.id + ' ' + x.name)}">
        <img src="${imgPath(state.player, i)}" alt="" loading="lazy"><span>${x.id}</span></button>`).join('');
    $('#phase-strip').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { stop(); select(+b.dataset.i); }));
  }

  /* ---------- main viewer ---------- */
  function select(i) {
    const ph = D[state.player].phases;
    state.idx = (i + ph.length) % ph.length;
    const x = ph[state.idx];
    const img = $('#phase-img');
    img.src = imgPath(state.player, state.idx);
    img.alt = `${LABEL[state.player]} ${x.id} ${x.name} 오버레이 이미지`;
        $('#phase-cap').textContent = `${LABEL[state.player]} · ${x.id} ${x.name} · 프레임 ${fmt(x.Frame, 0)} · ${fmt(x['Timestamp(s)'], 2)}초`;
    $('#phase-title').textContent = `${x.id} ${x.name}`;
    $('#phase-rule').innerHTML = `<b>정의</b> ${esc(PHASE_DEF[x.id][1])}<br><b>판정 방법</b> ${esc(x.rule)}`;
    const est = $('#phase-est');
    if (x.est) { est.hidden = false; est.textContent = '⚠ 추정 주의: ' + x.est; } else { est.hidden = true; }
    const ref = D.nelly[x.id] || {};
    $('#mtable tbody').innerHTML = METRICS.map(([k, label]) => {
      const v = x[k];
      const r = ref[k];
      const delta = (v != null && r != null) ? signed(v - r) : '–';
      return `<tr><td>${label}</td><td class="num">${fmt(v)}</td><td class="num muted">${delta}</td></tr>`;
    }).join('');
    $('#phase-strip').querySelectorAll('button').forEach((b, j) => {
      b.setAttribute('aria-selected', j === state.idx);
      if (j === state.idx) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    highlightChart();
  }

  /* ---------- chart ---------- */
  const chart = { pts: [] };
  function renderChart() {
    const svg = $('#chart');
    const W = svg.clientWidth || 800, H = 260;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', H);
    const m = { l: 44, r: 16, t: 14, b: 30 };
    const ph = D[state.player].phases;
    const series = [['ShoulderRotation', 's1', '어깨 회전'], ['HipRotation', 's2', '골반 회전']];
    let vals = [];
    series.forEach(([k]) => ph.forEach((x) => x[k] != null && vals.push(x[k])));
    let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const step = 20;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const X = (i) => m.l + (W - m.l - m.r) * i / (ph.length - 1);
    const Y = (v) => m.t + (H - m.t - m.b) * (hi - v) / (hi - lo);
    let g = '';
    for (let v = lo; v <= hi; v += step) {
      g += `<line class="grid${v === 0 ? ' zero' : ''}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>`;
      g += `<text class="ax" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    }
    ph.forEach((x, i) => { g += `<text class="ax" x="${X(i)}" y="${H - 8}" text-anchor="middle">${x.id}</text>`; });
    g += `<line class="cursor" id="cursor" y1="${m.t}" y2="${H - m.b}"/>`;
    chart.pts = [];
    series.forEach(([k, cls, name]) => {
      const d = ph.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x[k]).toFixed(1)}`).join('');
      g += `<path class="line ${cls}" d="${d}"/>`;
      ph.forEach((x, i) => { g += `<circle class="pt ${cls}" data-i="${i}" cx="${X(i)}" cy="${Y(x[k])}" r="4.5"/>`; });
      chart.pts.push({ k, name, cls });
    });
    // hit targets (one per phase column)
    const colW = (W - m.l - m.r) / (ph.length - 1);
    ph.forEach((x, i) => { g += `<rect class="hit" data-i="${i}" x="${X(i) - colW / 2}" y="${m.t}" width="${colW}" height="${H - m.t - m.b}"/>`; });
    svg.innerHTML = g;
    chart.X = X; chart.W = W;
    const tip = $('#tip');
    svg.querySelectorAll('.hit').forEach((r) => {
      r.addEventListener('mouseenter', () => {
        const i = +r.dataset.i, x = ph[i];
        tip.hidden = false;
        tip.innerHTML = `<b>${x.id} ${esc(x.name)}</b>` + series.map(([k, cls, name]) =>
          `<div><i class="sw ${cls}"></i>${name} <b>${fmt(x[k])}°</b></div>`).join('');
        const left = Math.min(Math.max(X(i) / W * 100, 8), 80);
        tip.style.left = left + '%';
        setCursor(i, 'hover');
      });
      r.addEventListener('mouseleave', () => { tip.hidden = true; setCursor(state.idx); });
      r.addEventListener('click', () => { stop(); select(+r.dataset.i); });
    });
    highlightChart();
  }
  function setCursor(i) {
    const c = $('#cursor');
    if (!c || !chart.X) return;
    c.setAttribute('x1', chart.X(i)); c.setAttribute('x2', chart.X(i));
  }
  function highlightChart() {
    setCursor(state.idx);
    document.querySelectorAll('#chart .pt').forEach((p) => p.classList.toggle('on', +p.dataset.i === state.idx));
  }

  /* ---------- player switch / autoplay ---------- */
  function setPlayer(p) {
    stop();
    state.player = p;
    document.querySelectorAll('.player-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.player === p));
    renderSummary(); renderStrip(); renderChart(); select(state.idx);
  }
  function stop() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    const b = $('#play'); b.textContent = '▶ 자동 재생'; b.setAttribute('aria-pressed', 'false');
  }
  function play() {
    if (state.timer) return stop();
    const b = $('#play'); b.textContent = '■ 정지'; b.setAttribute('aria-pressed', 'true');
    select(state.idx + 1);
    state.timer = setInterval(() => select(state.idx + 1), 1300);
  }

  /* ---------- static sections ---------- */
  function renderDefs() {
    $('#phase-defs').innerHTML = Object.entries(PHASE_DEF).map(([id, [n, d]]) =>
      `<div><b>${id}</b><span class="en">${n}</span><span>${d}</span></div>`).join('');
  }

  const SCREENS = [
    ['1b_home_recent', '홈: 최근 분석 목록과 빠른 시작'],
    ['2_import', '가져오기: 영상 끌어다 놓기, 분석 영역·구간 확인'],
    ['3_progress', '진행: 8단계 진행률과 로그, 취소 가능'],
    ['4_results_P8', '결과: P0~P13 목록, 오버레이, 지표표, 회전 그래프'],
    ['5_correction', '단계 보정: 현재 프레임을 단계로 지정 → 지표·템포 재계산'],
    ['6_compare', '비교: Nelly·Tiger·Aaron 기준 스윙과 비교'],
    ['7_export', '내보내기: Excel·이미지·CSV·세션 선택 저장'],
    ['8_settings', '설정: 모델 선택, 기본 출력 폴더'],
    ['9_frozen_build_results', '실행 파일(PyInstaller) 빌드본에서 실제 분석한 결과 화면']
  ];
  function renderGallery() {
    $('#gallery').innerHTML = SCREENS.map(([f, c]) =>
      `<figure><button data-src="./img/screens/${f}.jpg" data-cap="${esc(c)}"><img src="./img/screens/${f}.jpg" alt="${esc(c)}" loading="lazy"></button><figcaption>${c}</figcaption></figure>`).join('');
    $('#gallery').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => openLb(b.dataset.src, b.dataset.cap)));
  }
  function openLb(src, cap) {
    $('#lb-img').src = src; $('#lb-img').alt = cap; $('#lb-cap').textContent = cap;
    $('#lightbox').hidden = false; $('#lb-close').focus();
  }
  function closeLb() { $('#lightbox').hidden = true; }

  // 기준값: 류해란·Nelly Korda = 육안 정답, Aaron·Tiger = 기존 수작업 분석. old = v0.2.0, eng = v0.2.3
  // k = 슬로모션 배율: 색 판정은 실시간 프레임(차이 ÷ k) 기준
  const VAL = [
    { name: '류해란', refLabel: '육안 정답',
      ref: [null, 53, 59, [63, 64], 69, 77, 82, 83, 85, 86, 87, [88, 89], [93, 94], 102],
      old: [null, 38, 59, 64, 70, 77, 82, 83, 85, 86, 87, 89, 94, 163],
      eng: [32, 54, 59, 64, 70, 77, 82, 83, 85, 86, 87, 89, 94, 102] },
    { name: 'Tiger', refLabel: '기존 분석',
      ref: [7, 47, 119, 193, 267, 380, 460, 471, 491, 502, 517, 535, 604, 698],
      old: [0, 42, 124, 191, 267, 374, 460, 470, 495, 501, 517, 535, 604, 680],
      eng: [10, 22, 124, 191, 267, 373, 460, 470, 490, 501, 518, 535, 603, 678] },
    { name: 'Aaron', refLabel: '기존 분석',
      ref: [208, 232, 240, 247, 256, 263, 267, 268, 270, 271, 272, 273, 306, 314],
      old: [214, 235, 241, 248, 256, 263, 267, 268, 270, 271, 272, 273, 308, 317],
      eng: [214, 232, 241, 248, 256, 263, 267, 268, 270, 271, 272, 273, 308, 309] },
    { name: 'Nelly Korda', refLabel: '육안 정답', k: 9.4,
      ref: [null, null, 57, 110, null, 246, 287, 294, 305.5, null, null, null, null, null],
      old: [11, 12, 58, 110, 194, 239, 290, 295, 308, 316, 325, 337, 382, 407],
      eng: [11, 12, 58, 110, 194, 239, 290, 295, 308, 316, 325, 337, 382, 407] }
  ];
  function renderVal() {
    const names = ['P0', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11', 'P12', 'P13'];
    const refText = (r) => r == null ? '–' : (Array.isArray(r) ? r.join('~') : r);
    const diffOf = (v, r) => {
      if (r == null || v == null) return null;
      if (Array.isArray(r)) return v < r[0] ? v - r[0] : (v > r[1] ? v - r[1] : 0);
      return v - r;
    };
    const cls = (d, k = 1) => { if (d == null) return ''; const a = Math.abs(d) / k; return a <= 2 ? 'good' : (a <= 6 ? 'mid' : 'bad'); };
    const sg = (d) => d == null ? '–' : (d > 0 ? '+' : '') + d;
    let html = `<thead><tr><th>단계</th>${names.map((n) => `<th>${n}</th>`).join('')}</tr></thead><tbody>`;
    VAL.forEach((p) => {
      html += `<tr><th>${p.name} ${p.refLabel}</th>${p.ref.map((r) => `<td>${refText(r)}</td>`).join('')}</tr>`;
      html += `<tr><th>${p.name} 엔진</th>${p.eng.map((v, i) => {
        const changed = p.old[i] !== v && p.old[i] != null;
        return `<td>${changed ? `<span class="muted">${p.old[i]}→</span>` : ''}${v}</td>`;
      }).join('')}</tr>`;
      html += `<tr class="diff"><th>${p.name} 차이</th>${p.eng.map((v, i) => { const d = diffOf(v, p.ref[i]); return `<td class="${cls(d, p.k)}">${sg(d)}</td>`; }).join('')}</tr>`;
    });
    $('#vtable').innerHTML = html + '</tbody>';
  }

  /* ---------- wire up ---------- */
  document.querySelectorAll('.player-tabs button').forEach((b) => b.addEventListener('click', () => setPlayer(b.dataset.player)));
  $('#prev').addEventListener('click', () => { stop(); select(state.idx - 1); });
  $('#next').addEventListener('click', () => { stop(); select(state.idx + 1); });
  $('#play').addEventListener('click', play);
  $('#phase-img').addEventListener('click', () => openLb($('#phase-img').src, $('#phase-cap').textContent));
  $('#lb-close').addEventListener('click', closeLb);
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLb(); });
  document.addEventListener('keydown', (e) => {
    if (!$('#lightbox').hidden) { if (e.key === 'Escape') closeLb(); return; }
    const demo = $('#demo').getBoundingClientRect();
    if (demo.top > innerHeight || demo.bottom < 0) return;
    if (e.key === 'ArrowLeft') { stop(); select(state.idx - 1); }
    if (e.key === 'ArrowRight') { stop(); select(state.idx + 1); }
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderChart, 150); });

  renderDefs(); renderGallery(); renderVal();
  setPlayer('aaron');
})();

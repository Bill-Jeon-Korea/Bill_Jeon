(function () {
  'use strict';
  const D = window.GSMA_DATA, I = window.GSMA_I18N, IC = window.GSMA_ICONS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
  const LANGS = { ko: ['한국어', '한', 'ko'], en: ['English', 'EN', 'en'], zh: ['中文', '中', 'zh-CN'] };
  const PLAYERS = ['aaron', 'tiger', 'ryu', 'korda'];
  const WIDE = matchMedia('(min-width: 1000px)');
  const CALM = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- site map ---------- */
  const GROUPS = [
    ['home', 'house', ['home']],
    ['motion', 'rotate-3d', ['videos', 'viewer']],
    ['analysis', 'activity', ['results', 'phases', 'pipeline']],
    ['check', 'badge-check', ['accuracy', 'compare', 'history']],
    ['program', 'monitor', ['screens', 'install', 'scope']]
  ];
  const PICON = {
    home: 'layout-dashboard', videos: 'clapperboard', viewer: 'rotate-3d', results: 'chart-line', phases: 'list-ordered', pipeline: 'workflow',
    accuracy: 'target', compare: 'table-2', history: 'history', screens: 'app-window', install: 'download', scope: 'clipboard-check'
  };
  const ORDER = GROUPS.flatMap((g) => g[2]);
  const groupOf = (p) => GROUPS.find((g) => g[2].includes(p));
  const OLD = { top: 'home', demo: 'results', validation: 'accuracy' };   // 이전 주소의 앵커

  /* ---------- fixed data ---------- */
  const PNAME = {
    P0: 'Ideal Address', P1: 'Address', P2: 'Start Sweep', P3: 'Back Alignment (Toe Up)', P4: 'Start Shoulder Back', P5: 'Backswing Top', P6: 'Transition',
    P7: 'DB Alignment (Toe Up)', P8: 'Impact', P9: 'Lowest Club Head', P10: 'DF Alignment (Toe Up)', P11: 'Start Shoulder Forward', P12: 'Downswing Top', P13: 'Finish'
  };
  const PGROUP = { setup: [0, 1], back: [2, 3, 4, 5], down: [6, 7, 8], through: [9, 10, 11, 12, 13] };
  const METRICS = ['ShoulderTilt', 'ShoulderRotation', 'HipTilt', 'HipRotation', 'XFactor', 'LeftElbow', 'RightElbow', 'LeftShoulder', 'RightShoulder', 'LeftKnee', 'RightKnee', 'ClubAngle', 'HeadX', 'HeadY'];
  const SEX = { aaron: 'Male golfer', tiger: 'Male golfer', ryu: 'Female golfer', korda: 'Female golfer' };
  const CLUB = { aaron: 'driver', tiger: 'driver', ryu: 'driver', korda: 'iron' };
  // 3D 영상 안에서 P1~P13 이 나오는 시각(초): (실제 시각 + 0.45) × 4
  const TP = {
    aaron: [0, .3, .5333, .8, 1.0333, 1.1667, 1.2, 1.2667, 1.3, 1.3333, 1.3667, 1.5467, 1.8667],
    tiger: [0, .229, .3794, .55, .7879, .9832, 1.0057, 1.0506, 1.0753, 1.1134, 1.1516, 1.3042, 1.4726],
    ryu: [0, .1667, .3333, .5333, .7667, .9333, .9667, 1.0333, 1.0667, 1.1, 1.1667, 1.3333, 1.6],
    korda: [0, .1629, .347, .6445, .8039, .9845, 1.0022, 1.0482, 1.0766, 1.1084, 1.1509, 1.3103, 1.4603]
  };
  const SCREENS = ['1b_home_recent', '2_import', '3_progress', '4_results_P8', '5_correction', '6_compare', '7_export', '8_settings', '9_frozen_build_results'];
  // 기준값: 류해란·Nelly Korda = 육안 정답, Aaron·Tiger = 기존 분석. old = v0.2.0, eng = v0.2.3, k = 슬로모션 배율(색은 실시간 프레임 기준)
  const VAL = [
    { id: 'ryu', visual: true, ref: [null, 53, 59, [63, 64], 69, 77, 82, 83, 85, 86, 87, [88, 89], [93, 94], 102], old: [null, 38, 59, 64, 70, 77, 82, 83, 85, 86, 87, 89, 94, 163], eng: [32, 54, 59, 64, 70, 77, 82, 83, 85, 86, 87, 89, 94, 102] },
    { id: 'tiger', ref: [7, 47, 119, 193, 267, 380, 460, 471, 491, 502, 517, 535, 604, 698], old: [0, 42, 124, 191, 267, 374, 460, 470, 495, 501, 517, 535, 604, 680], eng: [10, 22, 124, 191, 267, 373, 460, 470, 490, 501, 518, 535, 603, 678] },
    { id: 'aaron', ref: [208, 232, 240, 247, 256, 263, 267, 268, 270, 271, 272, 273, 306, 314], old: [214, 235, 241, 248, 256, 263, 267, 268, 270, 271, 272, 273, 308, 317], eng: [214, 232, 241, 248, 256, 263, 267, 268, 270, 271, 272, 273, 308, 309] },
    { id: 'korda', visual: true, k: 9.4, ref: [null, null, 57, 110, null, 246, 287, 294, 305.5, null, null, null, null, null], old: [11, 12, 58, 110, 194, 239, 290, 295, 308, 316, 325, 337, 382, 407], eng: [11, 12, 58, 110, 194, 239, 290, 295, 308, 316, 325, 337, 382, 407] }
  ];

  /* ---------- analysis sentences (엔진이 한국어로 남긴 판정 방법·추정 이유) ---------- */
  const SWING = { en: { 백스윙: 'backswing', 다운스윙: 'downswing', 팔로스루: 'follow-through' }, zh: { 백스윙: '上杆', 다운스윙: '下杆', 팔로스루: '送杆' } };
  const SENT = [
    [/^어드레스 구간\(프레임 (\d+)~(\d+)\) 중 손·머리 움직임\(15프레임 평균\) 최소 프레임$/,
      (m) => `The frame with the least hand and head movement (15-frame average) in the address section, frames ${m[1]}–${m[2]}`,
      (m) => `准备姿势区间（第 ${m[1]}～${m[2]} 帧）中，手部与头部移动量（15 帧平均）最小的一帧`],
    [/^P2 에서 거꾸로 찾아 샤프트 각이 어드레스 각\((-?\d+)°\)\+3° 이내인 마지막 정지 프레임 \(테이크어웨이 직전\)$/,
      (m) => `Searching back from P2, the last still frame with the shaft within 3° of the address angle (${m[1]}°), just before the takeaway`,
      (m) => `从 P2 向前查找，杆身角度与准备姿势角度（${m[1]}°）相差 3° 以内的最后一个静止帧（起杆之前）`],
    [/^(백스윙|다운스윙|팔로스루) 중 샤프트 (\d+)°(\(수직 아래\))? 통과 \(실제 통과 추정 프레임 ([\d.]+)\)( → 30fps 한계로 통과 직전 프레임 사용)?$/,
      (m) => `The shaft passes ${m[2]}°${m[3] ? ' (straight down)' : ''} in the ${SWING.en[m[1]]} (estimated crossing at frame ${m[4]})${m[5] ? '. The frame just before is used because of the 30 fps limit' : ''}`,
      (m) => `${SWING.zh[m[1]]}过程中杆身经过 ${m[2]}°${m[3] ? '（垂直向下）' : ''}（估算经过第 ${m[4]} 帧）${m[5] ? '，受 30fps 限制，采用经过前的一帧' : ''}`],
    [/^왼손목이 왼어깨 높이에 도달\(정면 2D\)$/, () => 'The left wrist reaches left shoulder height (front view, 2D)', () => '左手腕到达左肩高度（正面 2D）'],
    [/^오른손목이 오른어깨 높이에 도달\(정면 2D\)$/, () => 'The right wrist reaches right shoulder height (front view, 2D)', () => '右手腕到达右肩高度（正面 2D）'],
    [/^클럽 회전각 최대\(방향 전환점\)$/, () => 'The club has turned as far as it goes before changing direction', () => '球杆旋转角度最大（方向转换点）'],
    [/^임팩트 이후 양 손목 평균 높이 최고점 \(정점 구간 (\d+)~(\d+) 의 가운데\)$/,
      (m) => `The highest average wrist position after impact (middle of the peak section, frames ${m[1]}–${m[2]})`,
      (m) => `击球后双手腕平均高度的最高点（最高区间第 ${m[1]}～${m[2]} 帧的中间）`],
    [/^P12 이후 손\(골반 기준\) 속도가 팔로스루 최고 속도의 12% 이하로 떨어진 첫 프레임\(피니시 정지\)$/,
      () => 'After P12, the first frame where hand speed relative to the hips falls below 12% of its follow-through peak',
      () => 'P12 之后，手部（相对髋部）速度降到送杆最高速度 12% 以下的第一帧（收杆静止）'],
    [/^팔이 몸 앞을 가로질러 팔꿈치\/어깨 각도 오차 가능$/, () => 'The arm crosses the body, so elbow and shoulder angles may be off', () => '手臂横过身体前方，肘部和肩部角度可能有误差'],
    [/^팔·손 랜드마크 가시도 낮음\(([\d.]+)\) → 팔꿈치·어깨 각도 신뢰도 낮음$/,
      (m) => `Arms and hands are hard to see (visibility ${m[1]}), so elbow and shoulder angles are less reliable`,
      (m) => `手臂和手部可见度较低（${m[1]}），肘部和肩部角度可信度较低`],
    [/^샤프트 검출 점수가 낮아 앞뒤 프레임 추적값 사용\(추정\)$/, () => 'The shaft score is low, so values from neighbouring frames are used', () => '杆身检测评分较低，采用前后帧的追踪值（估算）'],
    [/^어깨가 카메라 축과 거의 일렬이라 Tilt 값 불안정 가능$/, () => 'The shoulders are almost in line with the camera, so tilt may be unstable', () => '双肩几乎与镜头方向成一线，倾斜数值可能不稳定']
  ];
  function sentence(s) {
    if (!s || state.lang === 'ko') return s;
    const k = state.lang === 'en' ? 1 : 2;
    return s.split('; ').map((p) => { const r = SENT.find((x) => x[0].test(p)); return r ? r[k](p.match(r[0])) : p; }).join(state.lang === 'en' ? '. ' : '；');
  }

  /* ---------- state ---------- */
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장 불가 환경 */ } } };
  const q = new URLSearchParams(location.search).get('lang');
  const nav = (navigator.language || 'ko').toLowerCase();
  const pick = [q, store.get('gsma-lang'), nav.startsWith('zh') ? 'zh' : nav.startsWith('ko') ? 'ko' : 'en'].find((l) => I[l]);
  const state = { lang: pick, page: 'home', player: 'aaron', idx: 8, timer: null, rate: 1 };
  const t = () => I[state.lang];
  const fmt = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v)) ? '–' : Number(v).toFixed(d);
  const signed = (v) => (v > 0 ? '+' : '') + v.toFixed(1);
  const imgPath = (p, i) => `./img/${p}/P${String(i).padStart(2, '0')}.jpg`;
  const viewerUrl = (embed) => `./viewer3d/index.html?lang=${state.lang}&player=${state.player}${embed ? '&embed=1' : ''}`;

  /* ---------- shell ---------- */
  function renderShell() {
    const T = t(), cur = groupOf(state.page)[0];
    document.documentElement.lang = LANGS[state.lang][2];
    $('#skip').textContent = T.ui.skip;
    $('meta[name=description]').content = T.desc;
    $('#top').innerHTML = `
      <div class="bar">
        <button class="burger" id="burger" aria-expanded="false" aria-controls="side" aria-label="${T.ui.menu}">${icon('menu')}</button>
        <a class="brand" href="#home"><svg class="logo" viewBox="0 0 40 40" aria-hidden="true"><path d="M5 31c6 5 23 6 30-1" fill="none" stroke="#7fb8a8" stroke-width="2.5" stroke-linecap="round"/><path d="M16 32V6l15 6-15 6" fill="#ff5b35" stroke="#ff5b35" stroke-width="2.5" stroke-linejoin="round"/></svg>
          <span><b>GSMA</b><small>${T.brandSub}</small></span></a>
        <nav class="tiles" aria-label="${T.ui.topNav}">${GROUPS.map(([g, ic, ps]) => `<a class="tile g-${g}" href="#${ps[0]}" ${g === cur ? 'aria-current="true"' : ''}><span class="chip">${icon(ic)}</span><span>${T.groups[g]}</span></a>`).join('')}
          <a class="tile g-profile" href="../index.html"><span class="chip">${icon('user-round')}</span><span>${T.ui.profile}</span></a></nav>
        <div class="langs" role="group" aria-label="${T.ui.lang}">${icon('globe')}${Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" lang="${v[2]}" aria-pressed="${k === state.lang}" title="${v[0]}"><span class="full">${v[0]}</span><span class="abbr">${v[1]}</span></button>`).join('')}</div>
      </div>`;
    $('#side').innerHTML = `
      <div class="side-in">
        <div class="side-top"><b>${T.ui.menu}</b><button id="side-close" aria-label="${T.ui.close}">${icon('x')}</button></div>
        <nav aria-label="${T.ui.sideNav}">${GROUPS.map(([g, , ps]) => `<div class="sgroup g-${g}"><h2>${T.groups[g]}</h2><ul>${ps.map((p) => `<li><a href="#${p}" ${p === state.page ? 'aria-current="page"' : ''}><span class="chip">${icon(PICON[p])}</span>${T.pages[p][0]}</a></li>`).join('')}</ul></div>`).join('')}</nav>
        <p class="side-foot">${T.ui.engine}<br>${T.ui.update}</p>
      </div>`;
    $('#foot').innerHTML = `<p><a href="../index.html">${T.footer.back}</a><a href="https://github.com/Bill-Jeon-Korea">GitHub</a><span>GSMA · Bill Jeon</span></p><small>${T.footer.notice}</small><small>${T.footer.credit}</small>`;
    $('#lb-close').innerHTML = icon('x'); $('#lb-close').setAttribute('aria-label', T.ui.close);
    $$('.langs button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    $('#burger').addEventListener('click', () => drawer(true));
    $('#side-close').addEventListener('click', () => drawer(false));
  }
  function drawer(open) {
    document.body.classList.toggle('drawer', open); $('#veil').hidden = !open; $('#burger').setAttribute('aria-expanded', open);
    if (open) $('#side-close').focus(); else if (document.activeElement && $('#side').contains(document.activeElement)) $('#burger').focus();
  }
  function setLang(l) {
    state.lang = l; store.set('gsma-lang', l); syncUrl(); render(true);
    $(`.langs button[data-lang=${l}]`).focus();
    const f = $('#viewer-host iframe'); if (f) f.contentWindow.postMessage({ gsmaLang: l }, '*');
  }
  function syncUrl() { try { history.replaceState(null, '', `?lang=${state.lang}${location.hash}`); } catch { /* file:// 에서 막히는 브라우저 */ } }

  /* ---------- page parts ---------- */
  const playerTabs = (label, media) => `<div class="ptabs" role="group" aria-label="${label}">${PLAYERS.map((p) => `<button data-player="${p}" aria-pressed="${p === state.player}"><img src="${media === 'video' ? `./video/${p}.jpg` : imgPath(p, 8)}" alt="" loading="lazy"><span><b>${t().players[p][0]}</b><small>${t().players[p][1]}</small></span></button>`).join('')}</div>`;
  const bindTabs = (fn) => $$('.ptabs button').forEach((b) => b.addEventListener('click', () => { state.player = b.dataset.player; $$('.ptabs button').forEach((x) => x.setAttribute('aria-pressed', x === b)); setHash(); fn(); }));
  const setHash = () => { try { history.replaceState(null, '', `?lang=${state.lang}#${state.page}/${state.player}`); } catch { /* 무시 */ } };
  const list = (a, tag = 'ul') => `<${tag}>${a.map((x) => `<li>${x}</li>`).join('')}</${tag}>`;

  const PAGE = {
    home() {
      const T = t(), H = T.home;
      const tour = ['videos', 'viewer', 'results', 'phases', 'pipeline', 'accuracy', 'screens', 'scope'];
      $('#body').innerHTML = `
        <section class="hero">
          <video id="hero" muted loop playsinline ${CALM.matches ? '' : 'autoplay'} preload="auto" poster="./video/hero.jpg" aria-hidden="true" tabindex="-1"><source src="./video/hero.mp4" type="video/mp4"></video>
          <div class="hero-in"><h1 id="h1" tabindex="-1">${T.pages.home[1]}</h1><p>${H.lead}</p>
            <div class="cta"><a class="btn primary" href="#videos">${icon('circle-play')}${H.cta1}</a><a class="btn glass" href="#results">${icon('chart-line')}${H.cta2}</a></div></div>
        </section>
        <dl class="stats">${H.stats.map(([n, s]) => `<div><dt>${s}</dt><dd>${n}</dd></div>`).join('')}</dl>
        <h2 class="sec">${H.playersH}</h2>
        <div class="pcards">${PLAYERS.map((p) => `<article class="pcard"><a class="thumb" href="#videos/${p}" aria-label="${T.players[p][0]} ${H.see3d}"><img src="./video/${p}.jpg" alt="" loading="lazy"><span>${icon('play')}</span></a><div><h3>${T.players[p][0]}</h3><p>${T.players[p][1]}</p><p class="links"><a href="#videos/${p}">${H.see3d}</a><a href="#results/${p}">${H.seeData}</a></p></div></article>`).join('')}</div>
        <h2 class="sec">${H.exploreH}</h2>
        <div class="tour">${tour.map((p) => `<a class="g-${groupOf(p)[0]}" href="#${p}"><span class="chip">${icon(PICON[p])}</span><b>${T.pages[p][0]}</b>${icon('arrow-right', 'go')}</a>`).join('')}</div>
        <p class="note">${icon('info')}<span>${H.note}</span></p>`;
      if (CALM.matches) return;
      const v = $('#hero'); v.muted = true; const pr = v.play(); if (pr) pr.catch(() => {});
    },

    videos() {
      const T = t(), V = T.videos;
      $('#body').innerHTML = `${playerTabs(V.pick, 'video')}
        <div class="stagewrap"><video id="vid" controls muted loop playsinline preload="metadata"></video></div>
        <div class="vbar"><div class="jump" role="group" aria-label="${V.jump}"><span>${V.jump}</span>${TP.aaron.map((_, i) => `<button data-i="${i}" title="P${i + 1} ${PNAME['P' + (i + 1)]}">P${i + 1}</button>`).join('')}</div>
          <div class="seg" role="group" aria-label="${V.speed}"><button data-rate="1">${V.slow}</button><button data-rate="0.5">${V.slower}</button></div></div>
        <p class="nowp" id="nowp"></p>
        <div class="split"><div><dl class="facts" id="facts"></dl><a class="btn primary" id="toviewer" href="#viewer">${icon('rotate-3d')}${V.openViewer}</a></div>
          <section class="card"><h2>${V.aboutH}</h2><dl class="about">${V.about.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section></div>`;
      const v = $('#vid');
      const show = () => {
        const p = state.player, d = D[p], f = V.facts;
        v.poster = `./video/${p}.jpg`; v.innerHTML = `<source src="./video/${p}.mp4" type="video/mp4">${V.fallback}`; v.load(); rate(state.rate);
        v.setAttribute('aria-label', `${T.players[p][0]} ${T.groups.motion}`);
        if (!CALM.matches) { const r = v.play(); if (r) r.catch(() => {}); }
        $('#facts').innerHTML = [[f[0], `${d.tempo.toFixed(1)} : 1`], [f[1], V.clubs[CLUB[p]]], [f[2], d.k > 1.5 ? fill(V.slowmo, { k: Math.round(d.k * 10) / 10 }) : V.realtime], [f[3], SEX[p]]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
        $('#toviewer').href = `#viewer/${p}`; mark();
      };
      const at = (i) => (TP[state.player][i] + .45) * 4;
      const mark = () => { if (!v.isConnected) return; let k = 0; TP[state.player].forEach((_, i) => { if (v.currentTime >= at(i) - .05) k = i; }); $$('.jump button').forEach((b, i) => b.setAttribute('aria-pressed', i === k)); $('#nowp').innerHTML = `<b>P${k + 1} ${PNAME['P' + (k + 1)]}</b> ${T.phaseDef['P' + (k + 1)]}`; };
      const rate = (r) => { state.rate = r; v.playbackRate = v.defaultPlaybackRate = r; $$('.vbar .seg button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.rate === r)); };
      v.addEventListener('timeupdate', mark); v.addEventListener('seeked', mark);
      $$('.jump button').forEach((b) => b.addEventListener('click', () => { v.pause(); v.currentTime = at(+b.dataset.i) + .01; }));
      $$('.vbar .seg button').forEach((b) => b.addEventListener('click', () => rate(+b.dataset.rate)));
      bindTabs(show); show();
    },

    viewer() {
      const V = t().viewer, host = $('#viewer-host');
      if (WIDE.matches) {
        host.hidden = false;
        if (!host.firstChild) host.innerHTML = `<iframe src="${viewerUrl(true)}" title="${V.frame}" allow="fullscreen"></iframe>`;
        else if (host.dataset.player !== state.player) host.firstChild.contentWindow.postMessage({ gsmaPlayer: state.player }, '*');
        host.dataset.player = state.player; host.firstChild.title = V.frame;
      }
      $('#body').innerHTML = `${WIDE.matches ? '' : `<a class="vposter" href="${viewerUrl()}"><img src="./video/${state.player}.jpg" alt=""><span class="btn primary">${icon('rotate-3d')}${V.start}</span></a>`}
        <div class="vfoot"><ul class="tips">${V.tips.map(([a, b]) => `<li><kbd>${a}</kbd>${b}</li>`).join('')}</ul>
        ${WIDE.matches ? `<a class="btn" id="vopen" href="${viewerUrl()}" target="_blank" rel="noopener">${icon('maximize')}${V.open}</a>` : ''}</div>
        <p class="note">${icon('info')}<span>${V.size}</span></p>`;
    },

    results() {
      const T = t(), R = T.results;
      $('#body').innerHTML = `${playerTabs(R.pick)}
        <dl class="summary" id="summary"></dl>
        <div class="strip" id="strip" role="group" aria-label="${R.strip}"></div>
        <div class="split even">
          <figure class="frame"><button class="nb prev" id="prev" aria-label="${R.prev}">${icon('chevron-left')}</button>
            <button class="pic" id="pic" aria-label="${R.zoom}"><img id="phase-img" alt=""></button>
            <button class="nb next" id="next" aria-label="${R.next}">${icon('chevron-right')}</button><figcaption id="cap"></figcaption></figure>
          <section class="card metrics"><div class="ph"><h2 id="ptitle"></h2><button class="btn small" id="play" aria-pressed="false"></button></div>
            <dl class="rule" id="rule"></dl><p class="est" id="est" hidden></p>
            <table class="mt"><thead><tr><th>${R.th[0]}</th><th>${R.th[1]}</th><th>${R.th[2]}</th></tr></thead><tbody id="mt"></tbody></table></section>
        </div>
        <section class="card"><div class="ch"><h2>${R.chartH}</h2><div class="legend" aria-hidden="true"><span><i class="s1"></i>${R.s1}</span><span><i class="s2"></i>${R.s2}</span></div></div>
          <div class="cw"><svg id="chart" role="img" aria-label="${R.chartAlt}"></svg><div class="tip" id="tip" hidden></div></div><p class="small">${R.chartNote}</p></section>`;
      const all = () => { stop(); summary(); strip(); chart(); select(state.idx); };
      bindTabs(all); all();
      $('#prev').addEventListener('click', () => { stop(); select(state.idx - 1); });
      $('#next').addEventListener('click', () => { stop(); select(state.idx + 1); });
      $('#pic').addEventListener('click', () => openLb($('#phase-img').src, $('#cap').textContent));
      $('#play').addEventListener('click', play);
    },

    phases() {
      const T = t();
      $('#body').innerHTML = Object.entries(PGROUP).map(([g, ids]) => `<h2 class="sec">${T.phaseGroups[g]}</h2><div class="defs">${ids.map((i) => `<button data-i="${i}"><img src="${imgPath(state.player, i)}" alt="" loading="lazy"><span><b>P${i}</b><strong>${PNAME['P' + i]}</strong><small>${T.phaseDef['P' + i]}</small></span></button>`).join('')}</div>`).join('');
      $$('.defs button').forEach((b) => b.addEventListener('click', () => { state.idx = +b.dataset.i; location.hash = 'results/' + state.player; }));
    },

    pipeline() {
      const ic = ['video', 'scan', 'person-standing', 'spline', 'land-plot', 'list-ordered', 'ruler', 'file-spreadsheet'];
      $('#body').innerHTML = `<ol class="pipe">${t().pipeline.map(([a, b], i) => `<li><span class="chip">${icon(ic[i])}</span><div><h2>${a}</h2><p>${b}</p></div></li>`).join('')}</ol>`;
    },

    accuracy() {
      const A = t().accuracy;
      const kv = (rows) => `<dl class="kv">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
      $('#body').innerHTML = `<div class="two">${A.cards.map(([n, s, r, x]) => `<section class="card"><h2>${n} <small>${s}</small></h2>${kv(r)}${x ? `<p class="small">${x}</p>` : ''}</section>`).join('')}</div>
        <section class="card dark"><h2>${A.motionH} <small>${A.motionSub}</small></h2><dl class="big">${A.motion.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="small">${A.motionNote}</p></section>`;
    },

    compare() {
      const C = t().compare;
      const diffOf = (v, r) => r == null ? null : Array.isArray(r) ? (v < r[0] ? v - r[0] : v > r[1] ? v - r[1] : 0) : v - r;
      const cls = (d, k = 1) => d == null ? '' : Math.abs(d) / k <= 2 ? 'good' : Math.abs(d) / k <= 6 ? 'mid' : 'bad';
      const tx = (r) => r == null ? '–' : Array.isArray(r) ? r.join('–') : r;
      $('#body').innerHTML = `<section class="card"><div class="legend keys"><span class="good">${C.legend[0]}</span><span class="mid">${C.legend[1]}</span><span class="bad">${C.legend[2]}</span></div>
        <div class="scroll" tabindex="0"><table class="vt"><thead><tr><th>${C.step}</th>${VAL[0].eng.map((_, i) => `<th>P${i}</th>`).join('')}</tr></thead><tbody>${VAL.map((p) => `
          <tr><th>${C.names[p.id]} <small>${p.visual ? C.visual : C.prev}</small></th>${p.ref.map((r) => `<td>${tx(r)}</td>`).join('')}</tr>
          <tr><th>${C.names[p.id]} <small>${C.engine}</small></th>${p.eng.map((v, i) => `<td>${p.old[i] != null && p.old[i] !== v ? `<span class="muted">${p.old[i]}→</span>` : ''}${v}</td>`).join('')}</tr>
          <tr class="diff"><th>${C.names[p.id]} <small>${C.diff}</small></th>${p.eng.map((v, i) => { const d = diffOf(v, p.ref[i]); return `<td><span class="${cls(d, p.k)}">${d == null ? '–' : (d > 0 ? '+' : '') + d}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>
        <section class="card"><h2>${C.notesH}</h2>${list(C.notes)}</section>`;
    },

    history() {
      const T = t();
      $('#body').innerHTML = `<ol class="hist">${T.history.map(([v, d, h, x]) => `<li><div class="hv"><b>${v}</b><time datetime="${d}">${d}</time></div><section class="card"><h2>${h}</h2>${list(x)}</section></li>`).join('')}</ol>
        <p class="note warn">${icon('triangle-alert')}<span><b>${T.limitH}</b> ${T.limit}</span></p>`;
    },

    screens() {
      const T = t();
      $('#body').innerHTML = `${T.screensNote ? `<p class="note">${icon('info')}<span>${T.screensNote}</span></p>` : ''}<div class="gallery">${SCREENS.map((f, i) => `<figure><button data-i="${i}" aria-label="${esc(T.screens[i])}"><img src="./img/screens/${f}.jpg" alt="" loading="lazy">${icon('zoom-in')}</button><figcaption>${T.screens[i]}</figcaption></figure>`).join('')}</div>`;
      $$('.gallery button').forEach((b) => b.addEventListener('click', () => openLb(`./img/screens/${SCREENS[b.dataset.i]}.jpg`, T.screens[b.dataset.i], b)));
    },

    install() {
      const N = t().install;
      $('#body').innerHTML = `<div class="two"><section class="card"><h2>${icon('download')}${N.aH}</h2>${list(N.a, 'ol')}<p class="note warn">${icon('triangle-alert')}<span>${N.aNote}</span></p></section>
        <section class="card"><h2>${icon('monitor')}${N.bH}</h2><pre><code>py -3.12 -m venv .venv
.venv\\Scripts\\activate
pip install -r requirements.txt
python -m gsma analyze "Swing.mp4" -o result
python -m gsma.ui.app   # ${N.comment}</code></pre><p class="small">${N.bNote}</p></section></div>`;
    },

    scope() {
      const S = t().scope;
      $('#body').innerHTML = `<div class="two"><section class="card ok"><h2>${icon('circle-check')}${S.doneH}</h2>${list(S.done)}</section><section class="card todo"><h2>${icon('circle-dashed')}${S.todoH}</h2>${list(S.todo)}</section></div><section class="card"><h2>${icon('ruler')}${S.ruleH}</h2>${list(S.rule)}</section>`;
    }
  };

  /* ---------- results page ---------- */
  function summary() {
    const p = D[state.player], R = t().results, L = R.summary;
    $('#summary').innerHTML = [[L[0], p.tempo.toFixed(1) + ' : 1'], [L[1], p.fps + ' fps'], [L[2], 'k = ' + p.k], [L[3], p.club + '%'], [L[4], fill(R.range, { a: p.range[0], b: p.range[1] })], [L[5], fill(R.sec, { n: Math.round(p.elapsed) })]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  function strip() {
    $('#strip').innerHTML = D[state.player].phases.map((x, i) => `<button data-i="${i}" title="${esc(x.id + ' ' + x.name)}"><img src="${imgPath(state.player, i)}" alt="" loading="lazy"><span>${x.id}</span></button>`).join('');
    $$('#strip button').forEach((b) => b.addEventListener('click', () => { stop(); select(+b.dataset.i); }));
  }
  function select(i) {
    const ph = D[state.player].phases, T = t(), R = T.results;
    state.idx = (i + ph.length) % ph.length;
    const x = ph[state.idx], name = `${T.players[state.player][0]} · ${x.id} ${x.name}`, img = $('#phase-img');
    img.src = imgPath(state.player, state.idx); img.alt = `${name} ${R.alt}`;
    $('#cap').textContent = `${name} · ${fill(R.cap, { f: fmt(x.Frame, 0), t: fmt(x['Timestamp(s)'], 2) })}`;
    $('#ptitle').innerHTML = `<em>${x.id}</em>${x.name}`;
    $('#rule').innerHTML = `<div><dt>${R.def}</dt><dd>${T.phaseDef[x.id]}</dd></div><div><dt>${R.rule}</dt><dd>${esc(sentence(x.rule))}</dd></div>`;
    const est = $('#est'); est.hidden = !x.est; if (x.est) est.innerHTML = `${icon('triangle-alert')}<span><b>${R.est}</b> ${esc(sentence(x.est))}</span>`;
    const ref = D.nelly[x.id] || {};
    $('#mt').innerHTML = METRICS.map((k) => `<tr><td>${R.metrics[k]}</td><td>${fmt(x[k])}</td><td>${x[k] != null && ref[k] != null ? signed(x[k] - ref[k]) : '–'}</td></tr>`).join('');
    $$('#strip button').forEach((b, j) => { b.setAttribute('aria-pressed', j === state.idx); if (j === state.idx) { const s = $('#strip'), l = b.offsetLeft - s.offsetLeft; if (l < s.scrollLeft || l + b.offsetWidth > s.scrollLeft + s.clientWidth) s.scrollLeft = l - s.clientWidth / 2; } });
    cursor();
  }
  let cx = null;
  function chart() {
    const svg = $('#chart'); if (!svg) return;
    const W = svg.clientWidth || 800, H = 280, m = { l: 44, r: 16, t: 14, b: 30 }, ph = D[state.player].phases, R = t().results;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
    const S = [['ShoulderRotation', 's1', R.s1], ['HipRotation', 's2', R.s2]], vals = S.flatMap(([k]) => ph.map((x) => x[k]));
    const step = 20, lo = Math.floor(Math.min(0, ...vals) / step) * step, hi = Math.ceil(Math.max(0, ...vals) / step) * step;
    const X = (i) => m.l + (W - m.l - m.r) * i / (ph.length - 1), Y = (v) => m.t + (H - m.t - m.b) * (hi - v) / (hi - lo), cw = (W - m.l - m.r) / (ph.length - 1);
    let g = ''; for (let v = lo; v <= hi; v += step) g += `<line class="grid${v ? '' : ' zero'}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    const every = cw < 30 ? 2 : 1; ph.forEach((x, i) => { if (i % every === 0) g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${x.id}</text>`; });
    g += `<line class="cur" y1="${m.t}" y2="${H - m.b}"/>`;
    S.forEach(([k, c]) => { g += `<path class="ln ${c}" d="${ph.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(x[k]).toFixed(1)}`).join('')}"/>` + ph.map((x, i) => `<circle class="pt ${c}" data-i="${i}" cx="${X(i)}" cy="${Y(x[k])}" r="4.5"/>`).join(''); });
    g += ph.map((x, i) => `<rect class="hit" data-i="${i}" x="${X(i) - cw / 2}" y="${m.t}" width="${cw}" height="${H - m.t - m.b}"/>`).join('');
    svg.innerHTML = g; cx = X; const tip = $('#tip');
    $$('.hit', svg).forEach((r) => {
      const i = +r.dataset.i, x = ph[i];
      r.addEventListener('mouseenter', () => { tip.hidden = false; tip.innerHTML = `<b>${x.id} ${esc(x.name)}</b>` + S.map(([k, c, n]) => `<div><i class="${c}"></i>${n} <b>${fmt(x[k])}°</b></div>`).join(''); tip.style.left = Math.min(Math.max(X(i) / W * 100, 14), 84) + '%'; cursor(i); });
      r.addEventListener('mouseleave', () => { tip.hidden = true; cursor(); });
      r.addEventListener('click', () => { stop(); select(i); });
    });
    cursor();
  }
  function cursor(i = state.idx) {
    const c = $('#chart .cur'); if (!c) return;
    c.setAttribute('x1', cx(i)); c.setAttribute('x2', cx(i));
    $$('#chart .pt').forEach((p) => p.classList.toggle('on', +p.dataset.i === state.idx));
  }
  function playLabel() { const b = $('#play'); if (!b) return; const on = !!state.timer; b.innerHTML = icon(on ? 'pause' : 'play') + (on ? t().results.stop : t().results.play); b.setAttribute('aria-pressed', on); }
  function stop() { clearInterval(state.timer); state.timer = null; playLabel(); }
  function play() { if (state.timer) return stop(); state.timer = setInterval(() => select(state.idx + 1), 1300); select(state.idx + 1); playLabel(); }

  /* ---------- lightbox ---------- */
  let lbFrom = null;
  function openLb(src, cap, from) { lbFrom = from || document.activeElement; $('#lb-img').src = src; $('#lb-img').alt = cap; $('#lb-cap').textContent = cap; $('#lightbox').hidden = false; $('#lb-close').focus(); }
  function closeLb() { $('#lightbox').hidden = true; if (lbFrom) lbFrom.focus(); }

  /* ---------- router ---------- */
  function render(keep) {
    clearInterval(state.timer); state.timer = null;
    const T = t(), p = state.page, i = ORDER.indexOf(p), y = scrollY;
    document.title = (p === 'home' ? '' : T.pages[p][0] + ' | ') + T.title;
    renderShell(); drawer(false); $('#viewer-host').hidden = true;
    const g = groupOf(p)[0];
    $('#head').innerHTML = p === 'home' ? '' : `<div class="phead g-${g}"><p class="crumb"><span class="chip">${icon(PICON[p])}</span>${T.groups[g]}</p><h1 id="h1" tabindex="-1">${T.pages[p][1]}</h1><p class="sub">${T.pages[p][2]}</p></div>`;
    PAGE[p]();
    const link = (id, k, ic) => id ? `<a class="${k}" href="#${id}">${k === 'pv' ? icon(ic) : ''}<span><small>${T.ui[k === 'pv' ? 'prev' : 'next']}</small>${T.pages[id][0]}</span>${k === 'nx' ? icon(ic) : ''}</a>` : '<span></span>';
    $('#body').insertAdjacentHTML('beforeend', `<nav class="pager">${link(ORDER[i - 1], 'pv', 'arrow-left')}${link(ORDER[i + 1], 'nx', 'arrow-right')}</nav>`);
    if (keep) scrollTo(0, y);
  }
  function route(first) {
    const [raw, pl] = location.hash.slice(1).split('/');
    const page = PAGE[raw] ? raw : OLD[raw] || (raw === 'main' ? state.page : 'home');
    if (PLAYERS.includes(pl)) state.player = pl;
    state.page = page; render();
    if (!first) { scrollTo(0, 0); const h = $('#h1'); if (h) h.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', () => route());
  $('#skip').addEventListener('click', (e) => { e.preventDefault(); $('#main').focus(); });
  $('#veil').addEventListener('click', () => drawer(false));
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) drawer(false); });
  $('#lb-close').addEventListener('click', closeLb);
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLb(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('#lightbox').hidden) closeLb(); else if (document.body.classList.contains('drawer')) drawer(false); return; }
    if (!$('#lightbox').hidden) { if (e.key === 'Tab') { e.preventDefault(); $('#lb-close').focus(); } return; }
    if (state.page !== 'results' || /INPUT|VIDEO/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') { stop(); select(state.idx - 1); }
    if (e.key === 'ArrowRight') { stop(); select(state.idx + 1); }
  });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(chart, 150); });
  WIDE.addEventListener('change', () => { if (state.page === 'viewer') render(true); });
  route(true); syncUrl();
})();

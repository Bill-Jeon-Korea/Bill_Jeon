(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  let lang = 'ko';
  const L = (en, kr, zh) => ({ en, ko: kr, zh })[lang];
  const press = (list, on) => list.forEach(b => b.setAttribute('aria-pressed', b === on));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
  const onLang = [], onMove = [];

  /* ---------- motion on/off ---------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moving = !calm && store.get('motion') !== 'off';
  const setMotion = on => {
    moving = on; root.classList.toggle('still', !on);
    onMove.forEach(f => f()); motionLabel();
  };
  const motionLabel = () => { const s = moving ? L('Pause motion', '움직임 멈추기', '暂停动画') : L('Play motion', '움직임 재생', '播放动画'); $('#motion .vh').textContent = s; $('#motion').title = s; };
  $('#motion').onclick = () => { setMotion(!moving); store.set('motion', moving ? 'on' : 'off'); };

  /* runs draw(dt) only while the element is on screen and motion is on; always draws once on demand */
  const loop = (el, draw) => {
    let seen = false, raf = 0, last = 0;
    const tick = t => { const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; draw(dt); raf = seen && moving ? requestAnimationFrame(tick) : 0; };
    const kick = () => { if (!raf && seen && moving) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; kick(); }).observe(el);
    onMove.push(kick);
    return () => { if (!raf) draw(0); };
  };
  const fit = c => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, w, h]; };

  /* ---------- hero board ---------- */
  const facts = [
    ['Installed 2,088 monitors on 1,044 Gwangju city buses', '광주 시내버스 1,044대에 모니터 2,088대 설치', '为光州1,044辆市内公交车安装2,088台显示屏'],
    ['Managed M2M wireless lines and data use for set-top boxes', '셋톱박스 M2M 무선 회선과 데이터 사용량 관리', '管理机顶盒的M2M无线线路与数据用量'],
    ['Reviewed home automation features and product direction', '홈오토메이션 기능 분석과 설계 방향 검토', '分析智能家居功能并评估设计方向'],
    ['Coordinated joint development of SOHO and telco equipment', 'SOHO·TELCO 네트워크 장비 공동개발 조율', '协调SOHO及电信级网络设备的联合开发'],
    ['Developed CMS and client solutions for digital signage', '디지털 사이니지용 CMS와 클라이언트 개발', '开发数字标牌CMS与客户端'],
    ['Supported ODM/OEM development of security systems', '네트워크·보안 시스템 ODM/OEM 개발 지원', '支持网络与安全系统的ODM/OEM开发']
  ];
  const mods = $$('.mod'), buses = $$('.bus');
  let cur = 0, touched = false, typer = 0;
  const show = (i, type) => {
    cur = i; press(mods, mods[i]); buses.forEach((b, j) => b.classList.toggle('on', j === i));
    const s = L(...facts[i]), out = $('#lcd'); clearInterval(typer);
    if (!type || !moving) { out.textContent = s; return; }
    let n = 0; typer = setInterval(() => { out.textContent = s.slice(0, ++n) + (n < s.length ? '▌' : ''); if (n >= s.length) clearInterval(typer); }, 28);
  };
  mods.forEach((b, i) => b.onclick = () => { touched = true; show(i, true); });
  setInterval(() => { if (moving && !touched && !document.hidden && scrollY < innerHeight) show((cur + 1) % 6, true); }, 4200);
  onLang.push(() => show(cur, false));

  /* ---------- LED dot-matrix display ---------- */
  const led = $('#led'), ROWS = 22;
  let ledCol = '#ff4a32', ledMsg = null, dots = [], dotW = 1, off = 0, G, LW, LH, sprite = [];
  const defMsg = () => L('BILL JEON   ★   NETWORKS   ·   EMBEDDED   ·   FIRMWARE   ·   DIGITAL SIGNAGE   ·   CMS   ·   M2M   ★   SINCE 1998', '전병도   ★   네트워크 · 통신   ◆   임베디드 · 펌웨어   ◆   디지털 사이니지 · CMS   ◆   M2M   ★   SINCE 1998', 'BILL JEON   ★   网络 · 通信   ◆   嵌入式 · 固件   ◆   数字标牌 · CMS   ◆   M2M   ★   SINCE 1998');
  const ledBuild = () => {
    const s = ledMsg || defMsg(), c = document.createElement('canvas'); let g = c.getContext('2d');
    const font = `700 ${ROWS - 5}px 'Plex KR', 'Plex SC', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif`;
    g.font = font; dotW = Math.ceil(g.measureText(s).width) + 4; c.width = dotW; c.height = ROWS;
    g = c.getContext('2d', { willReadFrequently: true }); g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(s, 1, ROWS / 2 + 1);
    const d = g.getImageData(0, 0, dotW, ROWS).data; dots = [];
    for (let x = 0; x < dotW; x++) { const col = []; for (let y = 0; y < ROWS; y++) if (d[(y * dotW + x) * 4 + 3] > 105) col.push(y); dots.push(col); }
    led.setAttribute('aria-label', s);
  };
  const ledSize = () => {
    [G, LW, LH] = fit(led); const p = LH / ROWS, d = Math.min(2, devicePixelRatio || 1);
    sprite = ['#262b39', ledCol].map(col => { const c = document.createElement('canvas'); c.width = c.height = Math.ceil(p * d); const g = c.getContext('2d'); g.scale(d, d); g.fillStyle = col; g.beginPath(); g.arc(p / 2, p / 2, p * .39, 0, 7); g.fill(); return c; });
  };
  const ledDraw = dt => {
    off += dt * 26; const p = LH / ROWS, n = Math.ceil(LW / p), gap = 14, span = Math.max(dotW + gap, 1), base = Math.floor(off);
    G.clearRect(0, 0, LW, LH);
    for (let x = 0; x < n; x++) {
      const col = dots[(x + base) % span] || [];
      for (let y = 0, k = 0; y < ROWS; y++) { const on = col[k] === y; if (on) k++; G.drawImage(sprite[on ? 1 : 0], x * p, y * p, p, p); }
    }
  };
  const ledOnce = loop(led, ledDraw);
  const ledAll = () => { ledBuild(); ledSize(); ledOnce(); };
  onLang.push(() => { $('#ledtext').placeholder = L('Type a message', '원하는 문구를 입력하세요', '请输入文字'); ledAll(); });
  $('#ledform').onsubmit = e => { e.preventDefault(); ledMsg = $('#ledtext').value.trim() || null; off = 0; ledAll(); };
  $$('.cols button').forEach(b => b.onclick = () => { ledCol = b.dataset.c; press($$('.cols button'), b); ledSize(); ledOnce(); });

  /* ---------- count-up ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; io.unobserve(e.target); if (!moving) return;
    const b = e.target, n = +b.dataset.n, t0 = performance.now();
    const f = t => { const k = Math.min(1, (t - t0) / 1300); b.textContent = Math.round(n * (1 - (1 - k) ** 3)).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), { threshold: .6 });
  $$('[data-n]').forEach(b => io.observe(b));

  /* ---------- oscilloscope ---------- */
  const scope = $('#scope'); let wave = 'sine', ph = 0, S, SW, SH;
  const fn = { sine: x => Math.sin(x * 2 * Math.PI), square: x => ((x % 1) + 1) % 1 < .5 ? 1 : -1, tri: x => { const u = (((x + .25) % 1) + 1) % 1; return u < .5 ? 4 * u - 1 : 3 - 4 * u; } };
  const scopeDraw = dt => {
    const f = +$('#freq').value, a = +$('#amp').value, W = SW, H = SH; ph += dt * .35;
    S.clearRect(0, 0, W, H); S.lineWidth = 1; S.strokeStyle = '#1d4a38'; S.beginPath();
    for (let i = 1; i < 10; i++) { S.moveTo(i * W / 10, 0); S.lineTo(i * W / 10, H); }
    for (let i = 1; i < 8; i++) { S.moveTo(0, i * H / 8); S.lineTo(W, i * H / 8); }
    S.stroke(); S.strokeStyle = '#3c8265'; S.beginPath(); S.moveTo(0, H / 2); S.lineTo(W, H / 2); S.moveTo(W / 2, 0); S.lineTo(W / 2, H); S.stroke();
    /* 10 divisions = 1 ms wide, 1.5 V per vertical division */
    S.beginPath();
    for (let x = 0; x <= W; x++) { const y = H / 2 - fn[wave](x / W * f + ph) * a / 1.5 * H / 8; x ? S.lineTo(x, y) : S.moveTo(x, y); }
    S.lineJoin = 'round'; S.strokeStyle = 'rgba(70,224,138,.25)'; S.lineWidth = 9; S.stroke(); S.strokeStyle = '#6bffac'; S.lineWidth = 2.5; S.stroke();
    S.fillStyle = '#b7f5d2'; S.font = "600 13px 'Plex KR', sans-serif"; S.fillText('CH1  1.5 V/div', 12, 20); S.fillText('100 µs/div', 12, H - 10);
  };
  const scopeOnce = loop(scope, scopeDraw);
  const knob = () => { $('#freqo').textContent = (+$('#freq').value).toFixed(1) + ' kHz'; $('#ampo').textContent = (+$('#amp').value).toFixed(1) + ' V'; scopeOnce(); };
  $('#freq').oninput = $('#amp').oninput = knob;
  $$('.seg button').forEach(b => b.onclick = () => { wave = b.dataset.w; press($$('.seg button'), b); scopeOnce(); });

  /* ---------- network failover ---------- */
  const up = { a: true, b: true };
  const net = () => {
    const via = up.a ? 'a' : up.b ? 'b' : null;
    for (const k of ['a', 'b']) {
      $('#l' + k).setAttribute('class', (up[k] ? '' : 'dead') + (via === k ? ' live' : ''));
      const b = $('#c' + k), n = k.toUpperCase(); b.classList.toggle('off', !up[k]);
      b.textContent = up[k] ? L(`Cut line ${n}`, `회선 ${n} 끊기`, `切断线路${n}`) : L(`Repair line ${n}`, `회선 ${n} 복구`, `修复线路${n}`);
    }
    $('#netstat').textContent = !via ? L('Both lines are down. The bus plays its stored content.', '두 회선이 모두 끊겼습니다. 버스는 저장된 콘텐츠를 재생합니다.', '两条线路均已中断，公交车将播放本地存储的内容。')
      : via === 'a' ? (up.b ? L('Normal: content travels over line A.', '정상: 회선 A로 콘텐츠를 보냅니다.', '正常：内容通过线路A传输。') : L('Line A is working. The spare line needs repair.', '회선 A는 정상입니다. 예비 회선은 복구가 필요합니다.', '线路A正常，备用线路需要修复。'))
      : L('Line A is down, so traffic moved to line B.', '회선 A가 끊겨 회선 B로 우회했습니다.', '线路A中断，已切换到线路B。');
  };
  $('#ca').onclick = () => { up.a = !up.a; net(); }; $('#cb').onclick = () => { up.b = !up.b; net(); };
  onLang.push(net);

  /* ---------- signage playlist ---------- */
  const emo = n => `<img class="emo" src="profile/emoji/${n}.webp" alt="" width="46" height="46">`;
  const slides = () => [
    emo('bus') + `<span><small>${L('Next stop', '다음 정류장', '下一站')}</small>${L('City Hall', '시청 앞', '市政厅')}</span>`,
    emo('sun') + `<span><small>${L('Sample weather', '예시 날씨', '示例天气')}</small>${L('Partly sunny', '구름 조금', '局部多云')} 21°</span>`,
    emo('coffee') + `<span><small>${L('Sample advert', '예시 광고', '示例广告')}</small>${L('Coffee, 20% off', '커피 20% 할인', '咖啡八折')}</span>`
  ];
  const pb = $$('#playlist button'); let sl = 0, hold = 0;
  const play = i => { sl = i; press(pb, pb[i]); $$('.scr').forEach(s => { s.className = 'scr s' + i; s.innerHTML = slides()[i]; }); };
  pb.forEach((b, i) => b.onclick = () => { hold = Date.now() + 9000; play(i); });
  setInterval(() => { if (moving && !document.hidden && Date.now() > hold) play((sl + 1) % 3); }, 4000);
  onLang.push(() => play(sl));

  /* ---------- blind-spot detection ---------- */
  const dist = $('#dist'); let bt = 0, manual = false, zone = 0;
  const bsd = () => {
    const d = +dist.value, z = d < 3.5 ? 1 : d < 6.5 ? 2 : 3;
    $('#man').style.left = 26 + d * 6.6 + '%'; $('#disto').textContent = d.toFixed(1) + ' m';
    if (z !== zone) { zone = z; $('#yard').dataset.z = z; bsdText(); }
  };
  const bsdText = () => { $('#bsdstat').textContent = [, L('🚨 Danger: stop the vehicle', '🚨 위험: 차량을 정지하세요', '🚨 危险：请立即停车'), L('⚠️ Caution: a worker is close', '⚠️ 주의: 작업자가 가까이 있습니다', '⚠️ 注意：作业人员距离较近'), L('✅ Safe: outside the detection area', '✅ 안전: 감지 구역 밖입니다', '✅ 安全：位于监测区域之外')][zone]; };
  dist.oninput = () => { manual = true; bsd(); };
  loop($('#yard'), dt => { if (manual) return; bt += dt; dist.value = 5.5 + 4 * Math.cos(bt * .5); bsd(); });
  onLang.push(() => { bsd(); bsdText(); });

  /* ---------- career filter and timeline ---------- */
  const jobs = $$('.job'), fb = $$('.filters button'), line = $('#line');
  const count = () => { const n = jobs.filter(j => !j.hidden).length; $('#count').textContent = L(`${n} of ${jobs.length} positions`, `전체 ${jobs.length}곳 중 ${n}곳`, `共${jobs.length}家，显示${n}家`); };
  const light = () => {
    const r = line.getBoundingClientRect(), y = innerHeight * .62;
    line.style.setProperty('--p', Math.max(0, Math.min(1, (y - r.top - 30) / (r.height - 60))).toFixed(4));
    jobs.forEach(j => j.hidden || j.classList.toggle('lit', j.getBoundingClientRect().top + 30 < y));
  };
  fb.forEach(b => b.onclick = () => {
    const f = b.dataset.f, apply = () => { press(fb, b); jobs.forEach(j => { j.hidden = f !== 'all' && !j.dataset.tags.split(' ').includes(f); }); count(); light(); };
    moving && document.startViewTransition ? document.startViewTransition(apply) : apply();
  });
  onLang.push(count);

  /* ---------- navigation highlight ---------- */
  const links = $$('.top nav a'), secs = links.map(a => $(a.getAttribute('href')));
  let now = -2;
  const where = () => { let k = -1; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * .4) k = i; }); if (k === now) return; now = k; links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); const n = $('.top nav'); n.scrollLeft = k < 0 ? 0 : links[k].offsetLeft - n.offsetLeft - (n.clientWidth - links[k].offsetWidth) / 2; };
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; light(); where(); }); } }, { passive: true });

  /* ---------- project video: loads and plays only when visible ---------- */
  const vid = $('#gsma video'); let vSeen = false;
  const vPlay = () => { if (vSeen && moving) { if (!vid.src) vid.src = vid.dataset.src; vid.play().catch(() => {}); } else vid.pause(); };
  new IntersectionObserver(e => { vSeen = e[e.length - 1].isIntersecting; vPlay(); }, { threshold: .3 }).observe(vid);
  onMove.push(vPlay);

  /* ---------- language ---------- */
  const langs = $$('.langs button');
  const setLang = l => {
    lang = l; root.lang = l === 'zh' ? 'zh-CN' : l;
    document.title = L('B.D. Jeon | Technology Profile', '전병도 | 기술 프로필', 'Bill Jeon | 技术简介');
    $('#page-description').content = L('Technology profile of B.D. Jeon, with 26+ years of experience across networks, communications, embedded systems and technical operations.', '네트워크·통신·임베디드 시스템 분야에서 26년 이상의 실무 경험을 쌓아온 전병도의 기술 프로필입니다.', 'Bill Jeon的技术简介，在网络、通信和嵌入式系统领域拥有26年以上实务经验。');
    $$('img[data-alt-en]').forEach(i => { i.alt = L(i.dataset.altEn, i.dataset.altKo, i.dataset.altZh); });
    press(langs, langs.find(b => b.dataset.lang === l));
    $('#gsma').href = 'GSMA/?lang=' + l;
    motionLabel(); onLang.forEach(f => f()); light(); where();
  };
  langs.forEach(b => b.onclick = () => { store.set('lang', b.dataset.lang); setLang(b.dataset.lang); loadFont(); });
  /* redraw the LED text once the web font for this language has arrived */
  const loadFont = () => { if (document.fonts) document.fonts.load(lang === 'zh' ? "700 20px 'Plex SC'" : "700 20px 'Plex KR'", L('B', '전병도', '网络')).then(ledAll, () => {}); };
  const resize = () => { [S, SW, SH] = fit(scope); scopeOnce(); ledSize(); ledOnce(); light(); };
  let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; resize(); } });

  const q = new URLSearchParams(location.search).get('lang'), saved = store.get('lang');
  [S, SW, SH] = fit(scope); knob();
  setLang(['ko', 'en', 'zh'].includes(q) ? q : ['ko', 'en', 'zh'].includes(saved) ? saved : 'ko');
  setMotion(moving);
  loadFont();
})();

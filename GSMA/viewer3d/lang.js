/* 3D 뷰어 문구: 한국어 · English · 中文(普通话) */
(function () {
  const L = {
    ko: {
      title: 'GSMA 3D 스윙 뷰어', sub: '3D 스윙 뷰어', back: '분석 결과 보기', loading: '3D 화면을 불러오는 중입니다…', fail: '3D 화면을 불러오지 못했습니다:',
      hint: '드래그: 회전 · 휠/두 손가락: 확대 · 오른쪽 드래그/Shift+드래그: 이동 · 더블클릭: 시점 초기화', stage: '3D 스윙 화면', lang: '언어 선택',
      views: '시점', front: '정면', dtl: '후방', side: '타깃 쪽', vback: '뒤', top: '위', face: '클로즈업',
      player: '선수', model: '인물 모델', auto: '선수 성별 자동', playback: '재생', play: '재생', pause: '일시정지', speed: '속도', real: '실제 속도', frame: '재생 위치', time: '어드레스 기준 {t}초 (실제 시간)',
      phases: '단계로 이동 (P1~P13)', show: '표시', trail: '클럽헤드 궤적', rotate: '자동 회전', driver: '드라이버', iron: '아이언', tempo: '템포', slow: '슬로모션 영상 ×{k}',
      names: { aaron: 'Aaron Rai', tiger: 'Tiger Woods', ryu: '류해란', korda: 'Nelly Korda' },
      aboutH: '이 화면은 어떻게 만들었나요?',
      about1: '<b>동작:</b> 영상에서 찾은 어깨·팔꿈치·손목·골반 위치와 샤프트 각도에 맞춰 사람 뼈대 모델을 움직였습니다. 어깨·팔꿈치·손목·쇄골이 사람의 관절 가동 범위를 넘지 않고, 두 손이 그립에서 떨어지지 않고, 팔이 몸통이나 머리를 뚫지 않도록 계산했습니다. ‘실제 속도’는 슬로모션 배율을 되돌린 시간입니다.',
      about2: '<b>추정한 부분:</b> Tiger Woods는 영상에 정면과 후방 화면이 함께 있어 앞뒤 깊이까지 영상에 맞췄습니다. 나머지 세 선수는 정면 영상뿐이라, 앞뒤 깊이와 몸통 회전은 정면에서 보이는 모습과 Tiger의 움직임을 참고해 추정했습니다. 30fps 영상인 Aaron Rai와 류해란은 다운스윙 프레임이 적어 프레임 사이를 부드럽게 이었습니다. 발동작과 시선은 일반적인 값이고, 클럽헤드는 어드레스와 임팩트에서 공에 맞도록 보정했습니다. 이 화면의 각도는 측정값이 아니므로, 수치는 분석 결과를 보세요.',
      about3: '<b>인물:</b> 선수 본인의 얼굴과 체형이 아니라 일반 남녀 모델입니다.',
      credit: '인물: Microsoft Rocketbox (MIT License, © 2020 Microsoft), 의상 색과 모자·장갑은 수정 · 배경: Poly Haven “Lythwood Field” (CC0) · 3D 엔진: three.js (MIT)'
    },
    en: {
      title: 'GSMA 3D Swing Viewer', sub: '3D Swing Viewer', back: 'See the analysis', loading: 'Loading the 3D scene…', fail: 'The 3D scene could not be loaded:',
      hint: 'Drag: rotate · Wheel or pinch: zoom · Right-drag or Shift+drag: move · Double-click: reset view', stage: '3D swing scene', lang: 'Choose language',
      views: 'View', front: 'Front', dtl: 'Down the line', side: 'Target side', vback: 'Back', top: 'Top', face: 'Close-up',
      player: 'Player', model: 'Figure', auto: 'Match the player', playback: 'Playback', play: 'Play', pause: 'Pause', speed: 'Speed', real: 'Real speed', frame: 'Playback position', time: '{t} s from address (real time)',
      phases: 'Jump to a position (P1–P13)', show: 'Display', trail: 'Clubhead path', rotate: 'Auto rotate', driver: 'Driver', iron: 'Iron', tempo: 'Tempo', slow: 'Slow-motion video ×{k}',
      names: { aaron: 'Aaron Rai', tiger: 'Tiger Woods', ryu: 'Haeran Ryu', korda: 'Nelly Korda' },
      aboutH: 'How was this made?',
      about1: '<b>Motion:</b> A human skeleton model follows the shoulder, elbow, wrist and hip positions and the shaft angle found in the video. The calculation keeps shoulders, elbows, wrists and collarbones within human range, both hands on the grip, and the arms clear of the trunk and head. “Real speed” removes the slow-motion factor.',
      about2: '<b>What is estimated:</b> The Tiger Woods video shows both the front and the down-the-line view, so depth follows the video. The other three have a front view only, so depth and trunk rotation are estimated from the front view and Tiger’s movement. Aaron Rai and Haeran Ryu were filmed at 30 fps with few downswing frames, so the motion between frames is smoothed. Footwork and gaze are generic, and the clubhead is adjusted to meet the ball at address and impact. Angles here are not measurements. For numbers, see the analysis.',
      about3: '<b>Figures:</b> These are generic male and female models, not the players’ own faces or builds.',
      credit: 'Figures: Microsoft Rocketbox (MIT License, © 2020 Microsoft), with changed clothing colours, caps and gloves · Background: Poly Haven “Lythwood Field” (CC0) · 3D engine: three.js (MIT)'
    },
    zh: {
      title: 'GSMA 3D 挥杆查看器', sub: '3D 挥杆查看器', back: '查看分析结果', loading: '正在加载 3D 画面…', fail: '无法加载 3D 画面：',
      hint: '拖动：旋转 · 滚轮或双指：缩放 · 右键拖动或 Shift+拖动：平移 · 双击：重置视角', stage: '3D 挥杆画面', lang: '选择语言',
      views: '视角', front: '正面', dtl: '后方', side: '目标侧', vback: '背面', top: '俯视', face: '特写',
      player: '球员', model: '人物模型', auto: '按球员性别', playback: '播放', play: '播放', pause: '暂停', speed: '速度', real: '实际速度', frame: '播放位置', time: '距准备姿势 {t} 秒（实际时间）',
      phases: '跳到指定阶段（P1～P13）', show: '显示', trail: '杆头轨迹', rotate: '自动旋转', driver: '一号木', iron: '铁杆', tempo: '节奏', slow: '慢动作视频 ×{k}',
      names: { aaron: 'Aaron Rai', tiger: 'Tiger Woods', ryu: '柳海兰', korda: 'Nelly Korda' },
      aboutH: '这个画面是如何制作的？',
      about1: '<b>动作：</b>人体骨骼模型按照视频中找到的肩、肘、腕、髋位置和杆身角度运动。计算时保证肩、肘、腕和锁骨不超出人体关节活动范围，双手不离开握把，手臂不穿过躯干或头部。“实际速度”是还原慢动作倍率后的时间。',
      about2: '<b>估算部分：</b>Tiger Woods 的视频同时包含正面和后方画面，因此前后深度也与视频一致。其他三位球员只有正面视频，前后深度和躯干旋转根据正面画面并参考 Tiger 的动作估算。Aaron Rai 和柳海兰的视频为 30fps，下杆帧数较少，因此对帧与帧之间做了平滑衔接。脚步和视线采用一般数值，杆头在准备姿势和击球时校正到与球对齐。此画面的角度并非测量值，数值请查看分析结果。',
      about3: '<b>人物：</b>画面使用通用的男女模型，并非球员本人的面容和体型。',
      credit: '人物：Microsoft Rocketbox (MIT License, © 2020 Microsoft)，服装颜色、帽子和手套有修改 · 背景：Poly Haven “Lythwood Field” (CC0) · 3D 引擎：three.js (MIT)'
    }
  };
  const html = { ko: 'ko', en: 'en', zh: 'zh-CN' }, q = new URLSearchParams(location.search), nav = (navigator.language || 'ko').toLowerCase();
  let saved = null; try { saved = localStorage.getItem('gsma-lang'); } catch { /* 저장 불가 환경 */ }
  let lang = [q.get('lang'), saved, nav.startsWith('zh') ? 'zh' : nav.startsWith('ko') ? 'ko' : 'en'].find((l) => L[l]);
  const G = window.GSMA_LANG = {
    t: (k) => L[lang][k],
    set(l) { if (!L[l]) return; lang = l; try { localStorage.setItem('gsma-lang', l); } catch { /* 무시 */ } try { q.set('lang', l); history.replaceState(null, '', '?' + q); } catch { /* 무시 */ } },
    apply() {
      document.documentElement.lang = html[lang]; document.title = L[lang].title;
      document.querySelectorAll('[data-t]').forEach((e) => { e.innerHTML = L[lang][e.dataset.t]; });
      document.querySelectorAll('[data-ta]').forEach((e) => e.setAttribute('aria-label', L[lang][e.dataset.ta]));
      document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang));
      document.querySelectorAll('a[data-to]').forEach((a) => { a.href = `../index.html?lang=${lang}#${a.dataset.to}`; });
    }
  };
  if (q.get('embed')) document.documentElement.classList.add('embed');
  G.apply();
})();

(() => {
  // v2: the simulator lives inside the Monitor detail panel.
  const panel = document.querySelector('#deviceDetail');
  const view = document.querySelector('[data-view="devices"]');
  const select = $('#previewDevice');
  const status = $('#previewStatus');
  const stage = $('#previewStage');
  const mediaLayer = $('#previewMedia');
  const widgetLayer = $('#previewWidgets');
  const sound = $('#previewSound');
  const players = [];
  let widgetViews = [];
  let plan = null;
  let mediaKey = null;
  let widgetKey = null;
  let run = 0;
  let pollTimer;
  let controller;
  let muted = true;

  function stopPlayback() {
    players.splice(0).forEach(stop => stop());
    mediaLayer.replaceChildren();
    widgetLayer.replaceChildren();
    widgetViews = [];
    plan = mediaKey = widgetKey = null;
  }

  function place(element, x, y, width, height, z) {
    Object.assign(element.style, {left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`, zIndex: z});
  }

  function renderRegion(region, getItems) {
    const box = document.createElement('div');
    box.className = 'monitor-preview-region';
    place(box, region.x_percent, region.y_percent, region.width_percent, region.height_percent, region.z_index);
    mediaLayer.append(box);
    let index = 0;
    let timer;
    let current;
    let stopped = false;

    function release() {
      clearTimeout(timer);
      if (current instanceof HTMLMediaElement) {
        current.pause();
        current.onended = current.onerror = current.onplaying = current.onwaiting = null;
        current.removeAttribute('src');
        current.load();
      } else if (current) {
        current.onload = current.onerror = null;
        current.removeAttribute('src');
      }
      current = null;
      box.replaceChildren();
    }

    function playNext() {
      release();
      if (stopped) return;
      const items = getItems();
      if (!items.length) { box.textContent = '편성된 미디어 없음'; return; }
      const item = items[index++ % items.length];
      function unavailable() {
        release();
        box.textContent = '미디어를 재생할 수 없습니다';
        timer = setTimeout(playNext, 3000);
      }
      if (item.media_type === 'image') {
        current = document.createElement('img');
        current.alt = item.file_name || '';
        current.onload = () => {
          clearTimeout(timer);
          timer = setTimeout(playNext, (item.duration_seconds || 10) * 1000);
        };
      } else {
        current = document.createElement(item.media_type === 'audio' ? 'audio' : 'video');
        current.autoplay = true;
        current.muted = muted;
        current.playsInline = true;
        current.controls = item.media_type === 'audio';
        current.onended = playNext;
        current.onplaying = () => clearTimeout(timer);
        current.onwaiting = () => { clearTimeout(timer); timer = setTimeout(unavailable, 30000); };
      }
      current.onerror = unavailable;
      timer = setTimeout(unavailable, 30000);
      current.src = item.download_url;
      box.append(current);
    }
    players.push(() => { stopped = true; release(); });
    playNext();
  }

  function widgetText(widget) {
    const cfg = widget.configuration;
    const data = widget.data || {};
    if (widget.kind === 'clock') {
      const format = {timeZone: cfg.timezone, month: '2-digit', day: '2-digit', year: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'};
      if (cfg.show_seconds) format.second = '2-digit';
      return new Intl.DateTimeFormat('ko-KR', format).format(new Date());
    }
    const stale = Date.now() - +serverDate(widget.fetched_at) > cfg.stale_seconds * 1000 ? ' · 정보 갱신 지연' : '';
    if (widget.kind === 'weather') {
      if (data.temperature_c == null) return `${cfg.location} · 날씨 정보 없음`;
      return `${cfg.location}  ${data.condition}  ${data.temperature_c}℃  습도 ${data.humidity}%${stale}\nWeather data by Open-Meteo.com · https://open-meteo.com/ · CC BY 4.0`;
    }
    if (!data.items?.length) return '뉴스 정보 없음';
    const index = Math.floor(performance.now() / 1000 / (cfg.item_seconds || 8)) % data.items.length;
    return `${data.source || '뉴스'} · ${data.items[index].title}${stale}`;
  }

  function updateWidgetText() {
    for (const [widget, element] of widgetViews) {
      try { element.textContent = widgetText(widget); }
      catch { element.textContent = '위젯 정보 없음'; }
    }
  }

  function render(next) {
    plan = next;
    const urgent = next.items.some(item => item.priority === 'urgent');
    const split = !urgent && next.layout?.enabled;
    if (mediaKey !== next.manifest_version) {
      mediaKey = next.manifest_version;
      players.splice(0).forEach(stop => stop());
      mediaLayer.replaceChildren();
      const [width, height] = (split ? next.layout.aspect_ratio : '16:9').split(':').map(Number);
      stage.style.setProperty('--preview-ratio', width > 0 && height > 0 ? width / height : 16 / 9);
      if (split) {
        for (const region of next.layout.regions) {
          renderRegion(region, () => plan.layout.regions.find(row => row.id === region.id)?.items || []);
        }
      } else {
        renderRegion({x_percent: 0, y_percent: 0, width_percent: 100, height_percent: 100, z_index: 1},
          () => urgent ? plan.items.filter(item => item.priority === 'urgent') : plan.items);
      }
    }
    widgetLayer.hidden = urgent;
    if (widgetKey !== next.widget_version) {
      widgetKey = next.widget_version;
      widgetLayer.replaceChildren();
      widgetViews = (next.widgets || []).map(widget => {
        const cfg = widget.configuration;
        const element = document.createElement('div');
        element.className = 'monitor-preview-region monitor-preview-widget';
        place(element, cfg.x, cfg.y, cfg.width, cfg.height, cfg.z);
        Object.assign(element.style, {color: cfg.foreground, background: cfg.background, fontSize: `${cfg.font_size / 12}cqw`});
        widgetLayer.append(element);
        return [widget, element];
      });
    }
    updateWidgetText();
  }

  async function poll(id, generation, announce = false) {
    controller = new AbortController();
    try {
      const next = await api(`/devices/${id}/screen-preview`, {signal: controller.signal, cache: 'no-store'});
      if (generation !== run) return;
      render(next);
      const lastSeen = next.last_seen_at ? ` · 최근 연결 ${serverDate(next.last_seen_at).toLocaleString()}` : '';
      const online = next.device_status === 'online' ? '온라인' : '오프라인';
      status.textContent = `시뮬레이션 · 실제 기기 ${online}${lastSeen} · 편성 확인 ${serverDate(next.generated_at).toLocaleTimeString()}`;
    } catch (error) {
      if (generation !== run) return;
      status.textContent = plan ? `편성 갱신 실패 · 마지막 편성 재생 중 (${error.message})` : `편성을 불러올 수 없습니다 (${error.message})`;
    } finally {
      if (generation === run) pollTimer = setTimeout(() => poll(id, generation), 5000);
    }
  }

  function restart(announce = false) {
    run++;
    clearTimeout(pollTimer);
    controller?.abort();
    stopPlayback();
    if (panel.hidden || view.hidden || !state.token || !select.value) {
      status.textContent = '미리 볼 모니터를 선택하세요.';
      return;
    }
    status.textContent = '모니터 편성을 불러오는 중…';
    poll(select.value, run, announce);
  }

  document.addEventListener('cms:devices-updated', () => {
    const selected = select.value;
    select.replaceChildren(new Option('모니터 선택', ''), ...state.devices.map(device =>
      new Option(`${device.display_name} (${device.device_code || device.id})`, device.id)));
    select.value = state.devices.some(device => device.id === selected) ? selected : '';
    if (selected !== select.value) restart();
  });
  document.addEventListener('cms:view-changed', () => restart());
  select.addEventListener('change', () => restart(true));
  sound.addEventListener('click', () => {
    muted = !muted;
    sound.textContent = muted ? '소리 켜기' : '소리 끄기';
    sound.setAttribute('aria-pressed', String(!muted));
    mediaLayer.querySelectorAll('video, audio').forEach(media => {
      media.muted = muted;
      if (!muted && media.paused) media.play().catch(() => {});
    });
  });
  document.addEventListener('cms:device-detail-toggled', () => restart());
  setInterval(updateWidgetText, 1000);
})();

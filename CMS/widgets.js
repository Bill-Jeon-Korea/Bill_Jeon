(() => {
  const panel = document.createElement('section');
  panel.className = 'layout-widgets';
  panel.innerHTML = `
    <div class="content-grid form-and-list">
      <section class="panel"><h2>위젯 설정</h2>
        <form id="widgetForm" class="form-stack">
          <input name="id" type="hidden">
          <label>이름<input name="name" required maxlength="160"></label>
          <label>종류<select name="kind"><option value="clock">현재시간</option><option value="weather">날씨</option><option value="rss">RSS 뉴스</option></select></label>
          <label>대상 그룹 또는 모니터<select name="target" required></select></label>
          <label><input name="active" type="checkbox" checked> 사용</label>
          <div data-kind="clock"><label>시간대<input name="timezone" value="Asia/Seoul"></label><label><input name="show_seconds" type="checkbox"> 초 표시</label></div>
          <div data-kind="weather" hidden><label>지역명<input name="location" value="서울"></label><label>위도<input name="latitude" type="number" step="any" min="-90" max="90" value="37.5665"></label><label>경도<input name="longitude" type="number" step="any" min="-180" max="180" value="126.978"></label><p class="help">로컬 개발용 Open-Meteo 연결입니다. 상업 운영 시 제공처의 상업용 이용 조건에 맞게 전환하세요.</p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a></div>
          <div data-kind="rss" hidden><label>RSS HTTPS 주소<input name="rss_url" type="url" placeholder="https://제공처/뉴스.xml"></label><label>출처명<input name="source_name" value="뉴스"></label><label>기사 수<input name="item_count" type="number" min="1" max="30" value="10"></label><label>기사 전환 시간(초)<input name="item_seconds" type="number" min="3" max="120" value="8"></label><p class="help">매장 화면 표시가 허용된 RSS를 등록하세요. 내부 주소와 리다이렉트는 지원하지 않습니다.</p></div>
          <label>수집 주기(초)<input name="refresh_seconds" type="number" min="300" max="86400" value="900"></label>
          <label>오래된 정보 기준(초)<input name="stale_seconds" type="number" min="300" max="604800" value="7200"></label>
          <label>왼쪽 위치(%)<input name="x" type="number" step="0.1" min="0" max="99.9" value="0"></label>
          <label>위쪽 위치(%)<input name="y" type="number" step="0.1" min="0" max="99.9" value="0"></label>
          <label>너비(%)<input name="width" type="number" step="0.1" min="0.1" max="100" value="100"></label>
          <label>높이(%)<input name="height" type="number" step="0.1" min="0.1" max="100" value="12"></label>
          <label>겹침 순서<input name="z" type="number" min="1" max="100" value="10"></label>
          <label>글자 크기<input name="font_size" type="number" min="10" max="120" value="28"></label>
          <label>글자색<input name="foreground" type="color" value="#ffffff"></label><label>배경색<input name="background" type="color" value="#16304a"></label>
          <button type="submit">위젯 저장 및 적용</button><button type="button" id="newWidget" class="secondary">새 위젯 작성</button>
        </form>
      </section>
      <section class="panel"><h2>화면 미리보기</h2><p class="help">재생 영역 위에 겹쳐 표시됩니다. 같은 대상의 위젯을 함께 표시합니다. 긴급 광고 중에는 위젯이 숨겨집니다.</p><div id="widgetPreview" style="position:relative;aspect-ratio:16/9;background:#111;overflow:hidden"></div><p class="help">위치·크기 확인용 미리보기입니다. 실제 글자 크기는 기기 해상도에 따라 다릅니다.</p><h2>위젯 목록</h2><div id="widgetList"></div></section>
    </div>`;
  (document.querySelector('#layoutWidgetsHost') || document.querySelector('.workspace')).append(panel);
  const form = document.querySelector('#widgetForm');
  let widgets = [];
  let busy = false;
  const field = name => form.elements.namedItem(name);
  const typeChanged = () => panel.querySelectorAll('[data-kind]').forEach(el => el.hidden = el.dataset.kind !== field('kind').value);
  function preview() {
    const host = document.querySelector('#widgetPreview'); host.replaceChildren();
    const current = Object.fromEntries(new FormData(form));
    // v2: show the group's playback regions underneath, so ad/widget overlap is visible here.
    if (String(current.target || '').startsWith('group:')) {
      const layout = state.layouts.find(l => l.group_id === current.target.slice(6));
      for (const r of (layout?.enabled ? layout.regions : [])) {
        const zone = document.createElement('div');
        zone.textContent = `영역 ${r.name} · ${state.playlists.find(p => p.id === r.playlist_id)?.name || '미지정'}`;
        Object.assign(zone.style, {position:'absolute',left:`${r.x_percent}%`,top:`${r.y_percent}%`,width:`${r.width_percent}%`,height:`${r.height_percent}%`,border:'1px dashed #6f86c9',color:'#8ea3d9',fontSize:'12px',padding:'4px',zIndex:0});
        host.append(zone);
      }
    }
    const other = widgets.filter(w => w.id !== current.id && w.active && `${w.configuration.group_id ? 'group' : 'device'}:${w.configuration.group_id || w.configuration.device_id}` === current.target);
    const samples = other.map(w => ({ ...w.configuration, name: w.name })); samples.push(current);
    for (const cfg of samples) {
      const box = document.createElement('div'); box.textContent = cfg.name || '위젯';
      Object.assign(box.style, {position:'absolute',left:`${Number(cfg.x)}%`,top:`${Number(cfg.y)}%`,width:`${Number(cfg.width)}%`,height:`${Number(cfg.height)}%`,color:cfg.foreground,background:cfg.background,display:'grid',placeItems:'center',overflow:'hidden',zIndex:cfg.z}); host.append(box);
    }
  }
  function populateTargets() {
    const select = field('target'), selected = select.value;
    const choices = [...state.groups.map(g => [`group:${g.id}`, `그룹 · ${g.name}`]), ...state.devices.map(d => [`device:${d.id}`, `모니터 · ${d.display_name}`])];
    select.replaceChildren(new Option('대상 선택', ''), ...choices.map(([v,t]) => new Option(t,v)));
    if (choices.some(([v]) => v === selected)) select.value = selected;
  }
  window.refreshWidgets = async () => {
    if (busy || !state.user) return;
    busy = true;
    try {
      widgets = await api(`/widgets?tenant_id=${state.user.tenant_id}`); populateTargets();
      const list = document.querySelector('#widgetList'); list.replaceChildren();
      const reports = document.createElement('p'); reports.className='help';
      reports.textContent=state.devices.map(d=>`${d.display_name}: ${d.widget_report ? `${d.widget_report.status} (${d.widget_report.count}개, ${serverDate(d.widget_report.received_at).toLocaleString()})` : '위젯 적용 보고 대기'}`).join(' / ');
      list.append(reports);
      for (const w of widgets) {
        const row = document.createElement('article'); row.className = 'panel';
        const title = document.createElement('strong'); title.textContent = `${w.name} · ${w.kind} · ${w.active ? '사용' : '중지'}`;
        const text = document.createElement('p');
        const d = w.data || {};
        text.textContent = `${w.fetched_at ? serverDate(w.fetched_at).toLocaleString() : '수집 대기'} · ${w.error || (w.kind === 'clock' ? '기기 시계 사용' : w.kind === 'weather' && d.temperature_c != null ? `${d.temperature_c}℃ ${d.condition}` : (d.items || []).map(i=>i.title).join(' / '))}`;
        row.append(title,text);
        for (const [label, action] of [['수정','edit'],['삭제','delete'],['지금 갱신','refresh']]) {
          const button = document.createElement('button'); button.type='button'; button.textContent=label; button.className='secondary';
          button.onclick = async () => {
            if (action === 'edit') {
              form.reset(); field('id').value=w.id; field('name').value=w.name; field('kind').value=w.kind; field('active').checked=w.active;
              for(const [k,v] of Object.entries(w.configuration)) if(field(k)) { if(field(k).type==='checkbox') field(k).checked=v; else field(k).value=v; }
              field('target').value = `${w.configuration.group_id ? 'group' : 'device'}:${w.configuration.group_id || w.configuration.device_id}`; typeChanged(); preview(); successMessage(); return;
            }
            if(action==='delete' && !confirm('이 위젯을 삭제하시겠습니까?')) return;
            button.disabled=true;
            try { const result = await api(`/widgets/${w.id}${action==='refresh'?'/refresh':''}`, {method:action==='delete'?'DELETE':'POST'}); if(result?.error) message(result.error); else successMessage('위젯 설정을 적용했습니다.'); await window.refreshWidgets(); preview(); } catch(e){message(e.message);} finally{button.disabled=false;}
          }; row.append(button);
        }
        list.append(row);
      }
    } finally {busy=false;}
  };
  form.addEventListener('input', () => {typeChanged(); preview();});
  document.querySelector('#newWidget').onclick = () => {form.reset(); field('id').value=''; typeChanged(); preview(); successMessage();};
  form.onsubmit = async event => {
    event.preventDefault(); const cfg = {};
    for(const name of ['x','y','width','height','z','font_size','latitude','longitude','refresh_seconds','stale_seconds','item_count','item_seconds']) cfg[name]=Number(field(name).value);
    for(const name of ['foreground','background','timezone','location','rss_url','source_name']) cfg[name]=field(name).value;
    cfg.show_seconds=field('show_seconds').checked;
    const [scope,id] = field('target').value.split(':'); cfg[scope==='group'?'group_id':'device_id']=id;
    const payload={tenant_id:state.user.tenant_id,name:field('name').value,kind:field('kind').value,active:field('active').checked,configuration:cfg};
    const button=form.querySelector('[type=submit]'); button.disabled=true;
    try { const result=await api(`/widgets${field('id').value?'/'+field('id').value:''}`,{method:field('id').value?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); field('id').value=result.id; successMessage('위젯을 저장했습니다. Player가 다음 동기화 때 적용합니다.'); await window.refreshWidgets(); preview(); } catch(e){message(e.message);} finally{button.disabled=false;}
  };
  if(state.user && state.token) window.refreshWidgets().catch(e=>message(e.message));
  typeChanged(); preview();
})();

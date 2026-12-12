// v2 admin features: dashboard alerts, monitor detail, urgent list/stop,
// screen-layout guidance, layout sub-tabs and the Settings menu.
(() => {
  const fmtTime = (value) => value ? serverDate(value).toLocaleString() : "-";
  const ago = (value) => {
    if (!value) return "연결 기록 없음";
    const minutes = Math.round((Date.now() - +serverDate(value)) / 60000);
    if (minutes < 1) return "방금 전";
    if (minutes < 60) return `${minutes}분 전`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}시간 전`;
    return `${Math.floor(minutes / 1440)}일 전`;
  };
  const bytes = (value) => (value == null ? "보고 없음" : formatFileSize(value));

  // ---------- navigation helpers ----------
  function openDevice(deviceId) {
    activateView("devices");
    showDeviceDetail(deviceId);
  }
  function openLayoutForGroup(groupId, tab = "regions") {
    activateView("layouts");
    selectLayoutTab(tab);
    if (groupId && state.groups.some((g) => g.id === groupId)) {
      const select = $("#layoutGroup");
      select.value = groupId;
      select.dispatchEvent(new Event("change"));
    }
  }
  window.cmsOpenDevice = openDevice;

  document.querySelector(".metrics").addEventListener("click", (event) => {
    const button = event.target.closest("[data-goto]");
    if (!button) return;
    const target = button.dataset.goto;
    if (target === "alerts-offline") {
      activateView("devices");
      $("#deviceFilter").value = "offline";
      $("#deviceFilter").dispatchEvent(new Event("change"));
    } else {
      if (target === "devices") { $("#deviceFilter").value = ""; $("#deviceFilter").dispatchEvent(new Event("change")); }
      activateView(target);
    }
  });

  // ---------- dashboard alerts ----------
  function renderAlerts() {
    const summary = state.summary;
    if (!summary?.alerts) return;
    const a = summary.alerts;
    const groups = [
      { key: "offline", title: "오프라인 모니터", tone: "alert", empty: "모든 모니터가 연결되어 있습니다.",
        items: a.offline_devices.map((d) => ({ label: d.display_name, meta: `${d.device_code || ""} · ${d.last_seen_at ? `마지막 연결 ${ago(d.last_seen_at)}` : "연결 기록 없음"}`, action: () => openDevice(d.id) })) },
      { key: "urgent", title: "지금 송출 중인 긴급 광고", tone: "urgent", empty: "송출 중인 긴급 광고가 없습니다.",
        items: a.active_urgent.map((u) => ({ label: u.name, meta: `${fmtTime(u.end_at)} 종료 예정`, action: () => activateView("urgent") })) },
      { key: "nosource", title: "재생할 편성이 없는 모니터", tone: "warn", empty: "모든 모니터에 재생 편성이 있습니다.",
        items: a.devices_without_source.map((d) => ({ label: d.display_name, meta: "화면 편성·기본 배정 모두 없음", action: () => openDevice(d.id) })) },
      { key: "widget", title: "수집 실패 위젯", tone: "warn", empty: "위젯 수집 오류가 없습니다.",
        items: a.widget_errors.map((w) => ({ label: w.name, meta: w.error, action: () => openLayoutForGroup(null, "widgets") })) },
      { key: "storage", title: "저장공간 부족 (1GB 미만)", tone: "warn", empty: "저장공간이 부족한 모니터가 없습니다.",
        items: a.low_storage.map((d) => ({ label: d.display_name, meta: `여유 ${bytes(d.storage_free_bytes)}`, action: () => openDevice(d.id) })) },
    ];
    const host = $("#alertGroups");
    host.replaceChildren();
    let total = 0;
    for (const group of groups) {
      total += group.key === "urgent" ? 0 : group.items.length;
      const box = document.createElement("article");
      box.className = `alert-group ${group.items.length ? group.tone : "clear"}`;
      const head = document.createElement("header");
      head.innerHTML = `<strong>${escapeHtml(group.title)}</strong><span class="alert-count">${group.items.length}</span>`;
      box.append(head);
      if (!group.items.length) {
        const p = document.createElement("p"); p.className = "help"; p.textContent = group.empty; box.append(p);
      } else {
        const list = document.createElement("ul");
        group.items.slice(0, 8).forEach((item) => {
          const li = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button"; button.className = "alert-item";
          button.innerHTML = `<b>${escapeHtml(item.label)}</b><span>${escapeHtml(item.meta)}</span>`;
          button.addEventListener("click", item.action);
          li.append(button); list.append(li);
        });
        if (group.items.length > 8) {
          const more = document.createElement("li"); more.className = "help"; more.textContent = `외 ${group.items.length - 8}건`; list.append(more);
        }
        box.append(list);
      }
      host.append(box);
    }
    $("#alertsUpdated").textContent = `갱신 ${new Date().toLocaleTimeString()}`;
    const navCount = $("#navAlertCount");
    navCount.hidden = total === 0; navCount.textContent = total;
    const urgentCount = $("#navUrgentCount");
    urgentCount.hidden = a.active_urgent.length === 0; urgentCount.textContent = a.active_urgent.length;
  }

  // ---------- urgent list ----------
  function urgentState(row, now = Date.now()) {
    if (!row.active) return ["중지됨", "stopped"];
    if (now < +serverDate(row.start_at)) return ["예약", "scheduled"];
    if (now >= +serverDate(row.end_at)) return ["종료", "ended"];
    return ["송출 중", "running"];
  }
  function urgentTarget(row) {
    if (row.device_id) return `모니터 · ${state.devices.find((d) => d.id === row.device_id)?.display_name || "삭제된 모니터"}`;
    if (row.group_id) return `그룹 · ${state.groups.find((g) => g.id === row.group_id)?.name || "삭제된 그룹"}`;
    if (row.zone) return `Zone · ${row.zone}`;
    return "전체 모니터";
  }
  function priorityLabel(value) { return value >= 700 ? "높음" : value >= 300 ? "보통" : "낮음"; }
  function renderUrgentList() {
    const filter = $("#urgentFilter").value;
    const order = { running: 0, scheduled: 1, ended: 2, stopped: 3 };
    const rows = state.urgent
      .map((row) => ({ row, st: urgentState(row) }))
      .filter(({ st }) => filter !== "current" || st[1] === "running" || st[1] === "scheduled")
      .sort((x, y) => order[x.st[1]] - order[y.st[1]] || +serverDate(y.row.start_at) - +serverDate(x.row.start_at));
    $("#urgentRows").innerHTML = rows.map(({ row, st }) => {
      const media = state.media.find((m) => m.id === row.media_id);
      const canStop = st[1] === "running" || st[1] === "scheduled";
      return `<tr><td><span class="urgent-state ${st[1]}">${st[0]}</span></td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(media?.name || "-")}</td><td>${escapeHtml(urgentTarget(row))}</td><td>${fmtTime(row.start_at)}<br><span class="help">~ ${fmtTime(row.end_at)}</span></td><td>${priorityLabel(row.priority)} <span class="help">(${row.priority})</span></td><td>${canStop ? `<button type="button" class="danger stop-urgent" data-id="${row.id}" data-name="${escapeHtml(row.name)}">${st[1] === "running" ? "지금 종료" : "예약 취소"}</button>` : ""}</td></tr>`;
    }).join("") || `<tr><td colspan="7">${filter === "current" ? "송출 중이거나 예약된 긴급 광고가 없습니다." : "등록된 긴급 광고가 없습니다."}</td></tr>`;
  }
  $("#urgentFilter").addEventListener("change", renderUrgentList);
  $("#urgentRows").addEventListener("click", async (event) => {
    const button = event.target.closest(".stop-urgent");
    if (!button) return;
    if (!confirm(`긴급 광고 "${button.dataset.name}"을(를) 지금 종료하시겠습니까?\n모니터는 다음 동기화 때 원래 편성으로 돌아갑니다.`)) return;
    button.disabled = true;
    try {
      await api(`/urgent-insertions/${button.dataset.id}`, { method: "DELETE" });
      successMessage("긴급 광고를 종료했습니다.");
      await refresh();
    } catch (error) { message(error.message); button.disabled = false; }
  });

  // ---------- monitor detail ----------
  const detail = $("#deviceDetail");
  const previewSelect = $("#previewDevice");
  let scheduleRun = 0;

  function showDeviceDetail(deviceId) {
    if (!state.devices.some((d) => d.id === deviceId)) return;
    state.selectedDeviceId = deviceId;
    detail.hidden = false;
    previewSelect.value = deviceId;
    previewSelect.dispatchEvent(new Event("change"));
    renderDeviceDetail(true);
    document.querySelectorAll(".device-row").forEach((row) => row.classList.toggle("selected-row", row.dataset.id === deviceId));
    requestAnimationFrame(() => detail.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function hideDeviceDetail() {
    state.selectedDeviceId = null;
    detail.hidden = true;
    previewSelect.value = "";
    document.dispatchEvent(new Event("cms:device-detail-toggled"));
    document.querySelectorAll(".device-row.selected-row").forEach((row) => row.classList.remove("selected-row"));
  }

  function renderDeviceDetail(loadSchedule = false) {
    const device = state.devices.find((d) => d.id === state.selectedDeviceId);
    if (!device) { if (!detail.hidden) hideDeviceDetail(); return; }
    const status = statusFor(device.id);
    const group = state.groups.find((g) => g.id === device.group_id);
    $("#deviceDetailName").textContent = device.display_name;
    $("#deviceDetailSub").textContent = `기기 ID ${device.device_code}${device.zone ? ` · Zone ${device.zone}` : ""}`;
    const memory = device.memory_total_bytes ? `${formatFileSize(device.memory_used_bytes)} / ${formatFileSize(device.memory_total_bytes)}` : "보고 없음";
    const report = device.widget_report ? `${device.widget_report.status} (${device.widget_report.count ?? 0}개, ${fmtTime(device.widget_report.received_at)})` : "보고 대기";
    const info = [
      ["상태", `<span class="badge ${device.status === "online" ? "online" : ""}">${escapeHtml(device.status)}</span>`],
      ["마지막 연결", `${fmtTime(device.last_seen_at)} <span class="help">(${ago(device.last_seen_at)})</span>`],
      ["마지막 재생 완료", fmtTime(device.last_played_at)],
      ["앱 버전", escapeHtml(device.app_version || "보고 없음")],
      ["저장공간 여유", `${escapeHtml(bytes(device.storage_free_bytes))}${device.storage_free_bytes != null && device.storage_free_bytes < 1e9 ? ' <span class="badge override">부족</span>' : ""}`],
      ["메모리 사용", escapeHtml(memory)],
      ["그룹", group ? escapeHtml(group.name) : '<span class="help">그룹 없음 (화면 편성을 받을 수 없음)</span>'],
      ["위젯 적용 보고", escapeHtml(report)],
    ];
    $("#deviceDetailInfo").innerHTML = info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");

    // Priority ladder: what plays now, and why the others do not.
    const s = status || { source: "none", urgent: [] };
    const layout = s.layout;
    const steps = [
      {
        key: "urgent", title: "1. 긴급 광고",
        body: s.urgent.length ? s.urgent.map((u) => `${escapeHtml(u.name)} <span class="help">(${fmtTime(u.end_at)} 종료)</span>`).join("<br>") : '<span class="help">송출 중인 긴급 광고 없음</span>',
        link: s.urgent.length ? '<button type="button" class="secondary small" data-detail-go="urgent">긴급 광고 관리</button>' : "",
      },
      {
        key: "layout", title: `2. 화면 편성${layout?.scope === "device" ? " (기기별 · 이전 방식)" : ""}`,
        body: layout
          ? `${escapeHtml(layout.name)} · ${layout.enabled ? "사용 중" : '<b>꺼짐</b>'} · ${escapeHtml(layout.aspect_ratio)}<ul class="region-list">${layout.regions.map((r) => `<li>영역 ${escapeHtml(r.name)} (${r.width_percent}×${r.height_percent}%) → ${r.playlist_name ? escapeHtml(r.playlist_name) : '<span class="help">플레이리스트 미지정</span>'}</li>`).join("")}</ul>`
          : `<span class="help">${group ? `"${escapeHtml(group.name)}" 그룹에 화면 편성이 없음` : "그룹이 없어 화면 편성 없음"}</span>`,
        link: group ? `<button type="button" class="secondary small" data-detail-go="layout" data-group="${group.id}">화면 편성에서 ${layout ? "수정" : "만들기"}</button>` : '<button type="button" class="secondary small" data-detail-go="groups">그룹 지정하기</button>',
      },
      {
        key: "playlist", title: "3. 플레이리스트 기본 배정",
        body: s.assigned_playlist_name
          ? `${escapeHtml(s.assigned_playlist_name)}${s.assigned_playlist_overridden ? ' <span class="badge override">화면 편성 적용 중이라 미사용</span>' : ""}`
          : '<span class="help">기본 배정 없음</span>',
        link: s.assigned_playlist_id ? `<button type="button" class="secondary small" data-detail-go="playlist" data-playlist="${s.assigned_playlist_id}">플레이리스트 열기</button>` : "",
      },
    ];
    const activeKey = s.source === "urgent" ? "urgent" : (s.source === "group_layout" || s.source === "device_layout") ? "layout" : s.source === "playlist" ? "playlist" : null;
    const [label] = SOURCE_LABELS[s.source] || ["-"];
    $("#deviceDetailSource").innerHTML = `<p class="source-now">지금 재생: ${sourceBadge(s)}</p>
      ${s.source === "none" ? '<p class="notice">재생할 편성이 없습니다. 그룹에 넣고 화면 편성을 만들거나, 플레이리스트 기본 배정을 지정하세요.</p>' : ""}
      <ol class="priority-ladder">${steps.map((step) => `<li class="${step.key === activeKey ? "active" : ""}"><div><b>${step.title}</b>${step.key === activeKey ? ` <span class="source-badge ${SOURCE_LABELS[s.source][1]}">적용 중</span>` : ""}<div>${step.body}</div></div>${step.link}</li>`).join("")}</ol>
      <p class="help">우선순위: 긴급 광고 → 화면 편성 → 플레이리스트 기본 배정. 위에서 처음 해당하는 하나만 재생됩니다. (${escapeHtml(label)})</p>`;
    renderDetailWidgets(device);
    if (loadSchedule) loadDetailSchedule(device.id);
  }

  async function loadDetailSchedule(deviceId) {
    const run = ++scheduleRun;
    const host = $("#deviceDetailSchedule");
    try {
      const plan = await api(`/devices/${deviceId}/screen-preview`);
      if (run !== scheduleRun) return;
      const name = (item) => state.media.find((m) => m.id === item.media_id)?.name || item.file_name || "미디어";
      const list = (items) => items.length
        ? `<ol class="schedule-list">${items.map((item) => `<li>${escapeHtml(name(item))} <span class="help">${item.media_type}${item.duration_seconds ? ` · ${item.duration_seconds}초` : ""}</span></li>`).join("")}</ol>`
        : '<p class="help">지금 시각에 송출할 항목 없음 (예약 조건 밖이거나 비어 있음)</p>';
      const urgent = plan.items.filter((item) => item.priority === "urgent");
      const base = plan.items.filter((item) => item.priority !== "urgent");
      let html = "";
      if (urgent.length) html += `<h4>긴급 광고 (전체 화면)</h4>${list(urgent)}`;
      if (plan.layout?.enabled) {
        html += plan.layout.regions.map((region) => `<h4>영역 ${escapeHtml(region.name)}</h4>${list(region.items)}`).join("");
      } else {
        html += `<h4>기본 배정 플레이리스트</h4>${list(base)}`;
      }
      host.innerHTML = html + `<p class="help">기준 시각 ${serverDate(plan.generated_at).toLocaleTimeString()}</p>`;
    } catch (error) {
      if (run === scheduleRun) host.textContent = `편성을 불러오지 못했습니다: ${error.message}`;
    }
  }

  let widgetCache = { at: 0, rows: [] };
  async function renderDetailWidgets(device) {
    const host = $("#deviceDetailWidgets");
    try {
      if (Date.now() - widgetCache.at > 10000) widgetCache = { at: Date.now(), rows: await api(`/widgets?tenant_id=${state.user.tenant_id}`) };
      const applied = widgetCache.rows.filter((w) => w.active && (w.configuration.device_id === device.id || (device.group_id && w.configuration.group_id === device.group_id)));
      host.innerHTML = applied.length
        ? `<ul class="region-list">${applied.map((w) => `<li>${escapeHtml(w.name)} <span class="help">${w.kind} · ${w.configuration.group_id ? "그룹 위젯" : "모니터 위젯"}${w.error ? ` · <span class="alert">${escapeHtml(w.error)}</span>` : ""}</span></li>`).join("")}</ul>`
        : "적용된 위젯 없음";
    } catch (error) { host.textContent = `위젯을 불러오지 못했습니다: ${error.message}`; }
  }

  $("#deviceRows").addEventListener("click", (event) => {
    if (event.target.closest("input, button, a")) return;
    const row = event.target.closest(".device-row");
    if (row) showDeviceDetail(row.dataset.id);
  });
  previewSelect.addEventListener("change", () => {
    if (previewSelect.value && previewSelect.value !== state.selectedDeviceId) {
      state.selectedDeviceId = previewSelect.value;
      renderDeviceDetail(true);
      document.querySelectorAll(".device-row").forEach((row) => row.classList.toggle("selected-row", row.dataset.id === state.selectedDeviceId));
    }
  });
  $("#closeDeviceDetail").addEventListener("click", hideDeviceDetail);
  $("#detailEditDevice").addEventListener("click", () => state.selectedDeviceId && openDeviceEdit(state.selectedDeviceId));
  $("#deviceDetailSource").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-detail-go]");
    if (!button) return;
    const go = button.dataset.detailGo;
    if (go === "urgent") activateView("urgent");
    else if (go === "groups") activateView("groups");
    else if (go === "layout") openLayoutForGroup(button.dataset.group);
    else if (go === "playlist") {
      state.selectedPlaylistId = button.dataset.playlist;
      activateView("playlists");
      await refresh();
      $("#legacyMapping").open = true;
    }
  });

  // ---------- screen-layout guidance (05 mapping override indicator) ----------
  window.renderLayoutNotice = () => {
    const host = $("#layoutNotice");
    if (!host) return;
    const ungrouped = state.devices.filter((d) => !d.group_id);
    const ungroupedHtml = ungrouped.length
      ? `<p class="notice">그룹이 없는 모니터 ${ungrouped.length}대(${ungrouped.slice(0, 5).map((d) => escapeHtml(d.display_name)).join(", ")}${ungrouped.length > 5 ? " 외" : ""})는 화면 편성을 받을 수 없어 플레이리스트 기본 배정으로 재생됩니다. <button type="button" class="secondary small" data-notice-go="groups">그룹 지정하기</button></p>`
      : "";
    const groupId = state.selectedLayoutGroupId;
    const draft = state.layoutDraft;
    if (!groupId || !draft) { host.innerHTML = ungroupedHtml; return; }
    const members = state.devices.filter((d) => d.group_id === groupId);
    const saved = state.layouts.find((l) => l.group_id === groupId);
    const withMapping = members.filter((d) => d.assigned_playlist_id);
    const playlistName = (id) => state.playlists.find((p) => p.id === id)?.name || "-";
    let main;
    if (!members.length) {
      main = '<p class="notice">이 그룹에 모니터가 없습니다. 그룹 메뉴에서 모니터를 지정해야 화면 편성이 적용됩니다.</p>';
    } else if (draft.enabled) {
      main = `<p class="notice ok-notice"><b>${members.length}대</b>의 모니터(${members.map((d) => escapeHtml(d.display_name)).join(", ")})에 이 화면 편성이 ${saved?.enabled ? "적용 중입니다" : "저장하면 적용됩니다"}.`
        + (withMapping.length ? ` 이 중 ${withMapping.length}대에 있는 <b>플레이리스트 기본 배정</b>(${withMapping.map((d) => `${escapeHtml(d.display_name)} → ${escapeHtml(playlistName(d.assigned_playlist_id))}`).join(", ")})은 화면 편성이 우선이라 재생되지 않습니다. 배정 데이터는 보존됩니다.` : "")
        + "</p>";
    } else {
      main = `<p class="notice">이 화면 편성은 <b>꺼져</b> 있어 ${members.length}대 모니터가 각자의 플레이리스트 기본 배정으로 재생됩니다`
        + (members.length - withMapping.length ? ` (기본 배정이 없는 ${members.length - withMapping.length}대는 재생할 편성이 없음)` : "") + ".</p>";
    }
    host.innerHTML = main + ungroupedHtml + (state.layoutDirty ? '<p class="notice dirty-notice">저장하지 않은 변경 사항이 있습니다. [화면 편성 저장]을 눌러야 모니터에 반영됩니다.</p>' : "");
  };
  $("#layoutNotice").addEventListener("click", (event) => {
    const button = event.target.closest("[data-notice-go]");
    if (button) activateView(button.dataset.noticeGo);
  });
  // Re-evaluate the "unsaved" hint when the draft changes.
  ["#layoutForm", "#layoutRegionEditors"].forEach((selector) => $(selector).addEventListener("input", () => window.renderLayoutNotice()));
  $("#layoutCanvas").addEventListener("pointerup", () => setTimeout(() => window.renderLayoutNotice(), 0));

  // ---------- layout sub-tabs ----------
  function selectLayoutTab(tab) {
    document.querySelectorAll("[data-layout-tab]").forEach((b) => b.classList.toggle("active", b.dataset.layoutTab === tab));
    document.querySelectorAll("[data-layout-pane]").forEach((p) => { p.hidden = p.dataset.layoutPane !== tab; });
    localStorage.setItem("cms_layout_tab", tab);
  }
  document.querySelector(".sub-tabs").addEventListener("click", (event) => {
    const button = event.target.closest("[data-layout-tab]");
    if (button) selectLayoutTab(button.dataset.layoutTab);
  });
  selectLayoutTab(localStorage.getItem("cms_layout_tab") || "regions");

  // ---------- settings ----------
  let reportRows = [];
  async function loadReport() {
    try {
      const report = await api(`/reports/playback?tenant_id=${state.user.tenant_id}&days=${$("#reportDays").value}`);
      reportRows = report.media;
      $("#reportRows").innerHTML = reportRows.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.complete}</td><td>${r.error ? `<span class="alert">${r.error}</span>` : 0}</td><td>${r.other}</td></tr>`).join("") || '<tr><td colspan="4">이 기간에 수신된 재생 기록이 없습니다.</td></tr>';
    } catch (error) { $("#reportRows").innerHTML = `<tr><td colspan="4">${escapeHtml(error.message)}</td></tr>`; }
  }
  function renderSettings() {
    const roleNames = { tenant_admin: "관리자", editor: "편집자", viewer: "조회자" };
    $("#settingsAccount").innerHTML = state.user ? [
      ["이름", state.user.display_name], ["이메일", state.user.email], ["권한", roleNames[state.user.role] || state.user.role],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join("") : "";
    const seconds = state.summary?.offline_after_seconds;
    $("#settingsSystem").innerHTML = [
      ["관리 화면 버전", "v2 (2026-12-12)"],
      ["오프라인 판단 기준", seconds ? `heartbeat가 ${seconds}초(${Math.round(seconds / 60)}분) 이상 없으면 오프라인` : "-"],
      ["API 문서", '데모에서는 제공하지 않습니다'],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  }
  $("#reportDays").addEventListener("change", loadReport);
  $("#reportCsv").addEventListener("click", () => {
    const lines = [["미디어", "재생 완료", "오류", "기타"], ...reportRows.map((r) => [r.name, r.complete, r.error, r.other])]
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `playback-report-${$("#reportDays").value}d.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  // ---------- wiring ----------
  document.addEventListener("cms:data-updated", (event) => {
    renderAlerts();
    renderUrgentList();
    if (state.selectedDeviceId) renderDeviceDetail(!event.detail?.poll);
    if (!$('[data-view="settings"]').hidden) renderSettings();
  });
  document.addEventListener("cms:view-changed", () => {
    if (!$('[data-view="settings"]').hidden && state.user) { renderSettings(); loadReport(); }
  });
})();

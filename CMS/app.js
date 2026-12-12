const state = {
  token: localStorage.getItem("cms_access_token"),
  user: JSON.parse(localStorage.getItem("cms_user") || "null"),
  media: [], devices: [], groups: [], playlists: [], layouts: [], selectedPlaylistId: null, selectedGroupId: null,
  selectedLayoutGroupId: null, selectedLayoutRegionIndex: 0, layoutDraft: null, layoutDirty: false,
  // v2
  summary: null, urgent: [], playbackStatus: [], mediaUsage: {}, selectedDeviceId: null,
};
const $ = (selector) => document.querySelector(selector);

function message(text, auth = false) { $(auth ? "#authMessage" : "#appMessage").textContent = text; }
let toastTimer;
let toastDetailTimer;
// v2: the toast appears only when an action really saved something, and it
// shows what was saved. Calls without text (menu clicks, cancel) do nothing.
function successMessage(text = "") {
  if (!text) return;
  if (text) {
    message(text);
    clearTimeout(toastDetailTimer);
    toastDetailTimer = setTimeout(() => {
      if ($("#appMessage").textContent === text) message("");
    }, 2000);
  }
  const toast = $("#toast");
  if (!toast) return;
  const container = document.querySelector("dialog[open]") || document.body;
  if (toast.parentElement !== container) container.append(toast);
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.add("show");
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
    toast.textContent = "";
  }, 2000);
}
// SQLite returns stored UTC times without a timezone suffix; treat those as
// UTC so the browser shows local time correctly (PostgreSQL already adds +00:00).
function serverDate(value) {
  if (value == null || value === "") return null;
  const text = String(value);
  return new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(text) ? text : `${text}Z`);
}
function escapeHtml(value) { const el = document.createElement("span"); el.textContent = value ?? "-"; return el.innerHTML; }
function localDateTime(offsetMinutes = 0) { const date = new Date(Date.now() + offsetMinutes * 60_000 - new Date().getTimezoneOffset() * 60_000); return date.toISOString().slice(0, 16); }
function formatDuration(seconds) { const value = Number(seconds || 0); return `${String(Math.floor(value / 3600)).padStart(2, "0")}:${String(Math.floor(value % 3600 / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`; }
const fileSizeNumber = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
function formatFileSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) { value /= 1000; unit++; }
  return `${fileSizeNumber.format(value)} ${units[unit]}`;
}

const viewMeta = {
  overview: ["대시보드", "모니터 상태와 오늘 확인이 필요한 항목을 한 화면에서 봅니다."],
  urgent: ["긴급 광고", "긴급 콘텐츠를 등록하고, 송출 중·예약된 긴급 광고를 확인하거나 즉시 종료합니다."],
  media: ["미디어", "광고 파일을 등록·업로드하고 사용처를 확인합니다."],
  playlists: ["플레이리스트", "재생 항목과 순서를 편집합니다. 어느 모니터에 재생할지는 화면 편성에서 정합니다."],
  devices: ["모니터", "모니터를 등록하고, 모니터별 상태·지금 적용 중인 편성·미리보기를 확인합니다."],
  groups: ["그룹", "모니터를 그룹으로 묶습니다. 화면 편성과 위젯은 그룹 단위로 적용됩니다."],
  layouts: ["화면 편성", "그룹별 재생 영역(최대 4개)·영역별 플레이리스트와 위젯을 설정합니다. 모니터에 무엇을 재생할지 정하는 곳입니다."],
  settings: ["설정", "계정·시스템 정보와 재생 리포트를 확인합니다."],
};
// Old menu names (saved in the browser) open the menu that now holds them.
const viewAliases = { "monitor-preview": "devices", widgets: "layouts" };

function activateView(viewName) {
  if (viewAliases[viewName]) {
    if (viewName === "widgets") localStorage.setItem("cms_layout_tab", "widgets");
    viewName = viewAliases[viewName];
  }
  const activeView = viewMeta[viewName] ? viewName : "overview";
  document.querySelectorAll("[data-view]").forEach((panel) => {
    const selected = panel.dataset.view === activeView;
    panel.hidden = !selected;
    panel.classList.toggle("active", selected);
  });
  document.querySelectorAll("[data-view-target]").forEach((button) => {
    const selected = button.dataset.viewTarget === activeView;
    button.classList.toggle("active", selected);
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  $("#viewTitle").textContent = viewMeta[activeView][0];
  $("#viewDescription").textContent = viewMeta[activeView][1];
  localStorage.setItem("cms_active_view", activeView);
  document.dispatchEvent(new Event("cms:view-changed"));
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) headers.set("Authorization", `Bearer ${state.token}`);
  const response = await fetch(`/api/v1${path}`, { ...options, headers });
  if (response.status === 401) logout();
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = Array.isArray(body.detail)
      ? body.detail.map((item) => `${(item.loc || []).join(".")}: ${item.msg}`).join("; ")
      : body.detail;
    throw new Error(detail || `요청 실패 (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

function saveLogin(data) {
  state.token = data.access_token; state.user = data.user;
  localStorage.setItem("cms_access_token", state.token); localStorage.setItem("cms_user", JSON.stringify(state.user));
  showApp();
  successMessage();
}
function logout() { state.token = null; state.user = null; localStorage.removeItem("cms_access_token"); localStorage.removeItem("cms_user"); $("#appView").hidden = true; $("#authView").hidden = false; document.dispatchEvent(new Event("cms:view-changed")); }

// v2: keep what the operator is doing when the 15-second poll re-renders the
// tables: checked rows and chosen dropdown values survive the refresh.
const PRESERVED_CHECKS = [".media-check", ".device-check"];
const PRESERVED_SELECTS = ["#urgentMedia", "#urgentTarget", "#playlistMedia"];
function captureUiState() {
  const checks = Object.fromEntries(PRESERVED_CHECKS.map((selector) => [selector, new Set([...document.querySelectorAll(`${selector}:checked`)].map((input) => input.value))]));
  const selects = Object.fromEntries(PRESERVED_SELECTS.map((selector) => {
    const element = $(selector);
    return [selector, element ? [...element.selectedOptions].map((option) => option.value) : []];
  }));
  return { checks, selects };
}
function restoreUiState(saved) {
  for (const [selector, values] of Object.entries(saved.checks)) {
    document.querySelectorAll(selector).forEach((input) => { input.checked = values.has(input.value); });
  }
  for (const [selector, values] of Object.entries(saved.selects)) {
    const element = $(selector);
    if (!element || !values.length) continue;
    [...element.options].forEach((option) => { if (values.includes(option.value)) option.selected = true; });
  }
  updateSelectAllDevices();
}
function updateSelectAllDevices() {
  const checks = [...document.querySelectorAll(".device-check")];
  const selectedCount = checks.filter((input) => input.checked).length;
  $("#selectAllDevices").checked = checks.length > 0 && selectedCount === checks.length;
  $("#selectAllDevices").indeterminate = selectedCount > 0 && selectedCount < checks.length;
}

const SOURCE_LABELS = {
  urgent: ["긴급 광고", "urgent"],
  group_layout: ["화면 편성", "layout"],
  device_layout: ["기기별 화면구성(이전 방식)", "layout"],
  playlist: ["플레이리스트 기본 배정", "playlist"],
  none: ["재생 소스 없음", "none"],
};
function sourceBadge(row) {
  if (!row) return "-";
  const [label, kind] = SOURCE_LABELS[row.source] || [row.source, "none"];
  let detail = "";
  if (row.source === "group_layout" || row.source === "device_layout") detail = row.layout?.name || "";
  else if (row.source === "playlist") detail = row.assigned_playlist_name || "";
  else if (row.source === "urgent") detail = row.urgent.map((u) => u.name).join(", ");
  return `<span class="source-badge ${kind}">${escapeHtml(label)}</span>${detail ? ` <span class="help">${escapeHtml(detail)}</span>` : ""}`;
}
function statusFor(deviceId) { return state.playbackStatus.find((row) => row.device_id === deviceId); }
function usageText(usage) {
  if (!usage) return '<span class="help">사용 안 함</span>';
  const parts = [];
  if (usage.playlists.length) parts.push(`플레이리스트 ${usage.playlists.length}개`);
  if (usage.urgent_insertions.length) parts.push(`긴급 광고 ${usage.urgent_insertions.length}개`);
  const title = [...usage.playlists.map((n) => `플레이리스트: ${n}`), ...usage.urgent_insertions.map((n) => `긴급 광고: ${n}`)].join("\n");
  return parts.length ? `<span title="${escapeHtml(title)}">${escapeHtml(parts.join(" · "))}</span>` : '<span class="help">사용 안 함</span>';
}
function playlistUsage(playlistId) {
  const groups = state.layouts.filter((layout) => layout.regions.some((region) => region.playlist_id === playlistId))
    .map((layout) => state.groups.find((group) => group.id === layout.group_id)?.name).filter(Boolean);
  const direct = state.devices.filter((device) => device.assigned_playlist_id === playlistId).length;
  const parts = [];
  if (groups.length) parts.push(`화면 편성: ${groups.join(", ")}`);
  if (direct) parts.push(`기본 배정 ${direct}대`);
  return parts.length ? escapeHtml(parts.join(" · ")) : '<span class="help">미사용</span>';
}

let refreshRunning = false;
async function refresh(options = {}) {
  const poll = Boolean(options.poll);
  if (poll && refreshRunning) return;
  refreshRunning = true;
  try {
    await refreshInner(poll);
  } finally {
    refreshRunning = false;
  }
}

async function refreshInner(poll) {
  const tenantId = state.user.tenant_id;
  const [summary, media, devices, groups, playlists, layouts, urgent, playbackStatus, mediaUsage] = await Promise.all([
    api(`/dashboard/summary?tenant_id=${tenantId}`), api(`/media?tenant_id=${tenantId}`), api(`/devices?tenant_id=${tenantId}`), api(`/groups?tenant_id=${tenantId}`), api(`/playlists?tenant_id=${tenantId}`), api(`/group-screen-layouts?tenant_id=${tenantId}`),
    api(`/urgent-insertions?tenant_id=${tenantId}`), api(`/playback-status?tenant_id=${tenantId}`), api(`/media-usage?tenant_id=${tenantId}`),
  ]);
  const uiState = captureUiState();
  state.summary = summary; state.media = media; state.devices = devices; state.groups = groups; state.playlists = playlists; state.layouts = layouts;
  state.urgent = urgent; state.playbackStatus = playbackStatus; state.mediaUsage = mediaUsage;
  document.dispatchEvent(new Event("cms:devices-updated"));
  if (window.refreshWidgets) window.refreshWidgets().catch(error => message(error.message));
  if (!playlists.some((row) => row.id === state.selectedPlaylistId)) state.selectedPlaylistId = null;
  if (!groups.some((row) => row.id === state.selectedGroupId)) state.selectedGroupId = null;
  $("#devicesTotal").textContent = summary.devices_total; $("#devicesOnline").textContent = summary.devices_online; $("#devicesOffline").textContent = summary.devices_offline;
  $("#mediaTotal").textContent = summary.media_total; $("#playlistsTotal").textContent = playlists.length;
  const typeLabels = { video: "동영상", image: "이미지", audio: "오디오" };
  $("#mediaRows").innerHTML = media.map((row) => `<tr><td><input class="media-check" type="checkbox" value="${row.id}" aria-label="${escapeHtml(row.name)} 선택"></td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(typeLabels[row.media_type] || row.media_type)}</td><td>${escapeHtml(row.file_name)}</td><td class="media-file-size" title="${Number.isSafeInteger(row.file_size) ? `${fileSizeNumber.format(row.file_size)} B` : '크기 정보 없음'}">${formatFileSize(row.file_size)}</td><td>${escapeHtml(row.tags)}</td><td>${usageText(mediaUsage[row.id])}</td></tr>`).join("") || '<tr><td colspan="7">등록된 미디어가 없습니다.</td></tr>';
  $("#playlistRows").innerHTML = playlists.map((row) => `<tr data-id="${row.id}" class="playlist-row"><td><input class="playlist-choice" type="radio" name="playlist" value="${row.id}" ${row.id === state.selectedPlaylistId ? "checked" : ""} aria-label="${escapeHtml(row.name)} 선택"></td><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.description)}</td><td>${playlistUsage(row.id)}</td><td><button class="danger delete-playlist" data-id="${row.id}">삭제</button></td></tr>`).join("") || '<tr><td colspan="5">생성된 플레이리스트가 없습니다.</td></tr>';
  renderDeviceRows();
  $("#groupRows").innerHTML = groups.map((group) => {
    const count = devices.filter((device) => device.group_id === group.id).length;
    const layout = layouts.find((row) => row.group_id === group.id);
    const layoutText = layout ? (layout.enabled ? `화면 편성: ${layout.name}` : "화면 편성 꺼짐") : "화면 편성 없음";
    return `<tr data-id="${group.id}" class="group-row"><td><input class="group-choice" type="radio" name="device_group" value="${group.id}" ${group.id === state.selectedGroupId ? "checked" : ""} aria-label="${escapeHtml(group.name)} 선택"></td><td>${escapeHtml(group.name)}<br><span class="help">${escapeHtml(layoutText)}</span></td><td>${count}</td><td><div class="table-actions"><button type="button" class="secondary edit-group" data-id="${group.id}">수정</button><button type="button" class="danger delete-group" data-id="${group.id}">삭제</button></div></td></tr>`;
  }).join("") || '<tr><td colspan="4">추가된 그룹이 없습니다.</td></tr>';
  $("#urgentMedia").innerHTML = media.filter((row) => row.file_name).map((row) => `<option value="${row.id}">${escapeHtml(row.name)} (${row.media_type})</option>`).join("") || '<option value="">업로드 완료된 미디어 없음</option>';
  $("#playlistMedia").innerHTML = media.filter((row) => row.file_name).map((row) => `<option value="${row.id}">${escapeHtml(row.name)} (${row.media_type})</option>`).join("") || '<option value="">업로드 완료된 미디어 없음</option>';
  renderUrgentTargets();
  restoreUiState(uiState);
  const selected = playlists.find((row) => row.id === state.selectedPlaylistId);
  $("#selectedPlaylist").textContent = selected ? `선택됨: ${selected.name}` : "아래 목록에서 플레이리스트를 선택하세요.";
  // The poll must not rebuild detail editors the operator may be using
  // (duration inputs, monitor check boxes). Explicit refreshes still do.
  if (!poll) {
    if (selected) await loadPlaylistDetail(); else $("#playlistDetail").hidden = true;
    renderGroupDetail();
  } else if (!selected) $("#playlistDetail").hidden = true;
  syncLayoutData();
  document.dispatchEvent(new CustomEvent("cms:data-updated", { detail: { poll } }));
}

function renderDeviceRows() {
  const filter = $("#deviceFilter")?.value || "";
  const rows = state.devices.filter((row) => {
    if (filter === "offline") return row.status !== "online";
    if (filter === "none") return statusFor(row.id)?.source === "none";
    return true;
  });
  $("#deviceRows").innerHTML = rows.map((row) => {
    const status = statusFor(row.id);
    const group = state.groups.find((g) => g.id === row.group_id);
    return `<tr class="device-row ${row.id === state.selectedDeviceId ? "selected-row" : ""}" data-id="${row.id}"><td><input class="device-check" type="checkbox" value="${row.id}" aria-label="${escapeHtml(row.display_name)} 선택"></td><td><b>${escapeHtml(row.display_name)}</b>${row.zone ? `<br><span class="help">${escapeHtml(row.zone)}</span>` : ""}</td><td>${group ? escapeHtml(group.name) : '<span class="help">그룹 없음</span>'}</td><td>${sourceBadge(status)}</td><td><span class="badge ${row.status === "online" ? "online" : ""}">${escapeHtml(row.status)}</span></td><td>${row.last_seen_at ? serverDate(row.last_seen_at).toLocaleString() : "-"}</td><td>${escapeHtml(row.device_code || row.id)}</td></tr>`;
  }).join("") || `<tr><td colspan="7">${state.devices.length ? "조건에 맞는 모니터가 없습니다." : "등록된 모니터가 없습니다."}</td></tr>`;
}

function renderUrgentTargets() {
  const type = $("#urgentTargetType").value;
  $("#urgentTargetWrap").hidden = type === "all";
  const options = type === "group"
    ? state.groups.map((group) => `<option value="${group.id}">${escapeHtml(group.name)} · 모니터 ${state.devices.filter((d) => d.group_id === group.id).length}대</option>`)
    : type === "device" ? state.devices.map((device) => `<option value="${device.id}">${escapeHtml(device.display_name)} (${escapeHtml(device.device_code)})</option>`) : [];
  $("#urgentTarget").innerHTML = options.join("") || '<option value="">선택할 대상 없음</option>';
}

function renderGroupDetail() {
  const group = state.groups.find((row) => row.id === state.selectedGroupId);
  $("#groupDetail").hidden = !group;
  if (!group) return;
  $("#groupDetailName").textContent = `${group.name} · 모니터 지정`;
  const available = state.devices.filter((device) => !device.group_id || device.group_id === group.id);
  $("#groupDeviceChecks").innerHTML = available.map((device) => `<label><input class="group-device-check" type="checkbox" value="${device.id}" ${device.group_id === group.id ? "checked" : ""}><span>${escapeHtml(device.display_name)}${device.zone ? ` (${escapeHtml(device.zone)})` : ""}</span></label>`).join("") || '<p class="help">지정 가능한 모니터가 없습니다.</p>';
}

async function loadPlaylistDetail() {
  const playlist = await api(`/playlists/${state.selectedPlaylistId}`);
  $("#playlistDetail").hidden = false;
  $("#playlistDetailName").textContent = `${playlist.name} · 편성 미디어`;
  $("#playlistDuration").textContent = `전체 재생시간: ${formatDuration(playlist.total_duration_seconds)}${playlist.has_unknown_duration ? " (길이 분석 대기 미디어 제외)" : ""}`;
  $("#playlistItemRows").innerHTML = playlist.items.map((item) => {
    const isImage = item.media.media_type === "image";
    const duration = isImage ? item.duration_seconds : item.media.duration_seconds;
    const durationCell = isImage
      ? `<input class="duration-input" data-id="${item.id}" type="number" min="1" max="3600" value="${item.duration_seconds || 10}"><button class="save-duration secondary" data-id="${item.id}">저장</button>`
      : (duration ? formatDuration(duration) : "분석 대기");
    return `<tr><td><input class="playlist-item-check" type="checkbox" value="${item.id}" aria-label="${escapeHtml(item.media.name)} 선택"></td><td>${item.position}</td><td>${escapeHtml(item.media.name)}</td><td>${escapeHtml(item.media.media_type)}</td><td>${durationCell}</td><td><button class="move-item secondary" data-id="${item.id}" data-position="${item.position - 1}" ${item.position === 1 ? "disabled" : ""}>▲</button> <button class="move-item secondary" data-id="${item.id}" data-position="${item.position + 1}" ${item.position === playlist.items.length ? "disabled" : ""}>▼</button></td><td><button class="danger delete-playlist-item" data-id="${item.id}">삭제</button></td></tr>`;
  }).join("") || '<tr><td colspan="7">등록된 미디어가 없습니다.</td></tr>';
  let overriddenCount = 0;
  let assignedCount = 0;
  $("#playlistDeviceChecks").innerHTML = state.devices.map((device) => {
    const selected = device.assigned_playlist_id === playlist.id;
    const assignment = device.assigned_playlist_id && !selected ? " · 다른 편성 배정됨" : "";
    const status = statusFor(device.id);
    const layoutOn = Boolean(status?.layout?.enabled);
    if (selected) assignedCount++;
    if (selected && layoutOn) overriddenCount++;
    const badge = layoutOn ? ` <span class="badge override" title="${escapeHtml(status.group_name || "")} 그룹의 화면 편성이 우선 적용되어 이 기본 배정은 재생되지 않습니다">화면 편성 적용 중 · 미사용</span>` : "";
    return `<label class="${layoutOn ? "overridden" : ""}"><input class="playlist-device-check" type="checkbox" value="${device.id}" ${selected ? "checked" : ""}><span>${escapeHtml(device.display_name)}${escapeHtml(device.zone ? ` (${device.zone})` : "")}${assignment}${badge}</span></label>`;
  }).join("") || '<p class="help">등록된 모니터가 없습니다.</p>';
  $("#legacyMappingSummary").textContent = assignedCount
    ? `· ${assignedCount}대 배정${overriddenCount ? `, 그중 ${overriddenCount}대는 화면 편성 우선으로 미사용` : ""}`
    : "· 배정된 모니터 없음";
}

const layoutRegionColors = ["#4f8cff", "#34c49a", "#a86df2", "#f38b5d"];

function defaultLayoutDraft(group) {
  return {
    name: `${group?.name || "그룹"} 화면구성`,
    enabled: true,
    aspect_ratio: "16:9",
    regions: [{ name: "A", playlist_id: state.playlists[0]?.id || null, x_percent: 0, y_percent: 0, width_percent: 100, height_percent: 100, z_index: 1 }],
  };
}

function layoutDraftFromSaved(layout, group) {
  if (!layout) return defaultLayoutDraft(group);
  return {
    name: layout.name,
    enabled: layout.enabled,
    aspect_ratio: layout.aspect_ratio,
    regions: layout.regions.map((region) => ({
      name: region.name,
      playlist_id: region.playlist_id,
      x_percent: Number(region.x_percent),
      y_percent: Number(region.y_percent),
      width_percent: Number(region.width_percent),
      height_percent: Number(region.height_percent),
      z_index: Number(region.z_index),
    })),
  };
}

function syncLayoutData() {
  const select = $("#layoutGroup");
  if (!select) return;
  const previousGroupId = state.selectedLayoutGroupId || select.value;
  select.innerHTML = state.groups.map((group) => {
    const count = state.devices.filter((device) => device.group_id === group.id).length;
    return `<option value="${group.id}">${escapeHtml(group.name)} · 모니터 ${count}대</option>`;
  }).join("") || '<option value="">등록된 그룹 없음</option>';
  state.selectedLayoutGroupId = state.groups.some((group) => group.id === previousGroupId) ? previousGroupId : (state.groups[0]?.id || null);
  select.value = state.selectedLayoutGroupId || "";
  if (!state.layoutDirty) {
    const group = state.groups.find((row) => row.id === state.selectedLayoutGroupId);
    const saved = state.layouts.find((row) => row.group_id === state.selectedLayoutGroupId);
    state.layoutDraft = group ? layoutDraftFromSaved(saved, group) : null;
    state.selectedLayoutRegionIndex = 0;
  }
  renderLayoutEditor();
}

function regionPlaylistOptions(selectedId) {
  return '<option value="">플레이리스트 미지정</option>' + state.playlists.map((playlist) => `<option value="${playlist.id}" ${playlist.id === selectedId ? "selected" : ""}>${escapeHtml(playlist.name)}</option>`).join("");
}

function renderLayoutEditor() {
  const draft = state.layoutDraft;
  const canvas = $("#layoutCanvas");
  const editors = $("#layoutRegionEditors");
  if (!canvas || !editors) return;
  const hasGroup = Boolean(state.selectedLayoutGroupId && draft);
  $("#layoutForm").querySelectorAll("input, select, button").forEach((control) => { control.disabled = !hasGroup; });
  $("#layoutGroup").disabled = state.groups.length === 0;
  if (!hasGroup) {
    canvas.innerHTML = '<p class="layout-empty">화면구성을 설정할 그룹을 먼저 추가하세요.</p>';
    editors.innerHTML = '<p class="layout-empty">등록된 그룹이 없습니다.</p>';
    $("#layoutRegionCount").textContent = "0 / 4 영역";
    if (window.renderLayoutNotice) window.renderLayoutNotice();
    return;
  }

  $("#layoutName").value = draft.name;
  $("#layoutEnabled").checked = draft.enabled;
  $("#layoutAspectRatio").value = draft.aspect_ratio;
  canvas.style.setProperty("--layout-ratio", draft.aspect_ratio.replace(":", " / "));
  canvas.classList.toggle("disabled", !draft.enabled);
  $("#layoutRegionCount").textContent = `${draft.regions.length} / 4 영역`;
  $("#addLayoutRegion").disabled = draft.regions.length >= 4;
  $("#deleteLayout").disabled = !state.layouts.some((row) => row.group_id === state.selectedLayoutGroupId);

  canvas.innerHTML = draft.regions.map((region, index) => {
    const playlist = state.playlists.find((row) => row.id === region.playlist_id);
    return `<div class="layout-region ${index === state.selectedLayoutRegionIndex ? "selected" : ""}" data-index="${index}" style="left:${region.x_percent}%;top:${region.y_percent}%;width:${region.width_percent}%;height:${region.height_percent}%;z-index:${region.z_index};--region-color:${layoutRegionColors[index]}">
      <span class="layout-region-playlist">${escapeHtml(playlist?.name || "미지정")}</span>
      <span class="layout-region-label">${escapeHtml(region.name)}</span>
      <span class="resize-handle" aria-label="영역 크기 조절"></span>
    </div>`;
  }).join("");

  if (window.renderLayoutNotice) window.renderLayoutNotice();
  editors.innerHTML = draft.regions.map((region, index) => `<div class="layout-region-editor ${index === state.selectedLayoutRegionIndex ? "selected" : ""}" data-index="${index}" style="--region-color:${layoutRegionColors[index]}">
    <span class="region-letter">${String.fromCharCode(65 + index)}</span>
    <label>영역명<input data-field="name" value="${escapeHtml(region.name)}" maxlength="40"></label>
    <label>플레이리스트<select data-field="playlist_id">${regionPlaylistOptions(region.playlist_id)}</select></label>
    <label>X (%)<input data-field="x_percent" type="number" min="0" max="95" step="0.1" value="${region.x_percent}"></label>
    <label>Y (%)<input data-field="y_percent" type="number" min="0" max="95" step="0.1" value="${region.y_percent}"></label>
    <label>너비 (%)<input data-field="width_percent" type="number" min="5" max="100" step="0.1" value="${region.width_percent}"></label>
    <label>높이 (%)<input data-field="height_percent" type="number" min="5" max="100" step="0.1" value="${region.height_percent}"></label>
    <label>겹침 순서<input data-field="z_index" type="number" min="1" max="4" step="1" value="${region.z_index}"></label>
    <button type="button" class="danger remove-region" data-action="remove-region" ${draft.regions.length === 1 ? "disabled" : ""}>삭제</button>
  </div>`).join("");
}

function clamp(value, minimum, maximum) { return Math.min(maximum, Math.max(minimum, value)); }
function roundLayoutValue(value) { return Math.round(value * 10) / 10; }
function normalizeLayoutRegion(region) {
  region.x_percent = roundLayoutValue(clamp(Number(region.x_percent) || 0, 0, 95));
  region.y_percent = roundLayoutValue(clamp(Number(region.y_percent) || 0, 0, 95));
  region.width_percent = roundLayoutValue(clamp(Number(region.width_percent) || 5, 5, 100 - region.x_percent));
  region.height_percent = roundLayoutValue(clamp(Number(region.height_percent) || 5, 5, 100 - region.y_percent));
  region.z_index = Math.round(clamp(Number(region.z_index) || 1, 1, 4));
}

function selectLayoutRegion(index) {
  state.selectedLayoutRegionIndex = index;
  document.querySelectorAll(".layout-region, .layout-region-editor").forEach((element) => {
    element.classList.toggle("selected", Number(element.dataset.index) === index);
  });
}

function updateLayoutRegionDom(index) {
  const region = state.layoutDraft.regions[index];
  const element = document.querySelector(`.layout-region[data-index="${index}"]`);
  if (element) {
    element.style.left = `${region.x_percent}%`;
    element.style.top = `${region.y_percent}%`;
    element.style.width = `${region.width_percent}%`;
    element.style.height = `${region.height_percent}%`;
  }
  ["x_percent", "y_percent", "width_percent", "height_percent"].forEach((field) => {
    const input = document.querySelector(`.layout-region-editor[data-index="${index}"] [data-field="${field}"]`);
    if (input) input.value = region[field];
  });
}

function startLayoutPointerEdit(event) {
  const regionElement = event.target.closest(".layout-region");
  if (!regionElement || !state.layoutDraft) return;
  event.preventDefault();
  const index = Number(regionElement.dataset.index);
  const region = state.layoutDraft.regions[index];
  const canvasBounds = $("#layoutCanvas").getBoundingClientRect();
  const resizing = Boolean(event.target.closest(".resize-handle"));
  const start = { x: event.clientX, y: event.clientY, left: region.x_percent, top: region.y_percent, width: region.width_percent, height: region.height_percent };
  selectLayoutRegion(index);

  const move = (moveEvent) => {
    const deltaX = (moveEvent.clientX - start.x) / canvasBounds.width * 100;
    const deltaY = (moveEvent.clientY - start.y) / canvasBounds.height * 100;
    if (resizing) {
      region.width_percent = clamp(start.width + deltaX, 5, 100 - region.x_percent);
      region.height_percent = clamp(start.height + deltaY, 5, 100 - region.y_percent);
    } else {
      region.x_percent = clamp(start.left + deltaX, 0, 100 - region.width_percent);
      region.y_percent = clamp(start.top + deltaY, 0, 100 - region.height_percent);
    }
    normalizeLayoutRegion(region);
    state.layoutDirty = true;
    updateLayoutRegionDom(index);
  };
  const stop = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", stop);
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", stop, { once: true });
}

async function showApp() {
  $("#authView").hidden = true; $("#appView").hidden = false;
  $("#sidebarTenant").textContent = "내 매장 CMS"; $("#userLabel").textContent = `${state.user.display_name} · ${state.user.role}`;
  activateView(localStorage.getItem("cms_active_view") || "overview");
  try { await refresh(); } catch (error) { message(error.message); }
}

$("#loginForm").addEventListener("submit", async (event) => { event.preventDefault();
  try { saveLogin(await api("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: $("#email").value, password: $("#password").value }) })); } catch (error) { message(error.message, true); }
});
$("#bootstrapForm").addEventListener("submit", async (event) => { event.preventDefault();
  try { saveLogin(await api("/auth/bootstrap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_name: $("#tenantName").value, email: $("#email").value, display_name: $("#displayName").value, password: $("#password").value }) })); } catch (error) { message(error.message, true); }
});
$("#logoutButton").addEventListener("click", () => { logout(); });
document.querySelector(".side-nav-bottom").addEventListener("click", (event) => {
  const button = event.target.closest("[data-view-target]");
  if (button) activateView(button.dataset.viewTarget);
});
document.querySelector(".side-nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-view-target]");
  if (button) activateView(button.dataset.viewTarget);
});
$("#layoutGroup").addEventListener("change", (event) => {
  state.selectedLayoutGroupId = event.currentTarget.value || null;
  state.layoutDirty = false;
  const group = state.groups.find((row) => row.id === state.selectedLayoutGroupId);
  const saved = state.layouts.find((row) => row.group_id === state.selectedLayoutGroupId);
  state.layoutDraft = group ? layoutDraftFromSaved(saved, group) : null;
  state.selectedLayoutRegionIndex = 0;
  renderLayoutEditor();
});
$("#layoutName").addEventListener("input", (event) => {
  if (!state.layoutDraft) return;
  state.layoutDraft.name = event.currentTarget.value;
  state.layoutDirty = true;
});
$("#layoutEnabled").addEventListener("change", (event) => {
  if (!state.layoutDraft) return;
  state.layoutDraft.enabled = event.currentTarget.checked;
  state.layoutDirty = true;
  $("#layoutCanvas").classList.toggle("disabled", !state.layoutDraft.enabled);
  if (window.renderLayoutNotice) window.renderLayoutNotice();
});
$("#layoutAspectRatio").addEventListener("change", (event) => {
  if (!state.layoutDraft) return;
  state.layoutDraft.aspect_ratio = event.currentTarget.value;
  state.layoutDirty = true;
  renderLayoutEditor();
});
$("#addLayoutRegion").addEventListener("click", () => {
  if (!state.layoutDraft || state.layoutDraft.regions.length >= 4) return;
  const index = state.layoutDraft.regions.length;
  const presets = [
    { x_percent: 0, y_percent: 0, width_percent: 100, height_percent: 100 },
    { x_percent: 65, y_percent: 0, width_percent: 35, height_percent: 100 },
    { x_percent: 0, y_percent: 70, width_percent: 65, height_percent: 30 },
    { x_percent: 65, y_percent: 65, width_percent: 35, height_percent: 35 },
  ];
  state.layoutDraft.regions.push({
    name: String.fromCharCode(65 + index),
    playlist_id: state.playlists[index]?.id || state.playlists[0]?.id || null,
    ...presets[index],
    z_index: index + 1,
  });
  state.selectedLayoutRegionIndex = index;
  state.layoutDirty = true;
  renderLayoutEditor();
  message("영역을 추가했습니다. [화면 편성 저장]을 눌러야 모니터에 반영됩니다.");
});
$("#resetLayout").addEventListener("click", () => {
  const group = state.groups.find((row) => row.id === state.selectedLayoutGroupId);
  if (!group) return;
  state.layoutDraft = defaultLayoutDraft(group);
  state.selectedLayoutRegionIndex = 0;
  state.layoutDirty = true;
  renderLayoutEditor();
  message("기본 화면(1영역)으로 바꿨습니다. [화면 편성 저장]을 눌러야 모니터에 반영됩니다.");
});
$("#layoutCanvas").addEventListener("pointerdown", startLayoutPointerEdit);
$("#layoutCanvas").addEventListener("click", (event) => {
  const region = event.target.closest(".layout-region");
  if (region) selectLayoutRegion(Number(region.dataset.index));
});
$("#layoutRegionEditors").addEventListener("click", (event) => {
  const editor = event.target.closest(".layout-region-editor");
  if (!editor || !state.layoutDraft) return;
  const index = Number(editor.dataset.index);
  if (event.target.closest('[data-action="remove-region"]')) {
    if (state.layoutDraft.regions.length === 1) return;
    state.layoutDraft.regions.splice(index, 1);
    state.layoutDraft.regions.forEach((region, regionIndex) => { region.z_index = regionIndex + 1; });
    state.selectedLayoutRegionIndex = Math.max(0, Math.min(index, state.layoutDraft.regions.length - 1));
    state.layoutDirty = true;
    renderLayoutEditor();
    message("영역을 삭제했습니다. [화면 편성 저장]을 눌러야 모니터에 반영됩니다.");
    return;
  }
  selectLayoutRegion(index);
});
$("#layoutRegionEditors").addEventListener("input", (event) => {
  const input = event.target.closest("[data-field]");
  const editor = event.target.closest(".layout-region-editor");
  if (!input || !editor || !state.layoutDraft) return;
  const index = Number(editor.dataset.index);
  const region = state.layoutDraft.regions[index];
  const field = input.dataset.field;
  if (["name", "playlist_id"].includes(field)) region[field] = input.value || (field === "playlist_id" ? null : "");
  else region[field] = Number(input.value);
  normalizeLayoutRegion(region);
  state.layoutDirty = true;
  const regionElement = document.querySelector(`.layout-region[data-index="${index}"]`);
  if (field === "name" && regionElement) regionElement.querySelector(".layout-region-label").textContent = region.name;
  else if (field === "playlist_id" && regionElement) regionElement.querySelector(".layout-region-playlist").textContent = state.playlists.find((row) => row.id === region.playlist_id)?.name || "미지정";
  else if (field === "z_index" && regionElement) regionElement.style.zIndex = region.z_index;
  else updateLayoutRegionDom(index);
});
$("#layoutForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.selectedLayoutGroupId || !state.layoutDraft) { message("화면구성을 적용할 그룹을 선택하세요."); return; }
  state.layoutDraft.name = $("#layoutName").value.trim();
  if (!state.layoutDraft.name) { message("화면구성 이름을 입력하세요."); return; }
  const zIndexes = state.layoutDraft.regions.map((region) => region.z_index);
  if (new Set(zIndexes).size !== zIndexes.length) { message("각 영역의 겹침 순서는 서로 다른 숫자로 지정하세요."); return; }
  try {
    await api(`/groups/${state.selectedLayoutGroupId}/screen-layout`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state.layoutDraft),
    });
    state.layoutDirty = false;
    successMessage("화면 편성을 저장했습니다. 모니터는 다음 동기화 때 반영합니다.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#deleteLayout").addEventListener("click", async () => {
  if (!state.selectedLayoutGroupId || !state.layouts.some((row) => row.group_id === state.selectedLayoutGroupId)) return;
  if (!confirm("선택한 그룹의 저장된 화면구성을 삭제하시겠습니까?")) return;
  try {
    await api(`/groups/${state.selectedLayoutGroupId}/screen-layout`, { method: "DELETE" });
    state.layoutDirty = false;
    successMessage("저장된 화면구성을 삭제했습니다.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#mediaForm").addEventListener("submit", async (event) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
  try { const media = await api("/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: state.user.tenant_id, name: form.get("name"), media_type: form.get("media_type"), tags: form.get("tags") || null }) }); const upload = new FormData(); upload.append("file", form.get("file")); await api(`/media/${media.id}/file`, { method: "POST", body: upload }); element.reset(); successMessage("미디어를 업로드했습니다."); await refresh(); } catch (error) { message(error.message); }
});
$("#deviceForm").addEventListener("submit", async (event) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
  try { const device = await api("/devices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: state.user.tenant_id, display_name: form.get("display_name"), zone: form.get("zone") || null }) }); element.reset(); successMessage(`모니터를 등록했습니다. 기기 ID: ${device.device_code}`); await refresh(); } catch (error) { message(error.message); }
});
$("#groupForm").addEventListener("submit", async (event) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
  try {
    const group = await api("/groups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: state.user.tenant_id, name: String(form.get("name") || "").trim() }) });
    state.selectedGroupId = group.id;
    element.reset();
    successMessage("그룹을 추가했습니다.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#groupRows").addEventListener("click", async (event) => {
  const editButton = event.target.closest(".edit-group");
  const deleteButton = event.target.closest(".delete-group");
  const row = event.target.closest(".group-row");
  if (editButton) {
    event.stopPropagation();
    const group = state.groups.find((item) => item.id === editButton.dataset.id);
    const name = prompt("변경할 그룹명을 입력하세요.", group?.name || "");
    if (name === null) return;
    if (!name.trim()) { message("그룹명을 입력하세요."); return; }
    try {
      await api(`/groups/${editButton.dataset.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim() }) });
      successMessage("그룹명을 수정했습니다.");
      await refresh();
    } catch (error) { message(error.message); }
    return;
  }
  if (deleteButton) {
    event.stopPropagation();
    if (!confirm("선택한 그룹을 삭제하시겠습니까? 그룹의 모니터는 미지정 상태로 변경됩니다.")) return;
    try {
      await api(`/groups/${deleteButton.dataset.id}`, { method: "DELETE" });
      if (state.selectedGroupId === deleteButton.dataset.id) state.selectedGroupId = null;
      if (state.selectedLayoutGroupId === deleteButton.dataset.id) { state.selectedLayoutGroupId = null; state.layoutDirty = false; }
      successMessage("그룹을 삭제했습니다.");
      await refresh();
    } catch (error) { message(error.message); }
    return;
  }
  if (row) {
    state.selectedGroupId = row.dataset.id;
    renderGroupDetail();
    row.querySelector(".group-choice").checked = true;
  }
});
$("#saveGroupDevices").addEventListener("click", async () => {
  if (!state.selectedGroupId) { message("모니터를 지정할 그룹을 선택하세요."); return; }
  const deviceIds = [...document.querySelectorAll(".group-device-check:checked")].map((input) => input.value);
  try {
    await api(`/groups/${state.selectedGroupId}/devices`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device_ids: deviceIds }) });
    successMessage("그룹 모니터 지정을 저장했습니다.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#playlistForm").addEventListener("submit", async (event) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
  try { const playlist = await api("/playlists", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenant_id: state.user.tenant_id, name: form.get("name"), description: form.get("description") || null }) }); state.selectedPlaylistId = playlist.id; element.reset(); successMessage("플레이리스트를 생성하고 선택했습니다."); await refresh(); } catch (error) { message(error.message); }
});
$("#playlistItemForm").addEventListener("submit", async (event) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
  if (!state.selectedPlaylistId) { message("먼저 플레이리스트 목록에서 대상 편성을 선택하세요."); return; }
  const mediaIds = [...element.querySelectorAll("[name=media_id] option:checked")].map((option) => option.value).filter(Boolean);
  if (!mediaIds.length) { message("플레이리스트에 추가할 미디어를 하나 이상 선택하세요."); return; }
  try {
    const playlist = await api(`/playlists/${state.selectedPlaylistId}`);
    let position = playlist.items.length ? playlist.items.length + 1 : Math.max(1, Number(form.get("position")) || 1);
    const duration = Number(form.get("duration_seconds")) || null;
    for (const mediaId of mediaIds) {
      const media = state.media.find((row) => row.id === mediaId);
      await api(`/playlists/${state.selectedPlaylistId}/items`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media_id: mediaId, position: position++, duration_seconds: media?.media_type === "image" ? duration : null }) });
    }
    element.reset();
    successMessage(`${mediaIds.length}개 미디어를 플레이리스트에 추가했습니다.`);
    await refresh();
  } catch (error) { message(error.message); }
});
$("#playlistRows").addEventListener("click", async (event) => {
  if (event.target.classList.contains("delete-playlist")) {
    const id = event.target.dataset.id; if (!confirm("선택한 플레이리스트를 삭제하시겠습니까? 배정된 모니터는 미배정 상태가 됩니다.")) return;
    try { await api(`/playlists/${id}`, { method: "DELETE" }); if (state.selectedPlaylistId === id) state.selectedPlaylistId = null; successMessage("플레이리스트를 삭제했습니다."); await refresh(); } catch (error) { message(error.message); }
    return;
  }
  const row = event.target.closest("tr[data-id]");
  if (row) { state.selectedPlaylistId = row.dataset.id; await refresh(); }
});
$("#deleteSelectedMedia").addEventListener("click", async () => {
  const ids = [...document.querySelectorAll(".media-check:checked")].map((input) => input.value);
  if (!ids.length) { message("삭제할 미디어를 선택하세요."); return; }
  let usages;
  try { usages = await Promise.all(ids.map((id) => api(`/media/${id}/usage`))); }
  catch (error) { message(`사용처를 확인하지 못해 삭제를 중단했습니다: ${error.message}`); return; }
  const lines = [`${ids.length}개 미디어를 삭제하시겠습니까?`];
  const affectedPlaylists = new Map();
  const affectedUrgent = [];
  for (const usage of usages) {
    usage.playlists.forEach((playlist) => affectedPlaylists.set(playlist.name, (affectedPlaylists.get(playlist.name) || 0) + playlist.item_count));
    usage.urgent_insertions.forEach((urgent) => affectedUrgent.push(`${urgent.name}${urgent.running ? " (지금 송출 중)" : ""}`));
  }
  if (affectedPlaylists.size || affectedUrgent.length) {
    lines.push("", "함께 영향을 받는 편성:");
    affectedPlaylists.forEach((count, name) => lines.push(`· 플레이리스트 "${name}" 에서 항목 ${count}개 제거`));
    affectedUrgent.forEach((name) => lines.push(`· 긴급 광고 "${name}" 삭제`));
  } else {
    lines.push("", "이 미디어를 사용하는 플레이리스트·긴급 광고는 없습니다.");
  }
  lines.push("", "재생 이력은 통계용으로 남습니다. 이 작업은 되돌릴 수 없습니다.");
  if (!confirm(lines.join("\n"))) return;
  const results = await Promise.allSettled(ids.map((id) => api(`/media/${id}`, { method: "DELETE" })));
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length) message(`${ids.length - failed.length}개 삭제, ${failed.length}개 삭제 실패: ${failed.map((result) => result.reason?.message).join(", ")}`);
  else successMessage(`${ids.length}개 미디어를 삭제했습니다.`);
  await refresh();
});
$("#mediaForm [name=file]").addEventListener("change", (event) => {
  const name = event.currentTarget.files?.[0]?.name?.toLowerCase() || "";
  const extension = name.slice(name.lastIndexOf("."));
  const type = [".mp4", ".webm"].includes(extension) ? "video" : [".jpg", ".jpeg", ".png", ".webp"].includes(extension) ? "image" : [".mp3", ".aac", ".wav"].includes(extension) ? "audio" : null;
  if (type) $("#mediaForm [name=media_type]").value = type;
  const nameInput = $("#mediaForm [name=name]");
  if (!nameInput.value && name) nameInput.value = event.currentTarget.files[0].name.replace(/\.[^.]+$/, "");
});
$("#selectAllDevices").addEventListener("change", (event) => {
  document.querySelectorAll(".device-check").forEach((input) => { input.checked = event.currentTarget.checked; });
});
$("#deviceRows").addEventListener("change", updateSelectAllDevices);
$("#deviceFilter").addEventListener("change", () => { const saved = captureUiState(); renderDeviceRows(); restoreUiState(saved); });
$("#deleteSelectedDevices").addEventListener("click", async () => {
  const ids = [...document.querySelectorAll(".device-check:checked")].map((input) => input.value);
  if (!ids.length) { message("삭제할 모니터를 선택하세요."); return; }
  if (!confirm(`${ids.length}개 모니터를 삭제하시겠습니까? 관련 재생기록과 긴급광고도 함께 삭제됩니다.`)) return;
  const results = await Promise.allSettled(ids.map((id) => api(`/devices/${id}`, { method: "DELETE" })));
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length) message(`${ids.length - failed.length}개 삭제, ${failed.length}개 삭제에 실패했습니다.`);
  else successMessage(`${ids.length}개 모니터를 삭제했습니다.`);
  await refresh();
});
$("#editSelectedDevice").addEventListener("click", () => {
  const ids = [...document.querySelectorAll(".device-check:checked")].map((input) => input.value);
  if (ids.length !== 1) { message("정보를 변경할 모니터 한 대를 선택하세요."); return; }
  openDeviceEdit(ids[0]);
});
function openDeviceEdit(deviceId) {
  const device = state.devices.find((row) => row.id === deviceId);
  if (!device) { message("선택한 모니터 정보를 찾을 수 없습니다."); return; }
  const form = $("#deviceEditForm");
  form.elements.original_device_id.value = device.id;
  form.elements.display_name.value = device.display_name || "";
  form.elements.zone.value = device.zone || "";
  const dialog = $("#deviceEditDialog");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}
$("#deviceEditForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const originalId = form.get("original_device_id");
  try {
    await api(`/devices/${originalId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: String(form.get("display_name") || "").trim() || null,
        zone: String(form.get("zone") || "").trim() || null,
        device_id: String(form.get("original_device_id") || "").trim(),
      }),
    });
    $("#deviceEditDialog").close();
    successMessage("모니터 정보를 변경했습니다.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#cancelDeviceEdit").addEventListener("click", () => {
  $("#deviceEditDialog").close();
});
$("#playlistItemRows").addEventListener("click", async (event) => {
  const id = event.target.dataset.id; if (!id || !state.selectedPlaylistId) return;
  try {
    if (event.target.classList.contains("move-item")) {
      await api(`/playlists/${state.selectedPlaylistId}/items/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ position: Number(event.target.dataset.position) }) });
      successMessage("재생 순서를 변경했습니다.");
    } else if (event.target.classList.contains("save-duration")) {
      const value = Number(document.querySelector(`.duration-input[data-id="${id}"]`).value);
      if (value < 1 || value > 3600) throw new Error("이미지 재생시간은 1~3,600초로 입력하세요.");
      await api(`/playlists/${state.selectedPlaylistId}/items/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ duration_seconds: value }) });
      successMessage("이미지 재생시간을 저장했습니다.");
    } else if (event.target.classList.contains("delete-playlist-item")) {
      if (!confirm("선택한 미디어를 이 플레이리스트에서 제거하시겠습니까? 원본 파일은 삭제되지 않습니다.")) return;
      await api(`/playlists/${state.selectedPlaylistId}/items/${id}`, { method: "DELETE" }); successMessage("플레이리스트에서 미디어를 제거했습니다.");
    } else return;
    await refresh();
  } catch (error) { message(error.message); }
});
$("#deleteSelectedPlaylistItems").addEventListener("click", async () => {
  if (!state.selectedPlaylistId) return;
  const ids = [...document.querySelectorAll(".playlist-item-check:checked")].map((input) => input.value);
  if (!ids.length) { message("삭제할 플레이리스트 항목을 선택하세요."); return; }
  if (!confirm(`${ids.length}개 미디어를 이 플레이리스트에서 제거하시겠습니까?`)) return;
  const results = await Promise.allSettled(ids.map((id) => api(`/playlists/${state.selectedPlaylistId}/items/${id}`, { method: "DELETE" })));
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length) message(`${ids.length - failed.length}개 제거, ${failed.length}개 처리 실패`);
  else successMessage(`${ids.length}개 미디어를 제거했습니다.`);
  await refresh();
});
$("#savePlaylistDevices").addEventListener("click", async () => {
  if (!state.selectedPlaylistId) return;
  const deviceIds = [...document.querySelectorAll(".playlist-device-check:checked")].map((input) => input.value);
  try {
    await api(`/playlists/${state.selectedPlaylistId}/devices`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device_ids: deviceIds }) });
    const overridden = deviceIds.filter((id) => statusFor(id)?.layout?.enabled).length;
    successMessage(`${deviceIds.length}개 모니터에 기본 배정을 저장했습니다.`);
    if (overridden) message(`저장했습니다. 단, ${overridden}대는 그룹 화면 편성이 켜져 있어 화면에는 화면 편성이 계속 재생됩니다.`);
    await refresh();
  } catch (error) { message(error.message); }
});
$("#urgentTargetType").addEventListener("change", renderUrgentTargets);
$("#urgentForm").addEventListener("submit", async (event) => { event.preventDefault(); const form = new FormData(event.currentTarget);
  const targetType = form.get("target_type");
  const targetId = form.get("target_id") || null;
  if (targetType !== "all" && !targetId) { message("긴급 광고 대상을 선택하세요."); return; }
  try {
    await api("/urgent-insertions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      tenant_id: state.user.tenant_id, media_id: form.get("media_id"), name: form.get("name"),
      device_id: targetType === "device" ? targetId : null, group_id: targetType === "group" ? targetId : null,
      start_at: new Date(form.get("start_at")).toISOString(), end_at: new Date(form.get("end_at")).toISOString(), priority: Number(form.get("priority")),
    }) });
    successMessage("긴급 광고를 등록했습니다. 아래 목록에서 상태를 확인하세요.");
    await refresh();
  } catch (error) { message(error.message); }
});
$("#urgentForm [name=start_at]").value = localDateTime(); $("#urgentForm [name=end_at]").value = localDateTime(60);
// Poll device status so the monitor dashboard reflects heartbeat changes without
// requiring the operator to reload the page manually.
setInterval(() => {
  if (!state.token || !state.user || document.querySelector("dialog[open]")) return;
  refresh({ poll: true }).catch(() => {});
}, 15000);
if (state.token && state.user) showApp();

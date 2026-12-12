/* JBD Fixed Media CMS - browser-only demo backend.
 * Replaces fetch("/api/v1/...") with an in-memory copy of a mart's data, so the real v2 admin UI
 * runs on static hosting. Changes live in this tab only; reloading restores the sample data.
 * The routing rules below mirror the CMS server (playback priority, dashboard alerts, usage lists). */
(function () {
  "use strict";
  const SNAP = window.__DEMO_SNAPSHOT__;
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const store = clone(SNAP);
  const OFFLINE_AFTER_MS = 180 * 1000;
  const LOW_STORAGE = 1000000000;
  const blobUrls = {};
  const TS = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z?$/;
  const delta = Date.now() - Date.parse(store.generated_at);
  const iso = (ms) => new Date(ms).toISOString();
  const parse = (v) => (v ? Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(v) ? v : v + "Z") : NaN);
  (function shift(node) {
    if (Array.isArray(node)) return node.forEach(shift);
    if (node && typeof node === "object") {
      for (const key of Object.keys(node)) {
        const value = node[key];
        if (typeof value === "string" && TS.test(value) && key !== "observed_at") node[key] = iso(parse(value) + delta);
        else if (typeof value === "string" && key === "observed_at") node[key] = iso(parse(value) + delta);
        else shift(value);
      }
    }
  })(store);

  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
  const nowMs = () => Date.now();
  const tenant = store.tenant_id;
  const byId = (rows, id) => rows.find((row) => row.id === id);
  const live = new Set(store.devices.filter((d) => d.last_seen_at && nowMs() - parse(d.last_seen_at) < OFFLINE_AFTER_MS).map((d) => d.id));
  function touchLive() {
    for (const device of store.devices) if (live.has(device.id)) { device.last_seen_at = iso(nowMs() - 5000 - Math.floor(Math.random() * 40000)); device.status = "online"; }
  }
  const recent = (ts) => !!ts && nowMs() - parse(ts) < OFFLINE_AFTER_MS;
  const mediaFile = (m) => !!m.file_name;
  const mediaUrl = (m) => blobUrls[m.id] || `./media/${m.file_name}`;
  const hasFile = (m) => m && m.active && mediaFile(m);

  class HttpError extends Error { constructor(status, detail) { super(detail); this.status = status; this.detail = detail; } }
  const bad = (detail, status = 422) => { throw new HttpError(status, detail); };

  // ---------- derived views (same rules as the server) ----------
  const urgentActive = () => store.urgent.filter((u) => u.active && parse(u.start_at) <= nowMs() && nowMs() < parse(u.end_at)).sort((a, b) => b.priority - a.priority);
  const urgentFor = (rows, device) => rows.filter((u) => {
    if (u.device_id && u.device_id !== device.id) return false;
    if (u.group_id && u.group_id !== device.group_id) return false;
    if (u.zone && u.zone !== device.zone) return false;
    return true;
  });
  const layoutFor = (device) => {
    const group = device.group_id ? store.group_layouts.find((l) => l.group_id === device.group_id) : null;
    if (group) return { layout: group, scope: "group" };
    const own = store.screen_layouts.find((l) => l.device_id === device.id);
    return own ? { layout: own, scope: "device" } : { layout: null, scope: null };
  };
  function playbackStatus() {
    const rows = urgentActive();
    return store.devices.slice().sort((a, b) => a.display_name.localeCompare(b.display_name, "ko")).map((device) => {
      const group = device.group_id ? byId(store.groups, device.group_id) : null;
      const { layout, scope } = layoutFor(device);
      const assigned = device.assigned_playlist_id ? byId(store.playlists, device.assigned_playlist_id) : null;
      const urgent = urgentFor(rows, device).filter((u) => hasFile(byId(store.media, u.media_id)));
      const layoutOn = !!(layout && layout.enabled);
      const source = urgent.length ? "urgent" : layoutOn ? (scope === "group" ? "group_layout" : "device_layout") : assigned ? "playlist" : "none";
      const regions = layout ? layout.regions.slice().sort((a, b) => a.z_index - b.z_index).map((r) => {
        const pl = r.playlist_id ? byId(store.playlists, r.playlist_id) : null;
        return { name: r.name, playlist_id: r.playlist_id, playlist_name: pl ? pl.name : null, x_percent: r.x_percent, y_percent: r.y_percent, width_percent: r.width_percent, height_percent: r.height_percent, z_index: r.z_index };
      }) : [];
      return {
        device_id: device.id, device_code: device.device_code, display_name: device.display_name, online: recent(device.last_seen_at),
        group_id: group ? group.id : null, group_name: group ? group.name : null, source,
        urgent: urgent.map((u) => ({ id: u.id, name: u.name, end_at: u.end_at })),
        layout: layout ? { scope, name: layout.name, enabled: layout.enabled, aspect_ratio: layout.aspect_ratio, regions } : null,
        assigned_playlist_id: assigned ? assigned.id : null, assigned_playlist_name: assigned ? assigned.name : null,
        assigned_playlist_overridden: !!(assigned && layoutOn),
      };
    });
  }
  function dashboard() {
    touchLive();
    const devices = store.devices.slice().sort((a, b) => a.display_name.localeCompare(b.display_name, "ko"));
    const online = devices.filter((d) => recent(d.last_seen_at)).length;
    const status = playbackStatus();
    return {
      tenant_id: tenant, devices_total: devices.length, devices_online: online, devices_offline: devices.length - online,
      media_total: store.media.length, playlists_total: store.playlists.length, offline_after_seconds: 180,
      alerts: {
        offline_devices: devices.filter((d) => !recent(d.last_seen_at)).map((d) => ({ id: d.id, display_name: d.display_name, device_code: d.device_code, last_seen_at: d.last_seen_at })),
        active_urgent: urgentActive().slice().sort((a, b) => parse(a.end_at) - parse(b.end_at)).map((u) => ({ id: u.id, name: u.name, end_at: u.end_at })),
        widget_errors: store.widgets.filter((w) => w.active && w.error).map((w) => ({ id: w.id, name: w.name, error: w.error })),
        devices_without_source: status.filter((r) => r.source === "none").map((r) => ({ id: r.device_id, display_name: r.display_name })),
        low_storage: devices.filter((d) => d.storage_free_bytes != null && d.storage_free_bytes < LOW_STORAGE).map((d) => ({ id: d.id, display_name: d.display_name, storage_free_bytes: d.storage_free_bytes })),
      },
    };
  }
  function mediaUsage() {
    const usage = {};
    const slot = (id) => (usage[id] = usage[id] || { playlists: [], urgent_insertions: [] });
    for (const playlist of store.playlists) {
      const detail = store.playlist_details[playlist.id];
      for (const id of new Set(detail.items.map((i) => i.media_id))) slot(id).playlists.push(playlist.name);
    }
    for (const u of store.urgent) if (u.active) slot(u.media_id).urgent_insertions.push(u.name);
    return usage;
  }
  function usageOf(id) {
    const media = byId(store.media, id);
    if (!media) bad("Media not found", 404);
    const playlists = store.playlists.map((p) => ({ id: p.id, name: p.name, item_count: store.playlist_details[p.id].items.filter((i) => i.media_id === id).length })).filter((p) => p.item_count).sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const urgent = store.urgent.filter((u) => u.media_id === id).sort((a, b) => parse(b.start_at) - parse(a.start_at)).map((u) => ({ id: u.id, name: u.name, running: !!(u.active && parse(u.start_at) <= nowMs() && nowMs() < parse(u.end_at)) }));
    return { media_id: id, name: media.name, playlists, urgent_insertions: urgent };
  }
  // The server evaluates item time windows on the UTC clock.
  function itemActive(item, now) {
    const d = new Date(now);
    const today = d.toISOString().slice(0, 10), clock = d.toISOString().slice(11, 19);
    if (item.start_date && today < item.start_date) return false;
    if (item.end_date && today > item.end_date) return false;
    if (item.start_time && clock < item.start_time) return false;
    if (item.end_time && clock >= item.end_time) return false;
    if (item.weekdays && !item.weekdays.split(",").includes(String((d.getUTCDay() + 6) % 7))) return false;
    return true;
  }
  function playlistItems(device, playlist, now) {
    if (!playlist) return [];
    const done = (store.completed[device.id] || {});
    const out = [];
    for (const item of store.playlist_details[playlist.id].items.slice().sort((a, b) => a.position - b.position)) {
      const media = byId(store.media, item.media_id);
      if (!hasFile(media) || !itemActive(item, now)) continue;
      const count = done[item.media_id] || 0;
      if (item.max_play_count && count >= item.max_play_count) continue;
      out.push({ position: item.position, media_id: media.id, media_type: media.media_type, file_name: media.file_name, sha256: media.sha256, duration_seconds: item.duration_seconds, priority: "scheduled", max_play_count: item.max_play_count, completed_count: count, download_url: mediaUrl(media) });
    }
    return out;
  }
  function hashOf(text) { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; return h.toString(16).padStart(8, "0") + "00000000"; }
  function preview(device) {
    touchLive();
    const now = nowMs();
    const items = [];
    for (const u of urgentFor(urgentActive(), device)) {
      const media = byId(store.media, u.media_id);
      if (!hasFile(media)) continue;
      items.push({ position: 0, media_id: media.id, media_type: media.media_type, file_name: media.file_name, sha256: media.sha256, duration_seconds: u.duration_seconds, priority: "urgent", download_url: mediaUrl(media) });
    }
    const assigned = device.assigned_playlist_id ? byId(store.playlists, device.assigned_playlist_id) : null;
    items.push(...playlistItems(device, assigned, now));
    const { layout, scope } = layoutFor(device);
    let layoutValue = null;
    if (layout) {
      layoutValue = {
        id: layout.id, scope: scope || "device", group_id: scope === "group" ? device.group_id : null, name: layout.name, enabled: layout.enabled, aspect_ratio: layout.aspect_ratio, version: layout.version,
        regions: layout.regions.slice().sort((a, b) => a.z_index - b.z_index).map((r) => ({
          id: r.id, name: r.name, playlist_id: r.playlist_id, x_percent: r.x_percent, y_percent: r.y_percent, width_percent: r.width_percent, height_percent: r.height_percent, z_index: r.z_index,
          items: layout.enabled && r.playlist_id ? playlistItems(device, byId(store.playlists, r.playlist_id), now) : [],
        })),
      };
    }
    const widgets = store.widgets.filter((w) => w.active && ((w.configuration.group_id && w.configuration.group_id === device.group_id) || (w.configuration.device_id && w.configuration.device_id === device.id))).map(clone);
    const out = {
      device_id: device.device_code, internal_device_id: device.id, playlist_id: assigned ? assigned.id : null,
      widgets, generated_at: iso(now), items, layout: layoutValue,
      device_status: recent(device.last_seen_at) ? "online" : "offline", last_seen_at: device.last_seen_at,
    };
    out.manifest_version = hashOf(JSON.stringify([items.map((i) => i.media_id + i.priority), layoutValue && layoutValue.regions.map((r) => [r.id, r.x_percent, r.y_percent, r.width_percent, r.height_percent, r.z_index, r.items.map((i) => i.media_id)]), layoutValue && layoutValue.enabled, layoutValue && layoutValue.version]));
    out.widget_version = hashOf(JSON.stringify(widgets.map((w) => [w.id, w.revision, w.fetched_at])));
    return out;
  }

  // ---------- helpers ----------
  function normalize(detail, orderedIds) {
    const rows = new Map(detail.items.map((i) => [i.id, i]));
    detail.items = orderedIds.map((id, index) => { const row = rows.get(id); row.position = index + 1; return row; });
  }
  function plainList(p) { return { tenant_id: p.tenant_id, name: p.name, description: p.description, id: p.id, version: p.version }; }
  function refreshDetail(playlist) {
    const detail = store.playlist_details[playlist.id];
    let total = 0, unknown = false;
    for (const item of detail.items) {
      item.media = clone(byId(store.media, item.media_id));
      const duration = item.media.media_type === "image" ? item.duration_seconds : item.media.duration_seconds;
      if (duration == null) unknown = true; else total += duration;
    }
    detail.total_duration_seconds = total; detail.has_unknown_duration = unknown; detail.version = playlist.version;
    return detail;
  }
  function bump(playlist) { playlist.version += 1; }
  function newDeviceCode() { let code; do { code = Array.from({ length: 6 }, () => "0123456789ABCDEF"[Math.random() * 16 | 0]).join(""); } while (store.devices.some((d) => d.device_code === code)); return code; }
  function layoutOut(layout) { return clone(layout); }
  function checkRegions(body) {
    if (!body.name) bad("name: 필수 항목입니다");
    if (!Array.isArray(body.regions) || body.regions.length < 1 || body.regions.length > 4) bad("regions: 영역은 1~4개여야 합니다");
    const zs = new Set();
    for (const r of body.regions) {
      if (!r.name) bad("regions.name: 영역 이름이 필요합니다");
      if (r.width_percent < 5 || r.height_percent < 5) bad("영역 크기는 최소 5% 이상이어야 합니다");
      if (r.x_percent + r.width_percent > 100.0001) bad("region width exceeds the right edge of the canvas");
      if (r.y_percent + r.height_percent > 100.0001) bad("region height exceeds the bottom edge of the canvas");
      if (r.z_index < 1 || r.z_index > 4) bad("z_index: 겹침 순서는 1~4 입니다");
      zs.add(r.z_index);
    }
    if (zs.size !== body.regions.length) bad("region z_index values must be unique");
  }
  function widgetData(kind, config) {
    if (kind === "weather") return { temperature_c: -1.8, humidity: 55, condition: "맑음", observed_at: iso(nowMs() - 600000), source: "Weather data by Open-Meteo.com (데모 샘플)", source_url: "https://open-meteo.com/", license_url: "https://creativecommons.org/licenses/by/4.0/" };
    if (kind === "rss") return { items: [{ title: "데모 샘플 소식 1: 오늘도 신선한 하루 되세요", published_at: null }, { title: "데모 샘플 소식 2: 매장 이용 안내를 확인하세요", published_at: null }], source: config.source_name || "뉴스" };
    return {};
  }

  // ---------- router ----------
  async function route(method, path, query, body, rawBody) {
    let m;
    if (path === "/auth/login" || path === "/auth/bootstrap") return { access_token: "demo-token", token_type: "bearer", user: store.user };
    if (path === "/auth/me") return store.user;
    if (path === "/dashboard/summary") return dashboard();
    if (path === "/playback-status") { touchLive(); return playbackStatus(); }
    if (path === "/media-usage") return mediaUsage();
    if (path === "/reports/playback") {
      const days = Math.max(1, Math.min(parseInt(query.get("days") || "7", 10), 90));
      const src = store.reports[String(days)] || store.reports["7"];
      return { days, since: iso(nowMs() - days * 86400000), media: src.media.filter((row) => row.media_id == null || byId(store.media, row.media_id)) };
    }
    if (path === "/media") {
      if (method === "GET") return store.media;
      const row = { tenant_id: tenant, name: body.name, media_type: body.media_type, description: body.description || null, tags: body.tags || null, id: uuid(), file_name: null, sha256: null, file_size: null, duration_seconds: null, active: true };
      store.media.unshift(row); return [201, row];
    }
    if ((m = path.match(/^\/media\/([^/]+)\/file$/)) && method === "POST") {
      const media = byId(store.media, m[1]); if (!media) bad("Media not found", 404);
      const file = rawBody instanceof FormData ? rawBody.get("file") : null;
      if (!file || !file.name) bad("파일을 선택하세요");
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const allowed = { image: ["jpg", "jpeg", "png", "webp"], video: ["mp4", "webm"], audio: ["mp3", "aac", "wav"] }[media.media_type] || [];
      if (!allowed.includes(ext)) bad(`지원하지 않는 형식입니다 (${allowed.join(", ")})`);
      media.file_name = file.name; media.file_size = file.size; media.sha256 = hashOf(file.name + file.size + Math.random()) + hashOf(file.name); blobUrls[media.id] = URL.createObjectURL(file);
      for (const detail of Object.values(store.playlist_details)) for (const item of detail.items) if (item.media_id === media.id) item.media = clone(media);
      return [200, media];
    }
    if ((m = path.match(/^\/media\/([^/]+)\/usage$/))) return usageOf(m[1]);
    if ((m = path.match(/^\/media\/([^/]+)$/)) && method === "DELETE") {
      const media = byId(store.media, m[1]); if (!media) bad("Media not found", 404);
      for (const playlist of store.playlists) {
        const detail = store.playlist_details[playlist.id];
        if (detail.items.some((i) => i.media_id === media.id)) { normalize(detail, detail.items.filter((i) => i.media_id !== media.id).sort((a, b) => a.position - b.position).map((i) => i.id)); bump(playlist); refreshDetail(playlist); }
      }
      store.urgent = store.urgent.filter((u) => u.media_id !== media.id);
      store.media = store.media.filter((x) => x.id !== media.id);
      return [204, null];
    }
    if (path === "/playlists") {
      if (method === "GET") return store.playlists.map(plainList);
      if (store.playlists.some((p) => p.name === body.name)) bad("Playlist name already exists for this tenant", 409);
      const row = { tenant_id: tenant, name: body.name, description: body.description || null, id: uuid(), version: 1, active: true };
      store.playlists.unshift(row); store.playlist_details[row.id] = { ...clone(row), items: [], total_duration_seconds: 0, has_unknown_duration: false };
      return [201, plainList(row)];
    }
    if ((m = path.match(/^\/playlists\/([^/]+)\/devices$/)) && method === "PUT") {
      const playlist = byId(store.playlists, m[1]); if (!playlist) bad("Playlist not found", 404);
      const wanted = new Set(body.device_ids), changed = [];
      for (const d of store.devices) {
        const mine = d.assigned_playlist_id === playlist.id;
        if (wanted.has(d.id) && !mine) { d.assigned_playlist_id = playlist.id; changed.push(d); }
        else if (!wanted.has(d.id) && mine) { d.assigned_playlist_id = null; changed.push(d); }
      }
      return changed.map(publicDevice);
    }
    if ((m = path.match(/^\/playlists\/([^/]+)\/items(?:\/([^/]+))?$/))) {
      const playlist = byId(store.playlists, m[1]); if (!playlist) bad("Playlist or media not found", 404);
      const detail = store.playlist_details[playlist.id];
      if (method === "POST") {
        const media = byId(store.media, body.media_id); if (!media) bad("Playlist or media not found", 404);
        if (media.media_type === "image" && body.duration_seconds == null) bad("Image playlist items require a duration between 1 and 3600 seconds");
        if (detail.items.some((i) => i.position === body.position)) bad("Position is already used in this playlist", 409);
        const item = { id: uuid(), media_id: media.id, position: body.position, duration_seconds: body.duration_seconds == null ? null : body.duration_seconds, start_date: body.start_date || null, end_date: body.end_date || null, start_time: body.start_time || null, end_time: body.end_time || null, weekdays: body.weekdays || null, max_play_count: body.max_play_count || null, media: clone(media) };
        detail.items.push(item); detail.items.sort((a, b) => a.position - b.position); bump(playlist); refreshDetail(playlist);
        return [201, { id: item.id, playlist_version: playlist.version }];
      }
      const item = detail.items.find((i) => i.id === m[2]); if (!item) bad("Playlist item not found", 404);
      if (method === "PUT") {
        if ("duration_seconds" in body) { if (item.media.media_type === "image" && body.duration_seconds == null) bad("Image duration is required"); item.duration_seconds = body.duration_seconds; }
        if (body.position != null) {
          const ordered = detail.items.slice().sort((a, b) => a.position - b.position).filter((i) => i.id !== item.id).map((i) => i.id);
          ordered.splice(Math.min(body.position - 1, ordered.length), 0, item.id); normalize(detail, ordered);
        }
        bump(playlist); refreshDetail(playlist); return item;
      }
      if (method === "DELETE") {
        normalize(detail, detail.items.filter((i) => i.id !== item.id).sort((a, b) => a.position - b.position).map((i) => i.id)); bump(playlist); refreshDetail(playlist); return [204, null];
      }
    }
    if ((m = path.match(/^\/playlists\/([^/]+)$/))) {
      const playlist = byId(store.playlists, m[1]); if (!playlist) bad("Playlist not found", 404);
      if (method === "GET") return refreshDetail(playlist);
      if (method === "DELETE") {
        for (const d of store.devices) if (d.assigned_playlist_id === playlist.id) d.assigned_playlist_id = null;
        for (const l of [...store.group_layouts, ...store.screen_layouts]) for (const r of l.regions) if (r.playlist_id === playlist.id) r.playlist_id = null;
        store.playlists = store.playlists.filter((p) => p.id !== playlist.id); delete store.playlist_details[playlist.id]; return [204, null];
      }
    }
    if (path === "/groups") {
      if (method === "GET") return store.groups.slice().sort((a, b) => a.name.localeCompare(b.name, "ko"));
      const name = String(body.name || "").trim(); if (!name) bad("name: 그룹 이름이 필요합니다");
      if (store.groups.some((g) => g.name === name)) bad("Group name already exists", 409);
      const row = { tenant_id: tenant, name, id: uuid(), created_at: iso(nowMs()) }; store.groups.push(row); return [201, row];
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/devices$/)) && method === "PUT") {
      const group = byId(store.groups, m[1]); if (!group) bad("Group not found", 404);
      const wanted = new Set(body.device_ids);
      if (store.devices.some((d) => wanted.has(d.id) && d.group_id && d.group_id !== group.id)) bad("One or more devices already belong to another group", 409);
      for (const d of store.devices) { if (wanted.has(d.id)) d.group_id = group.id; else if (d.group_id === group.id) d.group_id = null; }
      return store.devices.filter((d) => d.group_id === group.id).map(publicDevice);
    }
    if ((m = path.match(/^\/groups\/([^/]+)\/screen-layout$/))) {
      const group = byId(store.groups, m[1]); if (!group) bad("Group not found", 404);
      const index = store.group_layouts.findIndex((l) => l.group_id === group.id);
      if (method === "GET") { if (index < 0) bad("Screen layout not found", 404); return layoutOut(store.group_layouts[index]); }
      if (method === "PUT") {
        checkRegions(body);
        const regions = body.regions.map((r) => ({ name: r.name, playlist_id: r.playlist_id || null, x_percent: r.x_percent, y_percent: r.y_percent, width_percent: r.width_percent, height_percent: r.height_percent, z_index: r.z_index, id: uuid() }));
        let layout = index >= 0 ? store.group_layouts[index] : null;
        if (layout) { Object.assign(layout, { name: body.name, enabled: body.enabled, aspect_ratio: body.aspect_ratio || "16:9", version: layout.version + 1, updated_at: iso(nowMs()), regions }); }
        else { layout = { id: uuid(), tenant_id: tenant, group_id: group.id, name: body.name, enabled: body.enabled, aspect_ratio: body.aspect_ratio || "16:9", version: 1, created_at: iso(nowMs()), updated_at: iso(nowMs()), regions }; store.group_layouts.push(layout); }
        return layoutOut(layout);
      }
      if (method === "DELETE") { store.group_layouts = store.group_layouts.filter((l) => l.group_id !== group.id); return [204, null]; }
    }
    if ((m = path.match(/^\/groups\/([^/]+)$/))) {
      const group = byId(store.groups, m[1]); if (!group) bad("Group not found", 404);
      if (method === "PUT") { if (store.groups.some((g) => g.id !== group.id && g.name === body.name)) bad("Group name already exists", 409); group.name = body.name; return group; }
      if (method === "DELETE") {
        for (const d of store.devices) if (d.group_id === group.id) d.group_id = null;
        for (const u of store.urgent) if (u.group_id === group.id) { u.group_id = null; u.active = false; }
        store.group_layouts = store.group_layouts.filter((l) => l.group_id !== group.id);
        store.groups = store.groups.filter((g) => g.id !== group.id); return [204, null];
      }
    }
    if (path === "/group-screen-layouts") return store.group_layouts.map(layoutOut);
    if (path === "/screen-layouts") return store.screen_layouts.map(layoutOut);
    if (path === "/devices") {
      if (method === "GET") { touchLive(); return store.devices.slice().sort((a, b) => a.display_name.localeCompare(b.display_name, "ko")).map(publicDevice); }
      if (!body.display_name) bad("display_name: 필수 항목입니다");
      const row = { tenant_id: tenant, display_name: body.display_name, device_key: "demo", zone: body.zone || null, mac_address: null, app_version: null, id: uuid(), device_code: newDeviceCode(), widget_report: null, group_id: null, assigned_playlist_id: null, last_seen_at: null, last_played_at: null, status: "offline", storage_free_bytes: null, memory_total_bytes: null, memory_used_bytes: null };
      store.devices.push(row); return [201, publicDevice(row)];
    }
    if ((m = path.match(/^\/devices\/([^/]+)\/playlist$/)) && method === "PUT") {
      const device = byId(store.devices, m[1]); const playlist = byId(store.playlists, body.playlist_id); if (!device || !playlist) bad("Device or playlist not found", 404);
      device.assigned_playlist_id = playlist.id; return publicDevice(device);
    }
    if ((m = path.match(/^\/devices\/([^/]+)\/screen-preview$/))) { const device = byId(store.devices, m[1]); if (!device) bad("Monitor not found", 404); return preview(device); }
    if ((m = path.match(/^\/devices\/([^/]+)\/screen-layout$/))) { if (method === "GET") bad("Screen layout not found", 404); return [204, null]; }
    if ((m = path.match(/^\/devices\/([^/]+)$/))) {
      const device = byId(store.devices, m[1]); if (!device) bad("Device not found", 404);
      if (method === "PUT") { if (body.display_name) device.display_name = String(body.display_name).trim(); if (body.device_id === device.id) device.zone = body.zone || null; return publicDevice(device); }
      if (method === "DELETE") {
        store.urgent = store.urgent.filter((u) => u.device_id !== device.id); store.screen_layouts = store.screen_layouts.filter((l) => l.device_id !== device.id);
        store.devices = store.devices.filter((d) => d.id !== device.id); return [204, null];
      }
    }
    if (path === "/urgent-insertions") {
      if (method === "GET") return store.urgent.slice().sort((a, b) => parse(b.start_at) - parse(a.start_at));
      const media = byId(store.media, body.media_id); if (!media) bad("Media does not belong to this tenant", 403);
      if (!hasFile(media)) bad("Urgent media must be active and uploaded", 409);
      if (!body.name) bad("name: 필수 항목입니다");
      if (parse(body.start_at) >= parse(body.end_at)) bad("end_at must be after start_at");
      const row = { tenant_id: tenant, media_id: media.id, name: body.name, device_id: body.device_id || null, group_id: body.group_id || null, zone: body.zone || null, start_at: iso(parse(body.start_at)), end_at: iso(parse(body.end_at)), priority: body.priority || 100, duration_seconds: body.duration_seconds || null, id: uuid(), active: true, created_at: iso(nowMs()) };
      store.urgent.unshift(row); return [201, row];
    }
    if ((m = path.match(/^\/urgent-insertions\/([^/]+)$/)) && method === "DELETE") {
      const row = byId(store.urgent, m[1]); if (!row) bad("Urgent insertion not found", 404); row.active = false; return [204, null];
    }
    if (path === "/widgets") {
      if (method === "GET") return store.widgets.map(clone);
      return [201, upsertWidget(null, body)];
    }
    if ((m = path.match(/^\/widgets\/([^/]+)(\/refresh)?$/))) {
      const widget = byId(store.widgets, m[1]); if (!widget) bad("Widget not found", 404);
      if (m[2]) { widget.last_attempt_at = iso(nowMs()); if (widget.kind === "clock") { widget.error = null; } widget.revision += 1; if (!widget.error) { widget.data = widgetData(widget.kind, widget.configuration); widget.fetched_at = iso(nowMs()); } return clone(widget); }
      if (method === "PUT") return upsertWidget(widget, body);
      if (method === "DELETE") { store.widgets = store.widgets.filter((w) => w.id !== widget.id); return [204, null]; }
    }
    throw new HttpError(404, "Not found (demo)");
  }
  function upsertWidget(existing, body) {
    const cfg = Object.assign({ group_id: null, device_id: null, x: 0, y: 0, width: 100, height: 12, z: 10, font_size: 28, foreground: "#FFFFFF", background: "#16304A", timezone: "Asia/Seoul", show_seconds: false, location: "서울", latitude: 37.5665, longitude: 126.978, rss_url: "", source_name: "뉴스", refresh_seconds: 900, stale_seconds: 7200, item_count: 10, item_seconds: 8 }, body.configuration || {});
    if (!body.name) bad("name: 필수 항목입니다");
    if (!!cfg.group_id === !!cfg.device_id) bad("대상 그룹 또는 모니터 중 하나를 지정하세요");
    if (cfg.x + cfg.width > 100.001 || cfg.y + cfg.height > 100.001) bad("위젯 영역은 화면 안에 있어야 합니다");
    if (body.kind === "rss" && !/^https:\/\/[^/:@]+(\/|$)/.test(cfg.rss_url || "")) bad("RSS는 공개 HTTPS 주소만 지원합니다");
    const widget = existing || { id: uuid(), tenant_id: tenant, revision: 0, data: {}, fetched_at: null, error: null };
    Object.assign(widget, { name: body.name, kind: body.kind, active: body.active !== false, configuration: cfg });
    widget.revision += 1; widget.data = widgetData(widget.kind, cfg); widget.fetched_at = widget.kind === "clock" ? null : iso(nowMs()); widget.error = null;
    if (!existing) store.widgets.push(widget);
    return clone(widget);
  }
  function publicDevice(d) { const copy = clone(d); delete copy.device_key; return copy; }

  // ---------- fetch override ----------
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const url = typeof input === "string" ? input : input.url;
    const match = url.match(/^(?:https?:\/\/[^/]+)?\/api\/v1(\/[^?]*)(?:\?(.*))?$/);
    if (!match) return realFetch(input, init);
    const method = (init.method || (typeof input !== "string" && input.method) || "GET").toUpperCase();
    let body = null, rawBody = init.body;
    if (typeof rawBody === "string") { try { body = JSON.parse(rawBody); } catch (e) { body = null; } }
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 60));
    try {
      let result = await route(method, match[1], new URLSearchParams(match[2] || ""), body || {}, rawBody);
      let status = 200;
      if (Array.isArray(result) && result.length === 2 && typeof result[0] === "number") { status = result[0]; result = result[1]; }
      if (status === 204 || result === null) return new Response(null, { status: status === 200 ? 204 : status });
      return new Response(JSON.stringify(result), { status, headers: { "Content-Type": "application/json" } });
    } catch (error) {
      if (error instanceof HttpError) return new Response(JSON.stringify({ detail: error.detail }), { status: error.status, headers: { "Content-Type": "application/json" } });
      console.error("[demo]", error);
      return new Response(JSON.stringify({ detail: "데모 처리 중 오류가 발생했습니다" }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
  };
  // Open directly on the app: the demo has no real accounts.
  try {
    localStorage.setItem("cms_access_token", "demo-token");
    localStorage.setItem("cms_user", JSON.stringify(store.user));
  } catch (e) { /* storage blocked: the login form still works with the pre-filled demo account */ }
  window.__DEMO_STORE__ = store;
})();

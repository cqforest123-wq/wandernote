// Pending region-request ("采集待办") validation, dedup and export
// shaping. Pure logic, no expo imports, so node tests can cover it
// (scripts/mapPhotoPendingTests.mjs) and the build machine script
// (scripts/build-requested-regions.py) mirrors the same rules.
//
// A request is { center: { lat, lng }, label, requestedAt, id }.
// Dedup key is the centre rounded to 0.01 deg (~1 km): two requests
// that close would cut practically the same 0.16 x 0.12 deg window,
// so the second one is a duplicate, not a new preset.

export const PENDING_REQUEST_SPAN = { lng: 0.16, lat: 0.12 };

export function validateCenter(center) {
  if (!center || typeof center !== 'object') {
    return { ok: false, reason: '缺少中心坐标' };
  }
  const { lat, lng } = center;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, reason: '中心坐标不是有效数字' };
  }
  if (lat < -90 || lat > 90) {
    return { ok: false, reason: `纬度超出范围（${lat}）` };
  }
  if (lng < -180 || lng > 180) {
    return { ok: false, reason: `经度超出范围（${lng}）` };
  }
  // The preset window must stay on the map: a centre this close to a
  // pole / the antimeridian would produce an invalid bbox downstream.
  if (Math.abs(lat) + PENDING_REQUEST_SPAN.lat / 2 > 90) {
    return { ok: false, reason: '太靠近极点，取数窗口超出纬度范围' };
  }
  if (Math.abs(lng) + PENDING_REQUEST_SPAN.lng / 2 > 180) {
    return { ok: false, reason: '太靠近 180 度经线，取数窗口超出经度范围' };
  }
  return { ok: true };
}

export function pendingRequestKey(center) {
  return `${center.lat.toFixed(2)},${center.lng.toFixed(2)}`;
}

export function bboxForPendingRequest(center) {
  return [
    center.lng - PENDING_REQUEST_SPAN.lng / 2,
    center.lat - PENDING_REQUEST_SPAN.lat / 2,
    center.lng + PENDING_REQUEST_SPAN.lng / 2,
    center.lat + PENDING_REQUEST_SPAN.lat / 2,
  ];
}

// Clean a raw list (from disk or an old export): drop invalid entries
// and duplicates, normalise id/label/requestedAt. Never throws - a
// corrupt entry must not take the whole todo list (or the editor's
// render, which calls center.lat.toFixed) down with it.
export function normalizePendingRequests(list) {
  const requests = [];
  const dropped = [];
  const seen = new Set();
  let duplicates = 0;
  for (const raw of Array.isArray(list) ? list : []) {
    const check = validateCenter(raw?.center);
    if (!check.ok) {
      dropped.push({ request: raw ?? null, reason: check.reason });
      continue;
    }
    const key = pendingRequestKey(raw.center);
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    requests.push({
      id: key,
      center: { lat: raw.center.lat, lng: raw.center.lng },
      label: typeof raw.label === 'string' ? raw.label : '',
      requestedAt: Number.isFinite(raw.requestedAt) ? raw.requestedAt : null,
    });
  }
  return { requests, dropped, duplicates };
}

// The existing request a new centre would duplicate (same 0.01-deg
// key), or null. Lets the editor warn BEFORE the tap instead of only
// reporting "already in the list" after it.
export function findPendingDuplicate(list, center) {
  if (!validateCenter(center).ok) return null;
  const key = pendingRequestKey(center);
  return (Array.isArray(list) ? list : []).find(
    (r) => r?.center && pendingRequestKey(r.center) === key,
  ) || null;
}

// Remove one request by id (the dedup key). Pure: cache.js persists
// the result. Unknown id is a no-op, never a throw.
export function removePendingById(list, id) {
  const requests = (Array.isArray(list) ? list : []).filter((r) => r?.id !== id);
  return { requests, removed: requests.length !== (Array.isArray(list) ? list.length : 0) };
}

// Which bundled preset already covers this centre, if any. A todo
// inside a preset bbox is stale (the preset shipped since it was
// filed) and can be deleted instead of exported. `presets` entries
// are { id, label, bbox: [minLng, minLat, maxLng, maxLat] }.
export function pendingPresetCoverage(center, presets) {
  if (!validateCenter(center).ok) return null;
  return (Array.isArray(presets) ? presets : []).find((p) => {
    const b = p?.bbox;
    return Array.isArray(b) && b.length === 4
      && center.lng >= b[0] && center.lat >= b[1]
      && center.lng <= b[2] && center.lat <= b[3];
  }) || null;
}

// requestedAt is epoch ms; old entries may not have one. Honest
// "日期未记录" instead of inventing a date.
export function formatRequestedAt(requestedAt) {
  if (!Number.isFinite(requestedAt)) return '日期未记录';
  const d = new Date(requestedAt);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Shape the export document the build machine consumes. Invalid and
// duplicate entries are reported, not silently shipped.
export function buildRequestsExport(list, exportedAt = new Date().toISOString()) {
  const { requests, dropped, duplicates } = normalizePendingRequests(list);
  return {
    doc: { version: 1, exportedAt, requests },
    dropped,
    duplicates,
  };
}

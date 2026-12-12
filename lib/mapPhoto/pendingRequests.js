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

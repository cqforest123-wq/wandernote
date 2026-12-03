// On-demand OSM vector download for Map Photo.
// Public, free, no account, no key, no tiles: api.openstreetmap.org
// (ODbL, (c) OpenStreetMap contributors) as the primary route, with
// overpass.kumi.systems (filtered highway query, no key) as a
// last-resort fallback - see fetchViaOverpass. overpass-api.de is 406
// always. NOTE (audit 2026-12-03): the fallback uses the FULL window
// bboxForCenter(center, 0.08, 0.06), not a half window as an earlier
// comment claimed; comment fixed to match the code, behaviour unchanged.
// Only highway + coastline ways are kept; everything is
// simplified on-device (see osm.js) and then cached locally (see
// cache.js). A failed download never blanks the map: callers keep the
// previous GeoJSON and surface the error message instead.
import { bboxForCenter, buildGeojson, parseOsmXml, parseOverpassJson, sliceBbox } from './osm';
import { addPendingRequest } from './cache';

const OSM_API = 'https://api.openstreetmap.org/api/0.6/map';
// Overpass, last resort only (measured 2026-12-01): overpass-api.de is
// 406 always; overpass.kumi.systems works for a filtered highway query
// but took 140s for a 1km x 1km Paris box and IncompleteRead after 250s
// on a full preset-size major-only box. It is tried ONCE, major roads
// only, on the full window, after the OSM API path has failed -
// never as the primary route, never for a dense downtown.
const OVERPASS_KUMI = 'https://overpass.kumi.systems/api/interpreter';
const OVERPASS_TIMEOUT_MS = 90000;
const SLICE_TIMEOUT_MS = 60000;
const BETWEEN_SLICES_MS = 10000;
const MAX_SPLIT_DEPTH = 2;
// A single slice larger than this is not parsed on-device: parsing tens of
// MB of XML on a phone is slow and memory-heavy, so the slice is split
// further instead. Dense historic centres (e.g. central Paris: ~14 MB per
// 1 km x 1 km slice) will hit this; those leaf slices are skipped and the
// download still completes with the rest of the window (see below).
const MAX_SLICE_XML_BYTES = 6 * 1024 * 1024;
// Hard stop: if splitting explodes the slice count, the area is too dense
// for the OSM API map call - fail with a clear message instead of
// hammering the API for minutes. (Measured: even Christchurch needs
// dozens of leaves; the build-machine region builder is the answer there.)
const MAX_LEAF_SLICES = 64;
// 429 (rate limit): retry a few times with backoff instead of failing at
// once. The OSM API rate-limits bursts, and a split-heavy download is a
// burst by nature.
// Measured 2026-12-03 00:30: slices 400 ms apart hit 429 with a long
// Retry-After (one 429 stalled the download 10+ min); slices ~10 s apart
// passed for every test region (Queenstown, Dapeng, Torshavn). So the
// inter-slice gap is ~10 s, and a short server Retry-After (<= 60 s) is
// honoured - the app retries instead of sleeping for minutes.
// FAST-FAIL (2026-12-03, v10): a Retry-After far above the 60 s cap
// means the exit IP is in a long limit block, not a transient burst.
// Measured 2026-12-03 15:20: Retry-After 3600 s on the very first slice,
// 4x429, ~193 s wasted per region retrying against the same block.
// So a 429 whose Retry-After exceeds the cap fails IMMEDIATELY (no
// sleep, no retry) with an honest message, and the Overpass fallback is
// skipped too - it was 429 on the same exit IP in the same test.
const MAX_429_RETRIES = 3;
const MAX_RETRY_AFTER_MS = 60000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Honest rate-limit message shown to the user. The 3600 s case is the one
// measured on 2026-12-03: "OSM 限速，约 1 小时后再试".
function rateLimitMessage(retryAfterSec) {
  if (Number.isFinite(retryAfterSec) && retryAfterSec >= 3600) {
    return `OSM 限速，约 ${Math.round(retryAfterSec / 3600)} 小时后再试`;
  }
  if (Number.isFinite(retryAfterSec) && retryAfterSec >= 120) {
    return `OSM 限速，约 ${Math.round(retryAfterSec / 60)} 分钟后再试`;
  }
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return `OSM 限速，约 ${retryAfterSec} 秒后再试`;
  }
  return 'OSM 限速，请约 1 小时后再试';
}

// A 429 that means "the IP is blocked for a long while", not "try again
// in a bit". Carries .rateLimited so fetchMapDataForCenter can skip the
// Overpass fallback (same exit IP, same block) and surface this message
// instead of appending a misleading "该地区太密".
function makeRateLimitError(retryAfterSec) {
  const err = new Error(rateLimitMessage(retryAfterSec));
  err.status = 429;
  err.rateLimited = true;
  err.retryAfterSec = Number.isFinite(retryAfterSec) ? retryAfterSec : null;
  return err;
}

function bboxParam(bbox) {
  return bbox.map((v) => v.toFixed(5)).join(',');
}

async function fetchSliceText(bbox) {
  const url = `${OSM_API}?bbox=${bboxParam(bbox)}`;
  let lastErr = null;
  for (let attempt = 0; attempt <= MAX_429_RETRIES; attempt += 1) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), SLICE_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/xml' },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.status === 429) {
        const retryAfter = parseInt(res.headers?.get?.('Retry-After') || '', 10);
        // Fast-fail: the server wants us to wait far longer than the 60 s
        // cap - sleeping and retrying only burns ~60 s per attempt and
        // fails again (2026-12-03: 3600 s, 4x429, ~193 s per region).
        if (Number.isFinite(retryAfter) && retryAfter > MAX_RETRY_AFTER_MS / 1000) {
          throw makeRateLimitError(retryAfter);
        }
        if (attempt < MAX_429_RETRIES) {
          await sleep(Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * (attempt + 1), MAX_RETRY_AFTER_MS));
          continue;
        }
        // Retries exhausted and still 429: the IP is in a limit block,
        // not a transient blip - say so instead of a bare HTTP code.
        throw makeRateLimitError(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null);
      }
      if (!res.ok) {
        const err = new Error(`OSM API returned HTTP ${res.status} for bbox ${bboxParam(bbox)}`);
        err.status = res.status;
        throw err;
      }
      return await res.text();
    } catch (e) {
      if (e?.name === 'AbortError') throw new Error('下载地图超时（60 秒），请检查网络后重试');
      if (e?.status) throw e;
      lastErr = e;
      if (attempt < MAX_429_RETRIES) {
        await sleep(5000 * (attempt + 1));
        continue;
      }
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error('下载地图失败，请稍后再试');
}

// Fetch one slice; on HTTP 400 (too many nodes) split into quadrants and
// retry, up to MAX_SPLIT_DEPTH deep. A slice that is still too dense at
// max depth is SKIPPED (not fatal): the download completes with the rest
// of the window and the caller reports partial coverage. `leafCount` guards
// against runaway splitting in very dense areas.
async function fetchSliceFeatures(bbox, depth = 0, state = { leaves: 0, skipped: 0 }) {
  let xml;
  try {
    xml = await fetchSliceText(bbox);
  } catch (e) {
    if (e?.status === 400 && depth < MAX_SPLIT_DEPTH) {
      return splitSlice(bbox, depth, state);
    }
    if (e?.status === 400) {
      state.skipped += 1;
      return [];
    }
    throw e;
  }
  if (xml.length > MAX_SLICE_XML_BYTES && depth < MAX_SPLIT_DEPTH) {
    // Too much raw XML to parse on-device: split without parsing.
    return splitSlice(bbox, depth, state);
  }
  if (xml.length > MAX_SLICE_XML_BYTES) {
    state.skipped += 1;
    return [];
  }
  state.leaves += 1;
  if (state.leaves > MAX_LEAF_SLICES) {
    throw new Error('该地区数据过密（道路节点太多），OSM 接口无法一次取回，请缩小地图范围或换个位置');
  }
  return parseOsmXml(xml, bbox);
}

async function splitSlice(bbox, depth, state) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const midLng = (minLng + maxLng) / 2;
  const midLat = (minLat + maxLat) / 2;
  const quads = [
    [minLng, minLat, midLng, midLat],
    [midLng, minLat, maxLng, midLat],
    [minLng, midLat, midLng, maxLat],
    [midLng, midLat, maxLng, maxLat],
  ];
  const out = [];
  for (const q of quads) {
    const feats = await fetchSliceFeatures(q, depth + 1, state);
    out.push(...feats);
    await sleep(BETWEEN_SLICES_MS);
  }
  return out;
}

// Last-resort Overpass fallback: major roads only, full-size window
// (0.08 x 0.06 deg, same as the OSM API window).
// Returns { data, bbox, counts, total, bytes, partial, source } or throws.
// Callers must keep the previous map on failure.
export async function fetchViaOverpass(center, label) {
  const startedAt = Date.now();
  const [minLng, minLat, maxLng, maxLat] = bboxForCenter(center, 0.08, 0.06);
  const query = `[out:json][timeout:80];way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"](${minLat},${minLng},${maxLat},${maxLng});out geom;`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS) : null;
  try {
    const res = await fetch(OVERPASS_KUMI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res.ok) throw new Error(`Overpass 返回 HTTP ${res.status}`);
    const json = await res.json();
    const bbox = [minLng, minLat, maxLng, maxLat];
    const feats = parseOverpassJson(json, bbox);
    if (!feats.length) throw new Error('Overpass 没有返回道路数据');
    const { geojson, counts, total } = buildGeojson(feats, bbox, label || '');
    return { data: geojson, bbox, counts, total, slices: 1, bytes: JSON.stringify(geojson).length, skipped: 0, partial: true, source: 'overpass', fetchMs: Date.now() - startedAt };
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error('Overpass 查询超时（90 秒），请用离线预设或稍后在电脑上采集');
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// A place the user wants but no route can fetch on-device (dense city,
// no cache, both APIs failed). Store it locally so the build machine
// can fulfil it later - the request list lives in the cache index file
// (see cache.js) and is NOT sent anywhere: no account, no server.
export async function requestRegion(center, label) {
  return addPendingRequest({ center, label: label || '', requestedAt: Date.now() });
}

export { listPendingRequests } from './cache';

// Download vector linework for the window centred on `center`.
// Returns { data, bbox, counts, total, slices, bytes }.
// Throws a human-readable Error on network / API failure; callers must
// keep the previous map and show the message.
export async function fetchMapDataForCenter(center, label) {
  if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng)) {
    throw new Error('没有有效的中心坐标，无法下载地图');
  }
  // Primary: OSM API (low-density areas). On failure, one Overpass
  // attempt (major roads only, full window) before giving up - except a
  // long rate-limit (osmErr.rateLimited): then fail fast, no Overpass
  // attempt, the honest rate-limit message goes straight to the user.
  // Single-fetch accounting: every return carries fetchMs + bytes so the
  // UI can show "本次取数 27KB / 3.2秒" - and the screen deletes the
  // cached region when the user leaves or after export (see cache.js).
  const startedAt = Date.now();
  try {
    const res = await fetchViaOsmApi(center, label);
    res.fetchMs = Date.now() - startedAt;
    return res;
  } catch (osmErr) {
    // Fast-fail path: OSM says the exit IP is rate-limited for a long
    // while. The Overpass fallback shares the same exit IP and was 429
    // in the same 2026-12-03 test - trying it only burns ~90 s. Fail
    // now with the honest message; the screen auto-switches to the
    // nearest offline preset on any error (see MapPhotoScreen.js).
    if (osmErr?.rateLimited) throw osmErr;
    try {
      const over = await fetchViaOverpass(center, label);
      over.fetchMs = Date.now() - startedAt;
      over.note = `OSM 接口失败（${osmErr?.message || osmErr}），改用 Overpass 兜底，只取了主干道`;
      return over;
    } catch (overErr) {
      throw new Error(`${osmErr?.message || osmErr}；Overpass 兜底也失败（${overErr?.message || overErr}）。请用离线预设，或点“申请采集此地”让电脑端稍后补上。`);
    }
  }
}

async function fetchViaOsmApi(center, label) {
  const bbox = bboxForCenter(center);
  const slices = sliceBbox(bbox);
  const seen = new Set();
  const all = [];
  const state = { leaves: 0, skipped: 0 };
  for (let i = 0; i < slices.length; i += 1) {
    const feats = await fetchSliceFeatures(slices[i], 0, state);
    for (const f of feats) {
      const key = `${f.properties.kind}|${JSON.stringify(f.geometry.coordinates)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(f);
    }
    if (i < slices.length - 1) await sleep(BETWEEN_SLICES_MS);
  }
  if (!all.length) {
    throw new Error('这个位置没有取到道路或海岸线数据，可能是海域或数据空白区，换个位置试试');
  }
  const { geojson, counts, total } = buildGeojson(all, bbox, label || '');
  const bytes = JSON.stringify(geojson).length;
  return { data: geojson, bbox, counts, total, slices: slices.length, bytes, skipped: state.skipped, partial: state.skipped > 0, source: 'osm-api' };
}

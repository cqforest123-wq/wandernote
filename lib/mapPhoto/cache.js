// Local on-disk cache for on-demand Map Photo vector data.
// Storage: expo-file-system document directory, no network, no account.
// Directory: wandernote-map-photo-cache/  (sibling of the existing
// wandernote-media/ and wandernote-map-photo/ export folders).
// Limits (v3, single-current - user decision 2026-12-01): ONLY the
// current region is kept: 1 entry, 2 MB max. A 100-400 KB region fits
// easily; the moment a new region is saved, the old one is deleted.
// Leaving the editor or finishing an export clears it too (the screen
// calls clearCache() on unmount and after export). Nothing is kept
// long-term: no 20-region / 10 MB cache, no planet preinstall. Bundled
// presets (the 6 + 6 continent examples, ~100-300 KB each) are separate
// - they ship with the app, they are NOT cache, and clearing the cache
// never touches them. Index version 2; v1 entries (no country field)
// still read, grouped as 'unknown'. A cache hit is a plain JSON file read;
// the index is a single JSON file.
import * as FileSystem from 'expo-file-system/legacy';
import { bboxForCenter, pointInBbox } from './osm';
import { normalizePendingRequests, pendingRequestKey, removePendingById, validateCenter } from './pendingRequests';

export const MAP_PHOTO_CACHE_DIR = 'wandernote-map-photo-cache/';
export const MAP_PHOTO_CACHE_INDEX = 'cache-index.json';
export const MAP_PHOTO_CACHE_INDEX_VERSION = 2;
export const MAP_PHOTO_CACHE_MAX_ENTRIES = 1;
export const MAP_PHOTO_CACHE_MAX_BYTES = 2 * 1024 * 1024;

function cacheDir() {
  if (!FileSystem.documentDirectory) throw new Error('Local documents unavailable');
  return `${FileSystem.documentDirectory}${MAP_PHOTO_CACHE_DIR}`;
}

function indexUri() {
  return `${cacheDir()}${MAP_PHOTO_CACHE_INDEX}`;
}

export function cacheFileNameForBbox(bbox) {
  const [minLng, minLat, maxLng, maxLat] = bbox.map((v) => v.toFixed(2));
  return `map-${minLng}_${minLat}_${maxLng}_${maxLat}.json`;
}

async function readIndex() {
  try {
    const raw = await FileSystem.readAsStringAsync(indexUri());
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.entries)) return parsed.entries;
    return [];
  } catch (e) {
    return [];
  }
}

async function writeIndex(entries) {
  await FileSystem.makeDirectoryAsync(cacheDir(), { intermediates: true });
  await FileSystem.writeAsStringAsync(indexUri(), JSON.stringify({ version: MAP_PHOTO_CACHE_INDEX_VERSION, entries }));
}

// Group entries by country for the UI ("Cairo · Egypt · 2 regions").
// v1 entries without a country land in 'unknown'.
export function groupEntriesByCountry(entries) {
  const groups = {};
  for (const e of entries || []) {
    const key = e.country || 'unknown';
    if (!groups[key]) groups[key] = { country: key, continent: e.continent || '', entries: [], bytes: 0 };
    groups[key].entries.push(e);
    groups[key].bytes += e.bytes || 0;
  }
  return Object.values(groups).sort((a, b) => b.bytes - a.bytes);
}

// Delete every cached file + index. Used from the editor's "clear cache".
export async function clearCache() {
  const entries = await readIndex();
  for (const e of entries) {
    try { await FileSystem.deleteAsync(`${cacheDir()}${e.file}`, { idempotent: true }); } catch (err) { /* best effort */ }
  }
  try { await FileSystem.deleteAsync(indexUri(), { idempotent: true }); } catch (err) { /* best effort */ }
  return { deleted: entries.length };
}

// Delete only one country's cached regions.
export async function clearCountry(country) {
  const entries = await readIndex();
  const keep = [];
  let deleted = 0;
  for (const e of entries) {
    if ((e.country || 'unknown') === country) {
      try { await FileSystem.deleteAsync(`${cacheDir()}${e.file}`, { idempotent: true }); } catch (err) { /* best effort */ }
      deleted += 1;
    } else {
      keep.push(e);
    }
  }
  await writeIndex(keep);
  return { deleted, kept: keep.length };
}

// Single-current eviction: keep ONLY the newest entry. Every older
// region file is deleted on the spot - this is what "use it and delete
// it" means. Returns surviving entries (0 or 1).
export async function pruneCache(entries) {
  const sorted = entries.slice().sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
  const newest = sorted[sorted.length - 1];
  const keep = [];
  for (const e of sorted) {
    if (e === newest && (e.bytes || 0) <= MAP_PHOTO_CACHE_MAX_BYTES) {
      keep.push(e);
      continue;
    }
    try {
      await FileSystem.deleteAsync(`${cacheDir()}${e.file}`, { idempotent: true });
    } catch (err) {
      // Best effort: a stale index entry is harmless, it is dropped below.
    }
  }
  return keep;
}

export async function cacheStats() {
  const entries = await readIndex();
  return {
    entries: entries.length,
    totalBytes: entries.reduce((s, e) => s + (e.bytes || 0), 0),
    maxEntries: MAP_PHOTO_CACHE_MAX_ENTRIES,
    maxBytes: MAP_PHOTO_CACHE_MAX_BYTES,
    byCountry: groupEntriesByCountry(entries),
  };
}

// Find a cached region whose bbox contains `center`. Returns
// { data, entry } or null. A corrupt cache file is deleted and ignored.
export async function getCachedMapData(center) {
  if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return null;
  const entries = await readIndex();
  const hit = entries.find((e) => e?.bbox && pointInBbox(center.lng, center.lat, e.bbox));
  if (!hit) return null;
  try {
    const raw = await FileSystem.readAsStringAsync(`${cacheDir()}${hit.file}`);
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.features) || !data.properties?.bbox) throw new Error('bad cache file');
    // Touch for LRU.
    hit.updatedAt = Date.now();
    await writeIndex(entries);
    return { data, entry: hit };
  } catch (e) {
    const rest = entries.filter((x) => x !== hit);
    try {
      await FileSystem.deleteAsync(`${cacheDir()}${hit.file}`, { idempotent: true });
      await writeIndex(rest);
    } catch (err) {
      // Ignore cleanup failures.
    }
    return null;
  }
}

// Save downloaded GeoJSON for its bbox. Returns the index entry.
// `meta` is optional: { country, continent, source } - source is
// 'ondemand' for a phone download, 'build' for a build-machine region
// later copied into the cache, 'preset' for a bundled preset.
export async function saveMapData(data, label, meta = {}) {
  const bbox = data?.properties?.bbox;
  if (!bbox) throw new Error('下载的数据没有范围信息，无法缓存');
  const file = cacheFileNameForBbox(bbox);
  const text = JSON.stringify(data);
  await FileSystem.makeDirectoryAsync(cacheDir(), { intermediates: true });
  await FileSystem.writeAsStringAsync(`${cacheDir()}${file}`, text);
  const entry = {
    file,
    bbox,
    label: label || '',
    country: meta.country || '',
    continent: meta.continent || '',
    source: meta.source || 'ondemand',
    center: { lat: (bbox[1] + bbox[3]) / 2, lng: (bbox[0] + bbox[2]) / 2 },
    bytes: text.length,
    updatedAt: Date.now(),
  };
  const entries = (await readIndex()).filter((e) => e.file !== file);
  entries.push(entry);
  const kept = await pruneCache(entries);
  await writeIndex(kept);
  return entry;
}

// --- Pending region requests (global fulfilment queue) ---
// A place the user wants but no on-device route can fetch (dense city,
// both APIs failed). The request is stored LOCALLY in a separate file
// in the same cache dir - it is never sent anywhere (no account, no
// server). The build machine (Air/VM) reads this list on the next
// sync, builds the region from a Geofabrik extract, and the result
// comes back as a bundled preset or a cache file. One request per
// bbox (deduped to 0.01 deg).
export const MAP_PHOTO_PENDING_REQUESTS = 'pending-requests.json';

function requestsUri() {
  return `${cacheDir()}${MAP_PHOTO_PENDING_REQUESTS}`;
}

export async function listPendingRequests() {
  try {
    const raw = await FileSystem.readAsStringAsync(requestsUri());
    const parsed = JSON.parse(raw);
    // Normalise on read: a corrupt/duplicate entry on disk must not
    // crash the editor render or ship in the export.
    return normalizePendingRequests(parsed?.requests).requests;
  } catch (e) {
    return [];
  }
}

export async function addPendingRequest(req) {
  const check = validateCenter(req?.center);
  if (!check.ok) throw new Error(`采集待办坐标无效：${check.reason}`);
  const list = await listPendingRequests();
  const key = pendingRequestKey(req.center);
  if (list.some((r) => pendingRequestKey(r.center) === key)) {
    return { added: false, total: list.length };
  }
  list.push({ ...req, id: key });
  await FileSystem.makeDirectoryAsync(cacheDir(), { intermediates: true });
  await FileSystem.writeAsStringAsync(requestsUri(), JSON.stringify({ version: 1, requests: list }));
  return { added: true, total: list.length };
}

export async function removePendingRequest(id) {
  const list = await listPendingRequests();
  const { requests, removed } = removePendingById(list, id);
  if (removed) {
    await FileSystem.makeDirectoryAsync(cacheDir(), { intermediates: true });
    await FileSystem.writeAsStringAsync(requestsUri(), JSON.stringify({ version: 1, requests }));
  }
  return { removed, total: requests.length };
}

export async function clearPendingRequests() {
  try { await FileSystem.deleteAsync(requestsUri(), { idempotent: true }); } catch (err) { /* best effort */ }
  return { cleared: true };
}

// Convenience for the editor: the bbox that would be downloaded for a
// centre, so the screen can test containment without downloading.
export function bboxForCenterCached(center) {
  return bboxForCenter(center);
}

// Map Photo route track overlay (2026-12-14, serial round 21 batch 5).
// One route polyline over the map, two honest sources:
//  - hand-drawn: points are fractions of the map area (relX / relY in
//    0..1, unshifted map space, same convention as annotations.js).
//    They are relative to the current map window, NOT geographic
//    coordinates - switch preset / download another area and the line
//    stays at the same relative spot, it does not follow real places.
//  - imported: geographic points { lat, lng } in WGS-84, projected
//    through the current map bbox (projection.js), so they DO follow
//    real places when the map window changes. GCJ-02 input (Gaode /
//    Tencent exports inside mainland China) is NOT auto-converted and
//    will sit a few hundred metres off; the editor copy says so.
// Preview and export both resolve pixels through routeLayout below,
// with the same camera shift (mapOffsetY) the pin and annotations
// use, so PNG (view-shot of the preview), SVG and HTML/PDF agree.
// Import is paste-based (GPX text / GeoJSON / "lat,lng" lines): the
// app has no document-picker dependency and this batch adds none.
import { project } from './projection';

export const MAX_ROUTE_POINTS = 500;
export const MIN_HAND_STEP = 0.004;
export const ROUTE_WIDTH = 3;
export const ROUTE_COLORS = [
  { id: 'orange', label: '橙', value: '#FF6D00' },
  { id: 'blue', label: '蓝', value: '#2979FF' },
  { id: 'green', label: '绿', value: '#00C853' },
  { id: 'purple', label: '紫', value: '#AA00FF' },
  { id: 'white', label: '白', value: '#FFFFFF' },
];
export const DEFAULT_ROUTE_COLOR_ID = 'orange';

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function resolveRouteColor(route) {
  const found = ROUTE_COLORS.find((c) => c.id === route?.colorId);
  return found || ROUTE_COLORS[0];
}
export function normalizeRouteColorId(id) {
  return ROUTE_COLORS.some((c) => c.id === id) ? id : DEFAULT_ROUTE_COLOR_ID;
}

function validLatLng(lat, lng) {
  return isFiniteNumber(lat) && isFiniteNumber(lng)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

// Clean an arbitrary route into { source, colorId, points } or null.
// Junk entries are dropped, never guessed; hand points clamp into the
// map, geo points must be valid lat/lng. Fewer than 2 points is not
// a route yet (a single hand point is kept by the editor while
// drawing, but normalizeRoute is for drawing/export readiness).
export function normalizeRoute(input) {
  if (!input || typeof input !== 'object') return null;
  const source = input.source === 'geo' ? 'geo' : 'hand';
  if (!Array.isArray(input.points)) return null;
  const points = [];
  for (const p of input.points) {
    if (points.length >= MAX_ROUTE_POINTS) break;
    if (!p || typeof p !== 'object') continue;
    if (source === 'geo') {
      if (!validLatLng(p.lat, p.lng)) continue;
      points.push({ lat: p.lat, lng: p.lng });
    } else {
      if (!isFiniteNumber(p.relX) || !isFiniteNumber(p.relY)) continue;
      points.push({ relX: clamp01(p.relX), relY: clamp01(p.relY) });
    }
  }
  if (points.length < 2) return null;
  return { source, colorId: normalizeRouteColorId(input.colorId), points };
}

// Append one hand-drawn point. Starts a fresh hand route when there
// is none or the current route is imported geo (mixing coordinate
// systems in one line would be a lie). Points closer than
// MIN_HAND_STEP to the previous one are skipped so drag-drawing
// does not flood the cap. Returns { route, added, reason, replaced }.
export function addHandPoint(route, relX, relY) {
  if (!isFiniteNumber(relX) || !isFiniteNumber(relY)) {
    return { route: route || null, added: false, reason: 'invalid-position', replaced: false };
  }
  const point = { relX: clamp01(relX), relY: clamp01(relY) };
  const current = route && route.source === 'hand' && Array.isArray(route.points)
    ? route
    : null;
  if (!current) {
    return {
      route: { source: 'hand', colorId: normalizeRouteColorId(route?.colorId), points: [point] },
      added: true,
      reason: null,
      replaced: !!(route && Array.isArray(route.points) && route.points.length),
    };
  }
  if (current.points.length >= MAX_ROUTE_POINTS) {
    return { route: current, added: false, reason: 'full', replaced: false };
  }
  const last = current.points[current.points.length - 1];
  if (last && Math.hypot(point.relX - last.relX, point.relY - last.relY) < MIN_HAND_STEP) {
    return { route: current, added: false, reason: 'too-close', replaced: false };
  }
  return {
    route: { ...current, points: [...current.points, point] },
    added: true,
    reason: null,
    replaced: false,
  };
}

export function undoRoutePoint(route) {
  if (!route || !Array.isArray(route.points) || !route.points.length) {
    return { route: route || null, removed: false };
  }
  const points = route.points.slice(0, -1);
  return { route: points.length ? { ...route, points } : null, removed: true };
}

// Downsample to the cap keeping first + last, evenly strided, so a
// long GPS track keeps its shape instead of being cut off mid-way.
export function capRoutePoints(points) {
  if (points.length <= MAX_ROUTE_POINTS) return { points, sampledFrom: null };
  const out = [];
  const stride = (points.length - 1) / (MAX_ROUTE_POINTS - 1);
  for (let i = 0; i < MAX_ROUTE_POINTS; i += 1) {
    out.push(points[Math.round(i * stride)]);
  }
  return { points: out, sampledFrom: points.length };
}

function parseGpx(text) {
  const points = [];
  let skipped = 0;
  const tagRe = /<(?:trkpt|rtept|wpt)\b[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(text)) !== null) {
    const tag = m[0];
    const latM = /\blat\s*=\s*"(-?[\d.]+)"/i.exec(tag) || /\blat\s*=\s*'(-?[\d.]+)'/i.exec(tag);
    const lonM = /\blon\s*=\s*"(-?[\d.]+)"/i.exec(tag) || /\blon\s*=\s*'(-?[\d.]+)'/i.exec(tag);
    const lat = latM ? Number(latM[1]) : NaN;
    const lng = lonM ? Number(lonM[1]) : NaN;
    if (validLatLng(lat, lng)) points.push({ lat, lng });
    else skipped += 1;
  }
  return { points, skipped };
}

function collectGeoJsonCoords(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((n) => collectGeoJsonCoords(n, out));
    return;
  }
  if (node.type === 'LineString' && Array.isArray(node.coordinates)) {
    node.coordinates.forEach((c) => {
      if (Array.isArray(c) && validLatLng(c[1], c[0])) out.push({ lat: c[1], lng: c[0] });
    });
    return;
  }
  if (node.type === 'MultiLineString' && Array.isArray(node.coordinates)) {
    node.coordinates.forEach((line) => {
      if (Array.isArray(line)) {
        line.forEach((c) => {
          if (Array.isArray(c) && validLatLng(c[1], c[0])) out.push({ lat: c[1], lng: c[0] });
        });
      }
    });
    return;
  }
  ['geometry', 'features', 'geometries'].forEach((k) => collectGeoJsonCoords(node[k], out));
}

function parseGeoJson(text) {
  try {
    const data = JSON.parse(text);
    const points = [];
    collectGeoJsonCoords(data, points);
    return { points, skipped: 0 };
  } catch (e) {
    return { points: [], skipped: 0 };
  }
}

// Plain lines: "lat,lng" per line (comma / space / semicolon
// separated). If the first number cannot be a latitude (|v| > 90)
// but the second can, the pair is read as lng,lat - the only swap
// that is unambiguous; everything else is taken as written.
function parseLatLngLines(text) {
  const points = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/[,;\s]+/).filter(Boolean);
    if (parts.length < 2) { skipped += 1; continue; }
    let a = Number(parts[0]);
    let b = Number(parts[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) { skipped += 1; continue; }
    if (Math.abs(a) > 90 && Math.abs(b) <= 90) { const t = a; a = b; b = t; }
    if (validLatLng(a, b)) points.push({ lat: a, lng: b });
    else skipped += 1;
  }
  return { points, skipped };
}

// Parse pasted route text. Returns { route, format, skipped,
// sampledFrom, reason }: format 'gpx' | 'geojson' | 'lines' | null,
// reason 'empty' | 'unrecognized' | 'too-few' when no route.
export function parseRouteImport(text, colorId) {
  const raw = String(text ?? '');
  if (!raw.trim()) return { route: null, format: null, skipped: 0, sampledFrom: null, reason: 'empty' };
  let format = null;
  let parsed = { points: [], skipped: 0 };
  if (/<(?:trkpt|rtept|wpt)\b/i.test(raw)) {
    format = 'gpx';
    parsed = parseGpx(raw);
  } else if (raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
    format = 'geojson';
    parsed = parseGeoJson(raw);
  } else {
    format = 'lines';
    parsed = parseLatLngLines(raw);
  }
  if (!parsed.points.length) {
    return { route: null, format, skipped: parsed.skipped, sampledFrom: null, reason: 'unrecognized' };
  }
  if (parsed.points.length < 2) {
    return { route: null, format, skipped: parsed.skipped, sampledFrom: null, reason: 'too-few' };
  }
  const capped = capRoutePoints(parsed.points);
  return {
    route: { source: 'geo', colorId: normalizeRouteColorId(colorId), points: capped.points },
    format,
    skipped: parsed.skipped,
    sampledFrom: capped.sampledFrom,
    reason: null,
  };
}

export function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

// Real track length for imported geo routes; null for hand-drawn
// (relative positions have no honest ground scale of their own).
export function routeLengthKm(route) {
  const r = normalizeRoute(route);
  if (!r || r.source !== 'geo') return null;
  let total = 0;
  for (let i = 1; i < r.points.length; i += 1) total += haversineKm(r.points[i - 1], r.points[i]);
  return total;
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4 && bbox.every(isFiniteNumber)
    && bbox[2] > bbox[0] && bbox[3] > bbox[1];
}

// Pixel layout shared by preview + export. Returns null when there
// is no drawable route (or a geo route without a map bbox to project
// through - never invent a position). outsideCount counts geo points
// beyond the current map window: they still draw (SVG clips at the
// edge) but the editor discloses them.
export function routeLayout(route, { mapWidth, mapHeight, mapOffsetY = 0, bbox } = {}) {
  const r = normalizeRoute(route);
  if (!r) return null;
  const w = isFiniteNumber(mapWidth) && mapWidth > 0 ? mapWidth : 0;
  const h = isFiniteNumber(mapHeight) && mapHeight > 0 ? mapHeight : 0;
  if (!w || !h) return null;
  const dy = isFiniteNumber(mapOffsetY) ? mapOffsetY : 0;
  let pixels;
  let outsideCount = 0;
  if (r.source === 'geo') {
    if (!validBbox(bbox)) return null;
    pixels = r.points.map((p) => {
      const px = project(p.lng, p.lat, bbox, w, h);
      if (p.lng < bbox[0] || p.lng > bbox[2] || p.lat < bbox[1] || p.lat > bbox[3]) outsideCount += 1;
      return { x: px.x, y: px.y + dy };
    });
  } else {
    pixels = r.points.map((p) => ({ x: p.relX * w, y: p.relY * h + dy }));
  }
  return {
    source: r.source,
    color: resolveRouteColor(r).value,
    width: ROUTE_WIDTH,
    points: pixels,
    pointsStr: pixels.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    start: pixels[0],
    end: pixels[pixels.length - 1],
    pointCount: pixels.length,
    outsideCount,
    lengthKm: routeLengthKm(r),
  };
}

export function routeSummaryText(route, layout) {
  const r = normalizeRoute(route);
  if (!r) {
    if (route && Array.isArray(route.points) && route.points.length === 1) {
      return '路线已落 1 个点，再点至少 1 个点连成线。';
    }
    return '还没有路线轨迹。';
  }
  if (r.source === 'hand') {
    return `手绘路线 ${r.points.length} 个点（按地图相对位置，换图不跟随真实地点）。`;
  }
  const km = routeLengthKm(r);
  const kmText = km == null ? '' : `，轨迹长约 ${km < 10 ? km.toFixed(2) : km.toFixed(1)} 公里`;
  const outside = layout && layout.outsideCount
    ? `，其中 ${layout.outsideCount} 个点在当前地图范围外（线会画到地图边缘外被裁掉）`
    : '';
  return `导入路线 ${r.points.length} 个点（WGS-84 经纬度）${kmText}${outside}。`;
}

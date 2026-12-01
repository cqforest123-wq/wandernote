// Pure OSM vector helpers for Map Photo on-demand downloads.
// No React Native imports, no network here - fetch lives in downloader.js.
// This file is intentionally testable in plain Node: copy to *.mjs and import.
// Data: OpenStreetMap, ODbL, (c) OpenStreetMap contributors.
// Only highway (major/minor) + natural=coastline ways are kept.

export const MAJOR_HIGHWAYS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
export const MINOR_HIGHWAYS = new Set(['unclassified', 'residential', 'living_street']);

// Default on-demand window: 0.08 deg lng x 0.06 deg lat (~7 x 6.5 km at
// mid-latitudes). Deliberately HALF the preset window: the OSM API map call
// returns every node in the box (buildings, POIs, addresses - not just
// roads), so a 0.16 x 0.12 deg urban window needs dozens of requests and
// hundreds of MB of raw XML, and the API rate-limits (429) after a burst.
// Measured 2026-12-01: a 0.02 x 0.015 deg Christchurch slice is already
// ~15 MB raw; a 0.04 x 0.03 deg slice returns 400 there, as does a
// 0.02 x 0.015 deg Paris slice. Overpass, re-tested 2026-12-01:
// overpass-api.de is 406 always; overpass.kumi.systems WORKS for a
// filtered highway query but is far too slow for dense cities (Paris
// 0.01 x 0.01 deg: 140s / 1.7 MB; Paris major-only 0.16 x 0.12 deg:
// IncompleteRead after 250s at 4.4 MB). So Overpass is a last-resort
// fallback only - see downloader.js - never the primary route. Dense
// cities are built on the build machine from Geofabrik extracts
// (see README). Slices below split a 400 further.
export const DEFAULT_SPAN_LNG = 0.08;
export const DEFAULT_SPAN_LAT = 0.06;
export const MAX_SLICE_LNG = 0.04;
export const MAX_SLICE_LAT = 0.03;
export const MAX_MINOR_FEATURES = 1200;

export function bboxForCenter(center, spanLng = DEFAULT_SPAN_LNG, spanLat = DEFAULT_SPAN_LAT) {
  const lng = center.lng;
  const lat = center.lat;
  return [lng - spanLng / 2, lat - spanLat / 2, lng + spanLng / 2, lat + spanLat / 2];
}

export function pointInBbox(lng, lat, bbox) {
  if (!bbox) return false;
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

// Split a bbox into slices no larger than maxW x maxH degrees.
export function sliceBbox(bbox, maxW = MAX_SLICE_LNG, maxH = MAX_SLICE_LAT) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const cols = Math.max(1, Math.ceil((maxLng - minLng) / maxW - 1e-9));
  const rows = Math.max(1, Math.ceil((maxLat - minLat) / maxH - 1e-9));
  const out = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      out.push([
        minLng + ((maxLng - minLng) * c) / cols,
        minLat + ((maxLat - minLat) * r) / rows,
        minLng + ((maxLng - minLng) * (c + 1)) / cols,
        minLat + ((maxLat - minLat) * (r + 1)) / rows,
      ]);
    }
  }
  return out;
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : null;
}

// Douglas-Peucker simplification, tolerance in degrees. Port of the
// build-machine Python version (build_geojson.py) so preview, export and
// on-demand downloads simplify identically.
export function rdp(points, tol) {
  if (points.length <= 2) return points.slice();
  const perpDist = (p, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const rec = (pts) => {
    if (pts.length <= 2) return pts.slice();
    let dmax = 0;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
      if (d > dmax) {
        dmax = d;
        idx = i;
      }
    }
    if (dmax > tol) return rec(pts.slice(0, idx + 1)).slice(0, -1).concat(rec(pts.slice(idx)));
    return [pts[0], pts[pts.length - 1]];
  };
  return rec(points);
}

function featureLength(coords) {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i += 1) {
    total += Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]);
  }
  return total;
}

// Keep all coast/major lines; keep only the longest minor streets.
export function capMinorFeatures(features, maxMinor = MAX_MINOR_FEATURES) {
  const minors = features.filter((f) => f.properties?.kind === 'minor');
  if (minors.length <= maxMinor) return features;
  const sorted = minors.slice().sort((a, b) => featureLength(b.geometry.coordinates) - featureLength(a.geometry.coordinates));
  const keep = new Set(sorted.slice(0, maxMinor));
  return features.filter((f) => f.properties?.kind !== 'minor' || keep.has(f));
}

// Parse OSM API XML (api.openstreetmap.org/api/0.6/map) into GeoJSON
// LineString features, clipped to the slice bbox. Only highway major/minor
// and natural=coastline ways are kept. Tolerances match build_geojson.py:
// major 0.0005, minor 0.0009, coast 0.0006 degrees.
export function parseOsmXml(xmlText, sliceBbox) {
  const [minLng, minLat, maxLng, maxLat] = sliceBbox;
  const nodes = new Map();
  const nodeRe = /<node\b[^>]*\/>/g;
  let m;
  while ((m = nodeRe.exec(xmlText)) !== null) {
    const id = attr(m[0], 'id');
    const lat = parseFloat(attr(m[0], 'lat') || '');
    const lng = parseFloat(attr(m[0], 'lon') || '');
    if (id && Number.isFinite(lat) && Number.isFinite(lng)) nodes.set(id, [lng, lat]);
  }
  const features = [];
  const wayRe = /<way\b[^>]*>([\s\S]*?)<\/way>/g;
  while ((m = wayRe.exec(xmlText)) !== null) {
    const body = m[1];
    const tags = {};
    const tagRe = /<tag\b[^>]*\/>/g;
    let t;
    while ((t = tagRe.exec(body)) !== null) {
      const k = attr(t[0], 'k');
      const v = attr(t[0], 'v');
      if (k) tags[k] = v || '';
    }
    let kind = null;
    let tol = 0;
    if (tags.natural === 'coastline') {
      kind = 'coast';
      tol = 0.0006;
    } else if (MAJOR_HIGHWAYS.has(tags.highway)) {
      kind = 'major';
      tol = 0.0005;
    } else if (MINOR_HIGHWAYS.has(tags.highway)) {
      kind = 'minor';
      tol = 0.0009;
    } else {
      continue;
    }
    const pts = [];
    const ndRe = /<nd\b[^>]*\/>/g;
    let n;
    while ((n = ndRe.exec(body)) !== null) {
      const ref = attr(n[0], 'ref');
      const p = ref ? nodes.get(ref) : null;
      if (p && p[0] >= minLng && p[0] <= maxLng && p[1] >= minLat && p[1] <= maxLat) pts.push(p);
    }
    const ded = [];
    for (const p of pts) {
      if (!ded.length || ded[ded.length - 1][0] !== p[0] || ded[ded.length - 1][1] !== p[1]) ded.push(p);
    }
    if (ded.length < 2) continue;
    const simp = rdp(ded, tol);
    if (simp.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: { kind, name: tags.name || '', highway: tags.highway || '' },
      geometry: {
        type: 'LineString',
        coordinates: simp.map(([x, y]) => [Math.round(x * 100000) / 100000, Math.round(y * 100000) / 100000]),
      },
    });
  }
  return features;
}

// Parse an Overpass JSON response (out geom) into the same GeoJSON
// LineString features as parseOsmXml. Only highway major/minor and
// natural=coastline ways are kept, same tolerances. Used ONLY as a
// last-resort fallback in downloader.js: measured 2026-12-01, kumi
// took 140s for a 1km x 1km Paris box and IncompleteRead after 250s
// on a full 0.16 x 0.12 deg major-only box - it is not a primary route.
export function parseOverpassJson(json, bbox) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const features = [];
  for (const el of json?.elements || []) {
    if (el.type !== 'way' || !Array.isArray(el.geometry)) continue;
    const tags = el.tags || {};
    let kind = null;
    let tol = 0;
    if (tags.natural === 'coastline') {
      kind = 'coast';
      tol = 0.0006;
    } else if (MAJOR_HIGHWAYS.has(tags.highway)) {
      kind = 'major';
      tol = 0.0005;
    } else if (MINOR_HIGHWAYS.has(tags.highway)) {
      kind = 'minor';
      tol = 0.0009;
    } else {
      continue;
    }
    const pts = el.geometry
      .map((p) => [p.lon, p.lat])
      .filter(([x, y]) => x >= minLng && x <= maxLng && y >= minLat && y <= maxLat);
    const ded = [];
    for (const p of pts) {
      if (!ded.length || ded[ded.length - 1][0] !== p[0] || ded[ded.length - 1][1] !== p[1]) ded.push(p);
    }
    if (ded.length < 2) continue;
    const simp = rdp(ded, tol);
    if (simp.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: { kind, name: tags.name || '', highway: tags.highway || '' },
      geometry: {
        type: 'LineString',
        coordinates: simp.map(([x, y]) => [Math.round(x * 100000) / 100000, Math.round(y * 100000) / 100000]),
      },
    });
  }
  return features;
}

export function buildGeojson(features, bbox, label) {
  const capped = capMinorFeatures(features);
  const counts = {};
  for (const f of capped) counts[f.properties.kind] = (counts[f.properties.kind] || 0) + 1;
  return {
    geojson: {
      type: 'FeatureCollection',
      properties: {
        label: label || '',
        bbox,
        source: 'OpenStreetMap data (c) OpenStreetMap contributors, ODbL; coastline cross-checked with Natural Earth 10m (public domain). Simplified on-device; no tiles, no network at render time.',
        attribution: '(c) OpenStreetMap contributors',
      },
      features: capped,
    },
    counts,
    total: capped.length,
  };
}

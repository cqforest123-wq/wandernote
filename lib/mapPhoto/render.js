// Turn bundled / downloaded GeoJSON LineStrings into SVG polyline point strings.
// Pure local math, no network. Kinds: coast (widest), major, minor (thinnest).
import { project } from './projection';
import { getStyle } from './styles';

export function linesToPolylines(geojson, width, height) {
  const bbox = geojson?.properties?.bbox;
  if (!bbox || !Array.isArray(geojson?.features)) return [];
  const out = [];
  for (const f of geojson.features) {
    if (f?.geometry?.type !== 'LineString') continue;
    const coords = f.geometry.coordinates || [];
    if (coords.length < 2) continue;
    const pts = coords
      .map(([lng, lat]) => project(lng, lat, bbox, width, height))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) continue;
    // Drop consecutive duplicates after rounding to 0.5px (keeps SVG small).
    const clean = [pts[0]];
    for (const p of pts.slice(1)) {
      const last = clean[clean.length - 1];
      if (Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) continue;
      clean.push(p);
    }
    if (clean.length < 2) continue;
    out.push({
      kind: f.properties?.kind || 'minor',
      name: f.properties?.name || '',
      points: clean.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    });
  }
  return out;
}

// Style-aware rendering. `style` is a MAP_PHOTO_STYLES entry (or its id).
// Kept separate from linesToPolylines so preview and export share them.
export function resolveStyle(style) {
  return typeof style === 'string' ? getStyle(style) : style || getStyle('grid');
}

export function filterPolylines(polylines, style) {
  const s = resolveStyle(style);
  if (s.showMinor) return polylines;
  return polylines.filter((l) => l.kind !== 'minor');
}

export function lineColorFor(style, kind) {
  const s = resolveStyle(style);
  return s.lineColors?.[kind] || s.lineColors?.minor || '#FFFFFF';
}

export function lineWidthFor(style, kind) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.widths?.coast ?? 1.2;
  if (kind === 'major') return s.widths?.major ?? 0.9;
  return s.widths?.minor ?? 0.6;
}

export function lineOpacityFor(style, kind) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.opacities?.coast ?? 0.95;
  if (kind === 'major') return s.opacities?.major ?? 0.85;
  return s.opacities?.minor ?? 0.6;
}

// Backwards-compatible helpers (default grid style, white lines).
export function lineStrokeWidth(kind, night) {
  if (kind === 'coast') return night ? 1.4 : 1.2;
  if (kind === 'major') return night ? 1.0 : 0.9;
  return night ? 0.7 : 0.6;
}

export function lineOpacity(kind) {
  if (kind === 'coast') return 0.95;
  if (kind === 'major') return 0.85;
  return 0.6;
}

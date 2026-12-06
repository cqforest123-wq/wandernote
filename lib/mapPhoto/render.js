// Turn bundled / downloaded GeoJSON LineStrings into SVG polyline point strings.
// Pure local math, no network. Kinds: coast (widest), major, minor (thinnest),
// contour (real elevation lines from Copernicus WorldDEM-30 via gdal_contour;
// only drawn when the active style has contour: true, i.e. topo).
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
      index: f.properties?.index === true,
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
  return polylines.filter((l) => {
    // Real contours only in styles that opt in (topo); other styles never draw them.
    if (l.kind === 'contour' && !s.contour) return false;
    if (!s.showMinor && l.kind === 'minor') return false;
    return true;
  });
}

export function lineColorFor(style, kind) {
  const s = resolveStyle(style);
  return s.lineColors?.[kind] || s.lineColors?.minor || '#FFFFFF';
}

export function lineWidthFor(style, kind, index) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.widths?.coast ?? 1.2;
  if (kind === 'major') return s.widths?.major ?? 0.9;
  if (kind === 'contour') return index ? (s.widths?.contourIndex ?? 0.9) : (s.widths?.contour ?? 0.5);
  return s.widths?.minor ?? 0.6;
}

export function lineOpacityFor(style, kind, index) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.opacities?.coast ?? 0.95;
  if (kind === 'major') return s.opacities?.major ?? 0.85;
  if (kind === 'contour') return index ? (s.opacities?.contourIndex ?? 0.8) : (s.opacities?.contour ?? 0.55);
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

// Schematic contour rings (topo style only). These are NOT real elevation
// data: OSM has no contours. They are the fallback for presets that do not
// yet have real contour data (P4 builds real contours from Copernicus
// WorldDEM-30 with gdal_contour on the build machine; when a preset has
// kind:"contour" features, the screen draws those instead and hides these
// rings). The rings are deterministic wobbly closed curves seeded by the
// preset id, so preview and export always match. They are labelled on
// screen and in the README as schematic, never as measured elevation.
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

export function contourRings(width, height, seedStr) {
  if (!width || !height) return [];
  const seed = hashSeed(String(seedStr || 'map'));
  const rnd = (n) => { const x = Math.sin(seed + n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const rings = [];
  for (let c = 0; c < 3; c++) {
    const cx = width * (0.2 + rnd(c * 3) * 0.6);
    const cy = height * (0.25 + rnd(c * 3 + 1) * 0.5);
    const base = Math.min(width, height) * (0.1 + rnd(c * 3 + 2) * 0.08);
    const phase = rnd(c * 7) * Math.PI * 2;
    for (let k = 1; k <= 4; k++) {
      const r = base * k * 0.55;
      const pts = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = 1 + 0.22 * Math.sin(3 * a + phase + k) + 0.12 * Math.sin(5 * a + phase * 2);
        pts.push(`${(cx + Math.cos(a) * r * wob).toFixed(1)},${(cy + Math.sin(a) * r * wob * 0.8).toFixed(1)}`);
      }
      rings.push(pts.join(' '));
    }
  }
  return rings;
}

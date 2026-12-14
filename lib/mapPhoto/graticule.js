// Map Photo graticule (lat/lng grid, 2026-12-15, serial round 25 batch 5).
// A classic atlas-style coordinate grid over the map canvas: vertical
// lines at round longitudes, horizontal lines at round latitudes, edge
// labels (106.5°E / 29.5°N). One definition every renderer shares:
// preview draws graticuleLayout inside its SVG (PNG is a view-shot of
// it), the standalone SVG embeds graticuleSvg, and HTML/PDF embeds that
// same SVG so the grid rides along exactly once - no HTML overlay, no
// double-draw. Default OFF: existing posters keep their exact look
// until the user turns the grid on.
// Honest scope: line positions come from the same Web-Mercator
// projection as the linework (projection.js project), including the
// preview camera shift (mapOffsetY) so grid and roads stay registered.
// It is a poster coordinate cue, not a survey grid: labels are only as
// true as the bbox, and a bbox that cannot support round lines (invalid
// or so small no round line falls inside) draws nothing rather than a
// made-up grid.
import { project } from './projection';

export const GRATICULE_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_GRATICULE = 'off';

// Round degree steps, finest to coarsest. The chosen step aims for
// roughly 3-6 lines across the wider span.
export const GRATICULE_STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];

export function normalizeGraticule(id) {
  return GRATICULE_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_GRATICULE;
}

export function graticuleSummary(state = {}) {
  return normalizeGraticule(state.graticule) === 'on'
    ? '显示经纬网格'
    : '隐藏经纬网格';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function validBbox(bbox) {
  if (!Array.isArray(bbox) || bbox.length !== 4) return false;
  const [minLng, minLat, maxLng, maxLat] = bbox.map(Number);
  return [minLng, minLat, maxLng, maxLat].every(Number.isFinite)
    && maxLng > minLng && maxLat > minLat
    && minLng >= -180 && maxLng <= 180
    && minLat >= -85 && maxLat <= 85;
}

// Pick the step whose line count across `span` degrees lands closest
// to 4 intervals; ties go to the coarser step (fewer, calmer lines).
export function graticuleStep(spanDeg) {
  const span = Number(spanDeg);
  if (!Number.isFinite(span) || span <= 0) return null;
  let best = null;
  for (const step of GRATICULE_STEPS) {
    const intervals = span / step;
    const score = Math.abs(intervals - 4);
    if (!best || score < best.score - 1e-9
      || (Math.abs(score - best.score) <= 1e-9 && step > best.step)) {
      best = { step, score };
    }
  }
  return best.step;
}

// Round multiples of `step` strictly inside (min, max). Edge lines on
// the canvas border are skipped: they would sit under the frame and
// their labels would clip.
function linesInside(min, max, step) {
  const out = [];
  const first = Math.ceil((min + 1e-9) / step);
  for (let k = first; k * step < max - 1e-9; k += 1) {
    // Re-round to kill float dust (0.30000000000000004 -> 0.3).
    out.push(Math.round(k * step * 1e6) / 1e6);
  }
  return out;
}

function decimalsFor(step) {
  if (step >= 1) return 0;
  if (step >= 0.1) return 1;
  return 2;
}

export function formatGraticuleLabel(value, axis, step) {
  const d = decimalsFor(step);
  const hemi = axis === 'lng' ? (value >= 0 ? 'E' : 'W') : (value >= 0 ? 'N' : 'S');
  return `${Math.abs(value).toFixed(d)}°${hemi}`;
}

// Layout for a map canvas of mapWidth x mapHeight, or null when hidden
// or when no round line falls inside the bbox. mapOffsetY is the
// preview camera shift applied to the linework; latitude lines shift
// with it (longitude x positions are unaffected), and lines shifted
// off-canvas are dropped rather than drawn clipped at a wrong place.
// reconciles: every line value is an exact multiple of the step inside
// the bbox, adjacent longitude lines are evenly spaced in px (linear
// in Mercator x), and each drawn position matches project() + offset.
export function graticuleLayout(state = {}, bbox, mapWidth, mapHeight, mapOffsetY = 0) {
  if (normalizeGraticule(state?.graticule) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  const offsetY = Number(mapOffsetY) || 0;
  if (!validBbox(bbox) || !Number.isFinite(w) || !Number.isFinite(h)
    || w < 120 || h < 80) return null;
  const [minLng, minLat, maxLng, maxLat] = bbox.map(Number);
  const step = graticuleStep(Math.max(maxLng - minLng, maxLat - minLat));
  if (!step) return null;
  const u = w / 360;
  const fontSize = round2(Math.max(8, 9 * u));
  const lngLines = linesInside(minLng, maxLng, step).map((lng) => {
    const { x } = project(lng, minLat, bbox, w, h);
    return {
      value: lng,
      x: round2(x),
      label: formatGraticuleLabel(lng, 'lng', step),
      labelX: round2(x),
      labelY: round2(fontSize + 3 * u),
    };
  }).filter((l) => l.x > 2 && l.x < w - 2);
  const latLines = linesInside(minLat, maxLat, step).map((lat) => {
    const { y } = project(minLng, lat, bbox, w, h);
    return {
      value: lat,
      y: round2(y + offsetY),
      label: formatGraticuleLabel(lat, 'lat', step),
      labelX: round2(4 * u),
      labelY: round2(y + offsetY - 3 * u),
    };
  }).filter((l) => l.y > 2 && l.y < h - 2);
  if (!lngLines.length && !latLines.length) return null;
  const multiples = [...lngLines, ...latLines]
    .every((l) => Math.abs(l.value / step - Math.round(l.value / step)) < 1e-6);
  const evenLng = lngLines.length < 3 || lngLines.slice(1).every((l, i) => (
    Math.abs((l.x - lngLines[i].x) - (lngLines[1].x - lngLines[0].x)) < 0.05
  ));
  const projected = lngLines.every((l) => (
    Math.abs(project(l.value, minLat, bbox, w, h).x - l.x) < 0.01
  )) && latLines.every((l) => (
    Math.abs(project(minLng, l.value, bbox, w, h).y + offsetY - l.y) < 0.01
  ));
  return {
    step,
    lngLines,
    latLines,
    fontSize,
    strokeWidth: round2(Math.max(0.5, 0.75 * u)),
    opacity: 0.35,
    labelOpacity: 0.75,
    reconciles: multiples && evenLng && projected,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so the grid appears exactly once.
export function graticuleSvg(state, bbox, mapWidth, mapHeight, mapOffsetY, textColor) {
  const l = graticuleLayout(state, bbox, mapWidth, mapHeight, mapOffsetY);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const parts = [];
  for (const line of l.lngLines) {
    parts.push(`<line x1="${line.x}" y1="0" x2="${line.x}" y2="${mapHeight}" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.opacity}"/>`);
    parts.push(`<text x="${line.labelX}" y="${line.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${line.label}</text>`);
  }
  for (const line of l.latLines) {
    parts.push(`<line x1="0" y1="${line.y}" x2="${mapWidth}" y2="${line.y}" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.opacity}"/>`);
    parts.push(`<text x="${line.labelX}" y="${line.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif">${line.label}</text>`);
  }
  return `<g>${parts.join('')}</g>`;
}

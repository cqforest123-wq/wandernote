// Map Photo centre crosshair (2026-12-15, serial round 28 batch 5).
// Dashed cross lines through the exact map centre with a small ring
// and the centre coordinate label, atlas-style. One definition every
// renderer shares: preview draws crosshairLayout inside its SVG
// (PNG is a view-shot of it), the standalone SVG embeds
// crosshairSvg, and HTML/PDF embeds that same SVG so the crosshair
// rides along exactly once - no HTML overlay, no double-draw.
// Default OFF: existing posters keep their exact look.
// Honest scope: the label is the coordinate at the centre of the
// drawn bbox under the same Web-Mercator projection as the
// linework (unproject of the centre pixel) - a poster reference,
// only as accurate as the map range itself, not a surveyed point.
// It is the map centre, not the photo/pin location; the red pin
// keeps that job. Invalid bbox or a canvas too small draws nothing.
import { unproject } from './projection';

export const CROSSHAIR_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_CROSSHAIR = 'off';

export function normalizeCrosshair(id) {
  return CROSSHAIR_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_CROSSHAIR;
}

export function crosshairSummary(state = {}) {
  return normalizeCrosshair(state.crosshair) === 'on'
    ? '显示中心十字'
    : '隐藏中心十字';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// "29.5630°N 106.5516°E" - hemisphere letters, 4 decimals (~11 m
// steps; more decimals would pretend accuracy the bbox lacks).
export function formatCentreCoord(lat, lng) {
  const la = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`;
  return `${la} ${lo}`;
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((n) => Number.isFinite(Number(n)))
    && Number(bbox[2]) > Number(bbox[0])
    && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90;
}

// Layout for a map canvas of mapWidth x mapHeight, or null when
// hidden, bbox invalid, or canvas too small. reconciles: cross
// lines pass exactly through the centre, ring centred there, and
// the label coordinate unprojects back to the centre pixel.
export function crosshairLayout(state = {}, bbox, mapWidth, mapHeight) {
  if (normalizeCrosshair(state?.crosshair) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 160 || h < 120) return null;
  if (!validBbox(bbox)) return null;
  const bb = bbox.map(Number);
  const cx = round2(w / 2);
  const cy = round2(h / 2);
  const centre = unproject(cx, cy, bb, w, h);
  if (!Number.isFinite(centre.lat) || !Number.isFinite(centre.lng)) return null;
  const u = w / 360;
  const ringR = round2(7 * u);
  const gap = round2(11 * u); // lines stop short of the ring
  const fontSize = round2(Math.max(8, 10 * u));
  const label = formatCentreCoord(centre.lat, centre.lng);
  // Label sits right-below the ring; flip to left when it would
  // run off the right edge (estimated width, CJK-free ASCII text).
  const estLabelW = label.length * fontSize * 0.55;
  const flip = cx + gap + estLabelW > w - 4 * u;
  const labelX = round2(flip ? cx - gap : cx + gap);
  const labelY = round2(cy + gap + fontSize * 0.8);
  const reconciles = Math.abs(cx * 2 - w) < 0.02
    && Math.abs(cy * 2 - h) < 0.02
    && gap > ringR
    && Math.abs(centre.lng - (bb[0] + bb[2]) / 2) < 1e-9
    && centre.lat > bb[1] && centre.lat < bb[3];
  return {
    cx, cy, ringR, gap, fontSize, label, labelX, labelY,
    labelAnchor: flip ? 'end' : 'start',
    centreLat: centre.lat, centreLng: centre.lng,
    strokeWidth: round2(Math.max(0.5, 0.75 * u)),
    dash: `${round2(5 * u)} ${round2(4 * u)}`,
    lineOpacity: 0.55,
    labelOpacity: 0.9,
    reconciles,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so it appears exactly once.
export function crosshairSvg(state, bbox, mapWidth, mapHeight, textColor) {
  const l = crosshairLayout(state, bbox, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  const seg = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.lineOpacity}" stroke-dasharray="${l.dash}"/>`;
  return `<g>${[
    seg(0, l.cy, round2(l.cx - l.gap), l.cy),
    seg(round2(l.cx + l.gap), l.cy, w, l.cy),
    seg(l.cx, 0, l.cx, round2(l.cy - l.gap)),
    seg(l.cx, round2(l.cy + l.gap), l.cx, h),
    `<circle cx="${l.cx}" cy="${l.cy}" r="${l.ringR}" fill="none" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="0.85"/>`,
    `<circle cx="${l.cx}" cy="${l.cy}" r="${round2(Math.max(1, l.strokeWidth * 1.6))}" fill="${color}" fill-opacity="0.9"/>`,
    `<text x="${l.labelX}" y="${l.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="${l.labelAnchor}">${l.label}</text>`,
  ].join('')}</g>`;
}

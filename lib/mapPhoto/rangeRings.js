// Map Photo range rings (distance circles around the pin, 2026-12-15,
// serial round 26 batch 5). Concentric ellipses centred on the red pin
// at round ground distances (step, 2x step, 3x step km), each labelled
// at its top. One definition every renderer shares: preview draws
// rangeRingsLayout inside its SVG (PNG is a view-shot of it), the
// standalone SVG embeds rangeRingsSvg, and HTML/PDF embeds that same
// SVG so the rings ride along exactly once - no HTML overlay, no
// double-draw. Default OFF: existing posters keep their exact look
// until the user turns the rings on.
// Honest scope: radii come from the bbox spans at the centre latitude
// (111.32 km per degree, cos-latitude corrected, same math as the
// scale bar). Horizontal and vertical km-per-px are computed
// separately, so the rings are ellipses whenever the canvas aspect
// stretches the bbox - that is the truthful shape on this canvas, not
// a drawing bug. It is a poster distance cue, not a survey range:
// Mercator scale drifts away from the centre latitude, rings are only
// as true as the bbox, and a ring whose label would fall off-canvas
// keeps its ellipse but drops the label rather than printing it at a
// wrong place. Invalid bbox / latitude / pin / canvas draws nothing.
import { mercatorY } from './projection';

export const RANGE_RINGS_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_RANGE_RINGS = 'off';

// Round distance steps (km), finest to coarsest. The chosen step aims
// for a first ring near 1/6 of the canvas width.
export const RANGE_RING_STEPS_KM = [0.5, 1, 2, 5, 10, 20, 50];

export const RANGE_RING_COUNT = 3;

export function normalizeRangeRings(id) {
  return RANGE_RINGS_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_RANGE_RINGS;
}

export function rangeRingsSummary(state = {}) {
  return normalizeRangeRings(state.rangeRings) === 'on'
    ? '显示距离圈'
    : '隐藏距离圈';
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

// Ground km per canvas px, per axis. X: longitude span at the centre
// latitude. Y: Mercator-y span converted back to ground km at the
// centre latitude (dMercatorY/dLat = pi/180 / cos(lat), so one
// Mercator unit is 111.32 * cos(lat) * 180/pi ground km there).
export function kmPerPxAxes(bbox, centerLat, mapWidth, mapHeight) {
  const [minLng, minLat, maxLng, maxLat] = bbox.map(Number);
  const lat = Number(centerLat);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const widthKm = (maxLng - minLng) * 111.32 * cosLat;
  const heightKm = (mercatorY(maxLat) - mercatorY(minLat))
    * 111.32 * cosLat * (180 / Math.PI);
  return { kmPerPxX: widthKm / mapWidth, kmPerPxY: heightKm / mapHeight };
}

// Pick the step whose first-ring radius lands closest to 1/6 of the
// canvas width; ties go to the coarser step (fewer, calmer rings).
export function rangeRingStepKm(kmPerPxX, mapWidth) {
  const kpp = Number(kmPerPxX);
  const w = Number(mapWidth);
  if (!Number.isFinite(kpp) || kpp <= 0 || !Number.isFinite(w) || w <= 0) return null;
  const targetPx = w / 6;
  let best = null;
  for (const step of RANGE_RING_STEPS_KM) {
    const score = Math.abs(step / kpp - targetPx);
    if (!best || score < best.score - 1e-9
      || (Math.abs(score - best.score) <= 1e-9 && step > best.step)) {
      best = { step, score };
    }
  }
  return best.step;
}

export function formatRangeRingLabel(km) {
  return `${km} km`;
}

// Layout for a map canvas of mapWidth x mapHeight centred on pinPx
// (already camera-shifted by the caller, same pin the preview and
// exporter draw), or null when hidden or inputs cannot support honest
// rings. reconciles: every ring radius times its axis km-per-px
// returns the labelled km, and ring distances are exact step
// multiples.
export function rangeRingsLayout(state = {}, bbox, centerLat, pinPx, mapWidth, mapHeight) {
  if (normalizeRangeRings(state?.rangeRings) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  const lat = Number(centerLat);
  const cx = Number(pinPx?.x);
  const cy = Number(pinPx?.y);
  if (!validBbox(bbox) || !Number.isFinite(lat) || Math.abs(lat) > 85
    || !Number.isFinite(w) || !Number.isFinite(h) || w < 120 || h < 80
    || !Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const { kmPerPxX, kmPerPxY } = kmPerPxAxes(bbox, lat, w, h);
  if (!(kmPerPxX > 0) || !(kmPerPxY > 0)) return null;
  const stepKm = rangeRingStepKm(kmPerPxX, w);
  if (!stepKm) return null;
  const u = w / 360;
  const fontSize = round2(Math.max(8, 9 * u));
  const rings = [];
  for (let i = 1; i <= RANGE_RING_COUNT; i += 1) {
    const km = stepKm * i;
    const rx = km / kmPerPxX;
    const ry = km / kmPerPxY;
    // A first ring too small to read is a made-up cue; refuse rather
    // than draw a blob around the pin.
    if (i === 1 && rx < 12) return null;
    const labelY = cy - ry - 3 * u;
    rings.push({
      km,
      rx: round2(rx),
      ry: round2(ry),
      label: formatRangeRingLabel(km),
      labelX: round2(cx),
      labelY: round2(labelY),
      // Label only when its baseline sits inside the canvas; the
      // ellipse itself may clip at the edges like graticule lines do.
      labelVisible: labelY > fontSize && cx > 16 && cx < w - 16,
    });
  }
  const reconciles = rings.every((r, i) => (
    Math.abs(r.rx * kmPerPxX - r.km) < 0.02
    && Math.abs(r.ry * kmPerPxY - r.km) < 0.02
    && Math.abs(r.km - stepKm * (i + 1)) < 1e-9
  ));
  return {
    stepKm,
    cx: round2(cx),
    cy: round2(cy),
    rings,
    fontSize,
    strokeWidth: round2(Math.max(0.5, 0.75 * u)),
    opacity: 0.4,
    labelOpacity: 0.8,
    kmPerPxX: Math.round(kmPerPxX * 10000) / 10000,
    kmPerPxY: Math.round(kmPerPxY * 10000) / 10000,
    reconciles,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so the rings appear exactly once.
export function rangeRingsSvg(state, bbox, centerLat, pinPx, mapWidth, mapHeight, textColor) {
  const l = rangeRingsLayout(state, bbox, centerLat, pinPx, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const parts = [];
  for (const ring of l.rings) {
    parts.push(`<ellipse cx="${l.cx}" cy="${l.cy}" rx="${ring.rx}" ry="${ring.ry}" fill="none" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.opacity}" stroke-dasharray="4 3"/>`);
    if (ring.labelVisible) {
      parts.push(`<text x="${ring.labelX}" y="${ring.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${ring.label}</text>`);
    }
  }
  return `<g>${parts.join('')}</g>`;
}

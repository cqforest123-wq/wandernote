// Map Photo scale bar + north arrow (2026-12-14, serial round 24 batch 5).
// The preview always drew a scale bar, but the standalone SVG and the
// HTML/PDF export silently dropped it (exporter received scaleKm/scalePx
// and never used them), so a shared export lost the only distance cue.
// This module is the one definition every renderer shares: preview
// (PNG is a view-shot of it), standalone SVG (scaleBarSvg) and HTML/PDF
// (scaleBarHtml, embedded SVG told to skip it so it never double-draws).
// A north arrow joins the bar: this projection is north-up Web-Mercator,
// so "N" points straight up by construction.
// Honest scope: the bar length is derived from the bbox longitude span
// at the centre latitude (111.32 km per degree, cos-latitude corrected,
// same math as projection.js niceScaleKm). It is a poster cue, not a
// survey measurement: Mercator stretches scale away from the centre
// latitude, and the bar is only as true as the bbox it was computed
// from. Invalid bbox / latitude / canvas draws nothing rather than a
// made-up bar; the old preview fallback (5 km / 100 px with no bbox)
// is gone for the same reason.
import { niceScaleKm, scaleBarWidthPx } from './projection';

export const SCALE_BAR_OPTIONS = [
  { id: 'on', labelCn: '显示' },
  { id: 'off', labelCn: '隐藏' },
];

export const DEFAULT_SCALE_BAR = 'on';

export function normalizeScaleBar(id) {
  return SCALE_BAR_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_SCALE_BAR;
}

export function scaleBarSummary(state = {}) {
  return normalizeScaleBar(state.scaleBar) === 'on'
    ? '显示比例尺与指北针'
    : '隐藏比例尺与指北针';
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

// Layout for a map canvas of mapWidth x mapHeight, or null when hidden
// or when the inputs cannot support an honest bar. x is the left edge,
// barY the bar's vertical centre, labelY the text baseline under it.
// The block sits bottom-left above the attribution line (SVG text at
// mapHeight-14, preview fade strip below the map), so the two never
// share a row. reconciles: barPx * kmPerPx returns the labelled km
// (within rounding), and the two half segments sum to the whole bar.
export function scaleBarLayout(state = {}, bbox, centerLat, mapWidth, mapHeight) {
  if (normalizeScaleBar(state?.scaleBar) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  const lat = Number(centerLat);
  if (!validBbox(bbox) || !Number.isFinite(lat) || Math.abs(lat) > 85
    || !Number.isFinite(w) || !Number.isFinite(h) || w < 120 || h < 80) return null;
  const { km, widthKm } = niceScaleKm(bbox, lat);
  if (!Number.isFinite(widthKm) || widthKm <= 0) return null;
  const barPx = scaleBarWidthPx(km, bbox, lat, w);
  const u = w / 360;
  const x = round2(16 * u);
  // A bar wider than the canvas minus margins would lie about its
  // length if clipped, so refuse instead of drawing a truncated bar.
  if (!Number.isFinite(barPx) || barPx < 8 || x + barPx > w - 8 * u) return null;
  const kmPerPx = widthKm / w;
  const halfPx = round2(barPx / 2);
  return {
    km,
    widthKm: round2(widthKm),
    kmPerPx: Math.round(kmPerPx * 10000) / 10000,
    barPx: round2(barPx),
    halfPx,
    // Second half takes the rounding remainder so halves sum exactly.
    half2Px: round2(barPx - halfPx),
    x,
    barY: round2(h - 42 * u),
    barH: round2(Math.max(2, 4 * u)),
    labelY: round2(h - 28 * u),
    fontSize: round2(10 * u),
    label: `0 — ${km} km`,
    north: {
      // North arrow just right of the bar end, same baseline block.
      x: round2(x + barPx + 14 * u),
      tipY: round2(h - 52 * u),
      baseY: round2(h - 38 * u),
      halfW: round2(4 * u),
      labelY: round2(h - 28 * u),
      label: 'N',
    },
    reconciles: Math.abs(barPx * kmPerPx - km) < 0.01
      && Math.abs(halfPx + round2(barPx - halfPx) - round2(barPx)) < 0.01,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
export function scaleBarSvg(state, bbox, centerLat, mapWidth, mapHeight, textColor) {
  const l = scaleBarLayout(state, bbox, centerLat, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const top = round2(l.barY - l.barH / 2);
  const n = l.north;
  return `<g><rect x="${l.x}" y="${top}" width="${l.halfPx}" height="${l.barH}" fill="${color}"/><rect x="${round2(l.x + l.halfPx)}" y="${top}" width="${l.half2Px}" height="${l.barH}" fill="${color}" fill-opacity="0.35"/><text x="${l.x}" y="${l.labelY}" fill="${color}" font-size="${l.fontSize}" font-family="sans-serif">${l.label}</text><polygon points="${n.x},${n.tipY} ${round2(n.x - n.halfW)},${n.baseY} ${round2(n.x + n.halfW)},${n.baseY}" fill="${color}"/><text x="${n.x}" y="${n.labelY}" fill="${color}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${n.label}</text></g>`;
}

// HTML overlay for the PDF/HTML page. The map div is mapHeightPx+40
// tall (fade strip included); the caller passes that full height so
// the block lands in the same place relative to the map bottom as the
// preview. Segments/labels use the same layout numbers as the SVG.
export function scaleBarHtml(state, bbox, centerLat, mapWidth, mapHeight, textColor) {
  const l = scaleBarLayout(state, bbox, centerLat, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const top = round2(l.barY - l.barH / 2);
  const n = l.north;
  const arrowH = round2(n.baseY - n.tipY);
  return `<div style="position:absolute;left:0;top:0;width:${mapWidth}px;height:${mapHeight}px;pointer-events:none;color:${color};font-family:sans-serif"><div style="position:absolute;left:${l.x}px;top:${top}px;width:${l.halfPx}px;height:${l.barH}px;background:${color}"></div><div style="position:absolute;left:${round2(l.x + l.halfPx)}px;top:${top}px;width:${l.half2Px}px;height:${l.barH}px;background:${color};opacity:0.35"></div><div style="position:absolute;left:${l.x}px;top:${round2(l.labelY - l.fontSize)}px;font-size:${l.fontSize}px;white-space:nowrap">${l.label}</div><div style="position:absolute;left:${round2(n.x - n.halfW)}px;top:${n.tipY}px;width:0;height:0;border-left:${n.halfW}px solid transparent;border-right:${n.halfW}px solid transparent;border-bottom:${arrowH}px solid ${color}"></div><div style="position:absolute;left:${round2(n.x - 8)}px;top:${round2(n.labelY - l.fontSize)}px;width:16px;text-align:center;font-size:${l.fontSize}px">${n.label}</div></div>`;
}

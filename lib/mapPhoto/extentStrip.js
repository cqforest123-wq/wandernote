// Map Photo extent strip (2026-12-15, serial round 30 batch 5).
// A small pill at the bottom centre of the map stating how much
// ground the poster covers: width x height in km and the approx
// area. One definition every renderer shares: preview draws
// extentStripLayout inside its SVG (PNG is a view-shot of it), the
// standalone SVG embeds extentStripSvg, and HTML/PDF embeds that
// same SVG so the strip rides along exactly once.
// Default OFF: existing posters keep their exact look.
// Honest scope: sizes are spherical approximations from the bbox
// (111.32 km per degree of longitude scaled by cos(mid-latitude),
// 110.574 km per degree of latitude) - a poster reference for how
// big the covered patch is, not a surveyed measurement; the real
// ground shape is not a rectangle and Mercator stretches with
// latitude. Invalid bbox or a canvas too narrow draws nothing,
// never a truncated label.
export const EXTENT_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_EXTENT_STRIP = 'off';

export function normalizeExtentStrip(id) {
  return EXTENT_STRIP_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_EXTENT_STRIP;
}

export function extentStripSummary(state = {}) {
  return normalizeExtentStrip(state.extentStrip) === 'on'
    ? '显示图幅范围'
    : '隐藏图幅范围';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// km formatting: whole km at 100+, one decimal at 10+, two below -
// more decimals would pretend accuracy the approximation lacks.
export function formatKm(km) {
  if (!Number.isFinite(km) || km <= 0) return '';
  if (km >= 100) return String(Math.round(km));
  if (km >= 10) return km.toFixed(1);
  return km.toFixed(2);
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((n) => Number.isFinite(Number(n)))
    && Number(bbox[2]) > Number(bbox[0])
    && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}

// Ground size of the bbox in km (spherical approximation).
export function extentKm(bbox) {
  if (!validBbox(bbox)) return null;
  const [w, s, e, n] = bbox.map(Number);
  const midLat = (s + n) / 2;
  const widthKm = (e - w) * 111.32 * Math.cos((midLat * Math.PI) / 180);
  const heightKm = (n - s) * 110.574;
  if (!(widthKm > 0) || !(heightKm > 0)) return null;
  return { widthKm, heightKm, areaKm2: widthKm * heightKm, midLat };
}

export function extentLabel(bbox) {
  const ext = extentKm(bbox);
  if (!ext) return '';
  return `图幅 ≈ ${formatKm(ext.widthKm)} × ${formatKm(ext.heightKm)} km · 约 ${formatKm(ext.areaKm2)} km²`;
}

// Layout for a map canvas of mapWidth x mapHeight, or null when
// hidden, bbox invalid, or the pill would not fit. reconciles:
// area is width x height, the pill is centred and fully on canvas.
export function extentStripLayout(state = {}, bbox, mapWidth, mapHeight) {
  if (normalizeExtentStrip(state?.extentStrip) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 260 || h < 140) return null;
  const ext = extentKm(bbox);
  if (!ext) return null;
  const u = w / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  const label = extentLabel(bbox);
  // Estimated text width: CJK/fullwidth glyphs 1em, ASCII 0.55em,
  // spaces 0.3em (same convention as the watermark estimator).
  let units = 0;
  for (const ch of label) {
    if (ch === ' ') units += 0.3;
    else if (ch.codePointAt(0) > 0x2e7f) units += 1;
    else units += 0.55;
  }
  const estTextW = units * fontSize;
  const padX = round2(8 * u);
  const pillW = round2(estTextW + padX * 2);
  if (pillW > w - 16 * u) return null; // never truncate the label
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((w - pillW) / 2);
  const pillY = round2(h - pillH - 8 * u);
  const reconciles = Math.abs(ext.areaKm2 - ext.widthKm * ext.heightKm) < 1e-9
    && Math.abs(pillX * 2 + pillW - w) < 0.02
    && pillX >= 0 && pillY >= 0 && pillY + pillH <= h
    && label.includes(formatKm(ext.widthKm))
    && label.includes(formatKm(ext.heightKm));
  return {
    label, fontSize, pillX, pillY, pillW, pillH,
    pillRx: round2(pillH / 2),
    textX: round2(w / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    widthKm: ext.widthKm, heightKm: ext.heightKm, areaKm2: ext.areaKm2,
    bgOpacity: 0.45, labelOpacity: 0.95,
    reconciles,
  };
}

// Pill background contrasts the text: dark pill under light text,
// light pill under dark text (luminance of the text colour).
// Shared by preview and SVG export so both look the same.
export function extentPillBg(textColor) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(textColor || '').trim());
  if (!m) return '#000000';
  const v = parseInt(m[1], 16);
  const lum = (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  return lum > 0.5 ? '#000000' : '#FFFFFF';
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so it appears exactly once.
export function extentStripSvg(state, bbox, mapWidth, mapHeight, textColor) {
  const l = extentStripLayout(state, bbox, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const bg = extentPillBg(color);
  return `<g><rect x="${l.pillX}" y="${l.pillY}" width="${l.pillW}" height="${l.pillH}" rx="${l.pillRx}" fill="${bg}" fill-opacity="${l.bgOpacity}"/><text x="${l.textX}" y="${l.textY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${l.label}</text></g>`;
}

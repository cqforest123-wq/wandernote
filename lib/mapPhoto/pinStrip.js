// Map Photo pin strip (2026-12-15, serial round 31 batch 5).
// A small pill at the top centre of the map stating where the red
// pin (photo location) is: its coordinates, its great-circle
// distance from the map centre, and the compass direction of the
// pin seen from the centre. One definition every renderer shares:
// preview draws pinStripLayout inside its SVG (PNG is a view-shot
// of it), the standalone SVG embeds pinStripSvg, and HTML/PDF
// embeds that same SVG so the strip rides along exactly once.
// Default OFF: existing posters keep their exact look.
// Honest scope: distance is a spherical (haversine, R=6371 km)
// approximation between the pin and the bbox centre - a poster
// reference, not a surveyed measurement; direction is the initial
// bearing rounded to eight winds. The pin must lie inside the
// bbox: a pin outside the map is not labelled (its dot is not on
// the poster), and invalid input or a too-narrow canvas draws
// nothing, never a truncated label.
export const PIN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_PIN_STRIP = 'off';

export function normalizePinStrip(id) {
  return PIN_STRIP_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_PIN_STRIP;
}

export function pinStripSummary(state = {}) {
  return normalizePinStrip(state.pinStrip) === 'on'
    ? '显示红点坐标'
    : '隐藏红点坐标';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// "29.5650°N 106.5500°E" - hemisphere letters, 4 decimals, same
// convention as crosshair.js / cornerCoords.js.
export function formatPinCoord(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  const la = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`;
  return `${la} ${lo}`;
}

// km formatting: whole km at 100+, one decimal at 10+, two below -
// more decimals would pretend accuracy the approximation lacks.
export function formatPinKm(km) {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km >= 100) return String(Math.round(km));
  if (km >= 10) return km.toFixed(1);
  return km.toFixed(2);
}

const WINDS = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];

// Eight-wind name for a bearing in degrees (0 = north, clockwise).
export function windName(bearingDeg) {
  if (!Number.isFinite(bearingDeg)) return '';
  const idx = Math.round((((bearingDeg % 360) + 360) % 360) / 45) % 8;
  return WINDS[idx];
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((n) => Number.isFinite(Number(n)))
    && Number(bbox[2]) > Number(bbox[0])
    && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}

function validPin(pin) {
  return pin && Number.isFinite(Number(pin.lat)) && Number.isFinite(Number(pin.lng))
    && Math.abs(Number(pin.lat)) <= 90 && Math.abs(Number(pin.lng)) <= 180;
}

// Pin vs bbox centre: haversine distance + initial bearing.
// Null when the pin is invalid or outside the bbox.
export function pinFromCentre(pin, bbox) {
  if (!validPin(pin) || !validBbox(bbox)) return null;
  const lat = Number(pin.lat);
  const lng = Number(pin.lng);
  const [w, s, e, n] = bbox.map(Number);
  if (lng < w || lng > e || lat < s || lat > n) return null;
  const cLat = (s + n) / 2;
  const cLng = (w + e) / 2;
  const rad = Math.PI / 180;
  const dLat = (lat - cLat) * rad;
  const dLng = (lng - cLng) * rad;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(cLat * rad) * Math.cos(lat * rad) * Math.sin(dLng / 2) ** 2;
  const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dLng) * Math.cos(lat * rad);
  const x = Math.cos(cLat * rad) * Math.sin(lat * rad)
    - Math.sin(cLat * rad) * Math.cos(lat * rad) * Math.cos(dLng);
  const bearingDeg = ((Math.atan2(y, x) / rad) + 360) % 360;
  return { lat, lng, centreLat: cLat, centreLng: cLng, distanceKm, bearingDeg };
}

export function pinStripLabel(pin, bbox) {
  const p = pinFromCentre(pin, bbox);
  if (!p) return '';
  const coord = formatPinCoord(p.lat, p.lng);
  // Under ~50 m the bearing is noise; say so instead of a direction.
  if (p.distanceKm < 0.05) return `红点 ${coord} · 图幅中心附近`;
  return `红点 ${coord} · 距中心 ${formatPinKm(p.distanceKm)} km · ${windName(p.bearingDeg)}`;
}

// Layout for a map canvas of mapWidth x mapHeight, or null when
// hidden, pin/bbox invalid, pin outside the bbox, or the pill
// would not fit. reconciles: the pill is centred and fully on
// canvas, and the label carries the pin coordinate and (unless
// at the centre) the formatted distance and wind name.
export function pinStripLayout(state = {}, pin, bbox, mapWidth, mapHeight) {
  if (normalizePinStrip(state?.pinStrip) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 300 || h < 140) return null;
  const p = pinFromCentre(pin, bbox);
  if (!p) return null;
  const label = pinStripLabel(pin, bbox);
  const u = w / 360;
  const fontSize = round2(Math.max(8, 10 * u));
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
  const pillY = state.stripY ?? round2(8 * u);
  const reconciles = Math.abs(pillX * 2 + pillW - w) < 0.02
    && pillX >= 0 && pillY >= 0 && pillY + pillH <= h
    && label.includes(formatPinCoord(p.lat, p.lng))
    && (p.distanceKm < 0.05
      ? label.includes('图幅中心附近')
      : label.includes(formatPinKm(p.distanceKm)) && label.includes(windName(p.bearingDeg)));
  return {
    label, fontSize, pillX, pillY, pillW, pillH,
    pillRx: round2(pillH / 2),
    textX: round2(w / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    distanceKm: p.distanceKm, bearingDeg: p.bearingDeg,
    bgOpacity: 0.45, labelOpacity: 0.95,
    reconciles,
  };
}

// Pill background contrasts the text: dark pill under light text,
// light pill under dark text (luminance of the text colour).
// Shared by preview and SVG export so both look the same.
export function pinPillBg(textColor) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(textColor || '').trim());
  if (!m) return '#000000';
  const v = parseInt(m[1], 16);
  const lum = (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  return lum > 0.5 ? '#000000' : '#FFFFFF';
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so it appears exactly once.
export function pinStripSvg(state, pin, bbox, mapWidth, mapHeight, textColor) {
  const l = pinStripLayout(state, pin, bbox, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const bg = pinPillBg(color);
  return `<g><rect x="${l.pillX}" y="${l.pillY}" width="${l.pillW}" height="${l.pillH}" rx="${l.pillRx}" fill="${bg}" fill-opacity="${l.bgOpacity}"/><text x="${l.textX}" y="${l.textY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${l.label}</text></g>`;
}

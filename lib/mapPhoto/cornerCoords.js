// Map Photo corner coordinates (2026-12-15, serial round 29 batch 5).
// Atlas-style coordinate labels at the four map corners (NW / NE /
// SW / SE) with small L-shaped corner ticks, so a shared poster
// states exactly which geographic extent it covers. One definition
// every renderer shares: preview draws cornerCoordsLayout inside
// its SVG (PNG is a view-shot of it), the standalone SVG embeds
// cornerCoordsSvg, and HTML/PDF embeds that same SVG so the labels
// ride along exactly once - no HTML overlay, no double-draw.
// Default OFF: existing posters keep their exact look.
// Honest scope: the four labels are the bbox corners themselves,
// only as true as the map range; they describe the poster extent,
// not the photo/pin location (the red pin keeps that job), and
// they are not surveyed points. Invalid bbox or a canvas too
// small to hold the labels draws nothing rather than clipped text.

export const CORNER_COORDS_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_CORNER_COORDS = 'off';

export function normalizeCornerCoords(id) {
  return CORNER_COORDS_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_CORNER_COORDS;
}

export function cornerCoordsSummary(state = {}) {
  return normalizeCornerCoords(state.cornerCoords) === 'on'
    ? '显示四角坐标'
    : '隐藏四角坐标';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// "29.5800°N 106.5300°E" - hemisphere letters, 4 decimals, same
// precision convention as the centre crosshair label.
export function formatCornerCoord(lat, lng) {
  const la = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`;
  return `${la} ${lo}`;
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((n) => Number.isFinite(Number(n)))
    && Number(bbox[2]) > Number(bbox[0])
    && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Math.abs(Number(bbox[0])) <= 180 && Math.abs(Number(bbox[2])) <= 180;
}

// Layout for a map canvas of mapWidth x mapHeight, or null when
// hidden, bbox invalid, or canvas too small. reconciles: the four
// labels are exactly the bbox corners, ticks sit inside the
// canvas, and every label's estimated box stays on-canvas.
export function cornerCoordsLayout(state = {}, bbox, mapWidth, mapHeight) {
  if (normalizeCornerCoords(state?.cornerCoords) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 220 || h < 160) return null;
  if (!validBbox(bbox)) return null;
  const [west, south, east, north] = bbox.map(Number);
  const u = w / 360;
  const pad = round2(8 * u);
  const tick = round2(12 * u);
  const fontSize = round2(Math.max(8, 9.5 * u));
  const defs = [
    { id: 'NW', lat: north, lng: west, x: pad, anchor: 'start', top: true },
    { id: 'NE', lat: north, lng: east, x: round2(w - pad), anchor: 'end', top: true },
    { id: 'SW', lat: south, lng: west, x: pad, anchor: 'start', top: false },
    { id: 'SE', lat: south, lng: east, x: round2(w - pad), anchor: 'end', top: false },
  ];
  const corners = defs.map((d) => {
    const label = formatCornerCoord(d.lat, d.lng);
    const estW = label.length * fontSize * 0.55;
    const labelX = d.x;
    const labelY = round2(d.top ? pad + fontSize : h - pad);
    const tickX = d.anchor === 'start' ? pad : round2(w - pad);
    const tickY = d.top ? pad : round2(h - pad);
    const dirX = d.anchor === 'start' ? 1 : -1;
    const dirY = d.top ? 1 : -1;
    return {
      ...d, label, estW: round2(estW), labelX, labelY,
      tickH: { x1: tickX, y1: tickY, x2: round2(tickX + dirX * tick), y2: tickY },
      tickV: { x1: tickX, y1: tickY, x2: tickX, y2: round2(tickY + dirY * tick) },
    };
  });
  const onCanvas = corners.every((c) => {
    const left = c.anchor === 'start' ? c.labelX : c.labelX - c.estW;
    const right = c.anchor === 'start' ? c.labelX + c.estW : c.labelX;
    return left >= 0 && right <= w && c.labelY >= fontSize && c.labelY <= h;
  });
  if (!onCanvas) return null;
  const reconciles = corners.length === 4
    && corners[0].lat === north && corners[0].lng === west
    && corners[1].lat === north && corners[1].lng === east
    && corners[2].lat === south && corners[2].lng === west
    && corners[3].lat === south && corners[3].lng === east
    && corners.every((c) => Math.abs(Math.abs(c.tickH.x2 - c.tickH.x1) - tick) < 0.02
      && Math.abs(Math.abs(c.tickV.y2 - c.tickV.y1) - tick) < 0.02);
  return {
    corners, pad, tick, fontSize,
    strokeWidth: round2(Math.max(0.5, 0.9 * u)),
    tickOpacity: 0.8,
    labelOpacity: 0.92,
    reconciles,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so it appears exactly once.
export function cornerCoordsSvg(state, bbox, mapWidth, mapHeight, textColor) {
  const l = cornerCoordsLayout(state, bbox, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const parts = [];
  for (const c of l.corners) {
    for (const t of [c.tickH, c.tickV]) {
      parts.push(`<line x1="${t.x1}" y1="${t.y1}" x2="${t.x2}" y2="${t.y2}" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.tickOpacity}"/>`);
    }
    parts.push(`<text x="${c.labelX}" y="${c.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="${c.anchor}">${c.label}</text>`);
  }
  return `<g>${parts.join('')}</g>`;
}

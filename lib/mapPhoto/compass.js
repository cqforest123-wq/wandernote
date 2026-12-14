// Map Photo compass rose (eight-point bearing rose, 2026-12-15,
// serial round 27 batch 5). A small atlas-style rose in the map's
// top-right corner: N/E/S/W cardinal ticks with a filled north
// arrow, NE/SE/SW/NW intercardinal ticks, all eight labels. One
// definition every renderer shares: preview draws compassLayout
// inside its SVG (PNG is a view-shot of it), the standalone SVG
// embeds compassSvg, and HTML/PDF embeds that same SVG so the rose
// rides along exactly once - no HTML overlay, no double-draw.
// Default OFF: existing posters keep their exact look (the scale
// bar's plain N arrow stays the only north cue) until the user
// turns the rose on.
// Honest scope: this map is drawn north-up (Web-Mercator linework,
// no rotation anywhere in the pipeline), so the rose is a bearing
// reference for reading the poster, not a measured heading - it
// says nothing about magnetic declination or the photo's facing.
// It sits in the top-right corner and can overlap a right-side
// title; that is the user's call via the toggle, we do not move it
// silently. Canvas too small to hold it legibly draws nothing.
export const COMPASS_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_COMPASS = 'off';

// Clockwise from north, the order bearings are read in.
export const COMPASS_POINTS = [
  { id: 'N', label: 'N', cardinal: true },
  { id: 'NE', label: 'NE', cardinal: false },
  { id: 'E', label: 'E', cardinal: true },
  { id: 'SE', label: 'SE', cardinal: false },
  { id: 'S', label: 'S', cardinal: true },
  { id: 'SW', label: 'SW', cardinal: false },
  { id: 'W', label: 'W', cardinal: true },
  { id: 'NW', label: 'NW', cardinal: false },
];

export function normalizeCompass(id) {
  return COMPASS_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_COMPASS;
}

export function compassSummary(state = {}) {
  return normalizeCompass(state.compass) === 'on'
    ? '显示方位罗盘'
    : '隐藏方位罗盘';
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// Unit vector for a bearing (degrees clockwise from north) in
// canvas coordinates (y down): north is (0,-1), east is (1,0).
export function bearingVector(deg) {
  const rad = (Number(deg) * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

// Layout for a map canvas of mapWidth x mapHeight, or null when
// hidden or the canvas cannot hold the rose legibly. reconciles:
// eight points at exact 45-degree steps, opposite tick ends and
// opposite labels are symmetric about the centre, every label sits
// exactly labelRadius from the centre, and the north arrow tip
// touches the ring.
export function compassLayout(state = {}, mapWidth, mapHeight) {
  if (normalizeCompass(state?.compass) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 180 || h < 140) return null;
  const u = w / 360;
  const radius = round2(24 * u);
  const labelRadius = round2(radius + 10 * u);
  const inset = round2(8 * u);
  const cx = round2(w - inset - labelRadius);
  const cy = round2(inset + labelRadius);
  if (cx - labelRadius < 0 || cy + labelRadius > h) return null;
  const fontSize = round2(Math.max(8, 10 * u));
  const smallFontSize = round2(Math.max(7, 8 * u));
  const points = COMPASS_POINTS.map((p, i) => {
    const angleDeg = i * 45;
    const v = bearingVector(angleDeg);
    const outer = p.cardinal ? radius : round2(radius * 0.82);
    const inner = round2(radius * 0.6);
    return {
      id: p.id,
      label: p.label,
      cardinal: p.cardinal,
      angleDeg,
      x1: round2(cx + v.x * inner),
      y1: round2(cy + v.y * inner),
      x2: round2(cx + v.x * outer),
      y2: round2(cy + v.y * outer),
      labelX: round2(cx + v.x * labelRadius),
      // Baseline nudged down by ~1/3 font so labels centre on the ring.
      labelY: round2(cy + v.y * labelRadius + (p.cardinal ? fontSize : smallFontSize) / 3),
      labelFontSize: p.cardinal ? fontSize : smallFontSize,
    };
  });
  const arrowHalf = round2(5 * u);
  const northArrow = {
    tipX: cx,
    tipY: round2(cy - radius),
    pointsStr: [
      `${cx},${round2(cy - radius)}`,
      `${round2(cx + arrowHalf)},${round2(cy - radius * 0.22)}`,
      `${cx},${round2(cy - radius * 0.4)}`,
      `${round2(cx - arrowHalf)},${round2(cy - radius * 0.22)}`,
    ].join(' '),
  };
  const dist = (x, y) => Math.hypot(x - cx, y - cy);
  const reconciles = points.length === 8
    && points.every((p, i) => p.angleDeg === i * 45)
    && points.every((p, i) => {
      const opp = points[(i + 4) % 8];
      return Math.abs((p.x2 + opp.x2) / 2 - cx) < 0.02
        && Math.abs((p.y2 + opp.y2) / 2 - cy) < 0.02
        && Math.abs(dist(p.labelX, p.labelY - p.labelFontSize / 3) - labelRadius) < 0.02;
    })
    && Math.abs(dist(northArrow.tipX, northArrow.tipY) - radius) < 0.02;
  return {
    cx,
    cy,
    radius,
    labelRadius,
    points,
    northArrow,
    fontSize,
    strokeWidth: round2(Math.max(0.5, 0.75 * u)),
    ringOpacity: 0.45,
    tickOpacity: 0.85,
    labelOpacity: 0.9,
    reconciles,
  };
}

// SVG fragment for the standalone map SVG (map-canvas coordinates).
// HTML/PDF embeds this same SVG, so the rose appears exactly once.
export function compassSvg(state, mapWidth, mapHeight, textColor) {
  const l = compassLayout(state, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const parts = [
    `<circle cx="${l.cx}" cy="${l.cy}" r="${l.radius}" fill="none" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.ringOpacity}"/>`,
  ];
  for (const p of l.points) {
    parts.push(`<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${color}" stroke-width="${l.strokeWidth}" stroke-opacity="${l.tickOpacity}"/>`);
    parts.push(`<text x="${p.labelX}" y="${p.labelY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${p.labelFontSize}" font-family="sans-serif" text-anchor="middle">${p.label}</text>`);
  }
  parts.push(`<polygon points="${l.northArrow.pointsStr}" fill="${color}" fill-opacity="0.95"/>`);
  return `<g>${parts.join('')}</g>`;
}

// 地图照片线条图例条。统计当前实际绘制的折线段数，而非道路数或长度。
// OSM 路线会在路口断段，简化后条数只作图面构成参照。预览和导出
// 共用同一组 polylines；默认关闭，不改变现有画面。
export const LEGEND_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_LEGEND_STRIP = 'off';

export function normalizeLegendStrip(id) {
  return LEGEND_STRIP_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_LEGEND_STRIP;
}

export function legendStripSummary(state = {}) {
  return normalizeLegendStrip(state.legendStrip) === 'on' ? '显示线条图例' : '隐藏线条图例';
}

const KIND_LABELS = [
  ['major', '主干道'],
  ['minor', '次干道'],
  ['coast', '海岸线'],
  ['contour', '等高线'],
  ['other', '其他'],
];

export function countLineKinds(polylines) {
  const counts = { total: 0, major: 0, minor: 0, coast: 0, contour: 0, other: 0 };
  const lines = Array.isArray(polylines) ? polylines : [];
  for (const line of lines) {
    counts.total += 1;
    const kind = ['major', 'minor', 'coast', 'contour'].includes(line?.kind) ? line.kind : 'other';
    counts[kind] += 1;
  }
  return counts;
}

export function legendStripLabel(counts) {
  if (!counts || !(counts.total > 0)) return '';
  return [`线条 ${counts.total}`, ...KIND_LABELS
    .filter(([kind]) => counts[kind] > 0)
    .map(([kind, label]) => `${label} ${counts[kind]}`)].join(' · ');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// 地图顶部居中第二行。标签不截断；reconciles 对账总数、五类计数及画布几何。
export function legendStripLayout(state = {}, polylines, mapWidth, mapHeight) {
  if (normalizeLegendStrip(state?.legendStrip) !== 'on') return null;
  const w = Number(mapWidth);
  const h = Number(mapHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 300 || h < 140) return null;
  const counts = countLineKinds(polylines);
  if (counts.total === 0) return null;
  const label = legendStripLabel(counts);
  const u = w / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) {
    if (ch === ' ') units += 0.3;
    else if (ch.codePointAt(0) > 0x2e7f) units += 1;
    else units += 0.55;
  }
  const estTextW = units * fontSize;
  const padX = round2(8 * u);
  const pillW = round2(estTextW + padX * 2);
  if (pillW > w - 16 * u) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((w - pillW) / 2);
  const pillY = state.stripY ?? round2(30 * u);
  const classTotal = counts.major + counts.minor + counts.coast + counts.contour + counts.other;
  const labelsReconcile = label.includes(`线条 ${counts.total}`)
    && KIND_LABELS.every(([kind, name]) => counts[kind] > 0
      ? label.includes(`${name} ${counts[kind]}`) : !label.includes(`${name} `));
  const reconciles = Math.abs(pillX * 2 + pillW - w) < 0.02
    && pillX >= 0 && pillY >= 0 && pillY + pillH <= h
    && labelsReconcile && classTotal === counts.total && counts.total === polylines.length;
  return {
    label, counts, fontSize, pillX, pillY, pillW, pillH,
    pillRx: round2(pillH / 2), textX: round2(w / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles,
  };
}

export function legendPillBg(textColor) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(textColor || '').trim());
  if (!m) return '#000000';
  const v = parseInt(m[1], 16);
  const lum = (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  return lum > 0.5 ? '#000000' : '#FFFFFF';
}

export function legendStripSvg(state, polylines, mapWidth, mapHeight, textColor) {
  const l = legendStripLayout(state, polylines, mapWidth, mapHeight);
  if (!l) return '';
  const color = textColor || '#FFFFFF';
  const bg = legendPillBg(color);
  return `<g><rect x="${l.pillX}" y="${l.pillY}" width="${l.pillW}" height="${l.pillH}" rx="${l.pillRx}" fill="${bg}" fill-opacity="${l.bgOpacity}"/><text x="${l.textX}" y="${l.textY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" font-family="sans-serif" text-anchor="middle">${l.label}</text></g>`;
}

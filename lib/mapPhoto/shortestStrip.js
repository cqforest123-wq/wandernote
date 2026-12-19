// 最短线条条复用当前可见折线的反投影测量，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const SHORTEST_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_SHORTEST_STRIP = 'off';

const KIND_LABELS = {
  major: '主干道',
  minor: '次干道',
  coast: '海岸线',
  contour: '等高线',
  other: '其他',
};

export function normalizeShortestStrip(id) {
  return SHORTEST_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_SHORTEST_STRIP;
}

export function shortestStripSummary(state = {}) {
  return normalizeShortestStrip(state.shortestStrip) === 'on' ? '显示最短线条' : '隐藏最短线条';
}

function measureShortestLines(polylines, bbox, width, height, offsetY = 0) {
  let best = null;
  let unmeasurableLines = 0;
  let skippedPoints = 0;

  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const kind = Object.keys(KIND_LABELS).find((key) => measured[key] > 0);
    if (!kind || !(measured[kind] > 0) || !Number.isFinite(measured[kind])) {
      unmeasurableLines += 1;
      continue;
    }

    // 严格小于确保并列时保留输入中先出现的一条。
    if (!best || measured[kind] < best.lengthKm) {
      best = { lengthKm: measured[kind], kind, line };
    }
  }

  return { best, unmeasurableLines, skippedPoints };
}

export function measureShortestLine(polylines, bbox, width, height, offsetY = 0) {
  return measureShortestLines(polylines, bbox, width, height, offsetY).best;
}

function formatKm(km) {
  if (!Number.isFinite(km) || km <= 0) return '';
  if (km >= 100) return String(Math.round(km));
  if (km >= 10) return km.toFixed(1);
  if (km >= 1) return km.toFixed(2);
  if (km >= 0.01) return km.toFixed(3);
  if (km < 1e-12) return km.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(km))));
  const fixed = km.toFixed(decimals);
  return Number(fixed) === 0 ? km.toExponential(1) : fixed;
}

export function shortestStripLabel(best, unmeasurableLines = 0) {
  const unknown = Number.isInteger(unmeasurableLines) && unmeasurableLines > 0
    ? ` ·不可测${unmeasurableLines}` : '';
  if (!best) return `最短线条 无数据${unknown}`;
  const value = formatKm(best.lengthKm);
  return value && KIND_LABELS[best.kind]
    ? `最短线条 ≈ ${value} km · ${KIND_LABELS[best.kind]}${unknown}` : '';
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function labelFits(label, width, fontSize, unit) {
  let units = 0;
  for (const character of label) {
    units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  }
  return round2(units * fontSize + 16 * unit) <= width - 16 * unit;
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}

export function shortestStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeShortestStrip(state?.shortestStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const measured = measureShortestLines(polylines, bbox, width, height, offsetY);
  const label = shortestStripLabel(measured.best, measured.unmeasurableLines);
  if (!label) return null;

  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  if (!labelFits(label, width, fontSize, unit)) return null;
  let textUnits = 0;
  for (const character of label) {
    textUnits += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  }
  const pillW = round2(textUnits * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(324 * unit);
  const total = measureLineLengths(polylines, bbox, width, height, offsetY).total;
  const best = measured.best;
  const measuredLengths = (Array.isArray(polylines) ? polylines : []).map((line) => {
    const summary = measureLineLengths([line], bbox, width, height, offsetY);
    return Object.keys(KIND_LABELS).reduce((sum, kind) => sum + summary[kind], 0);
  }).filter((length) => Number.isFinite(length) && length > 0);
  const reconciles = best
    ? best.lengthKm > 0 && best.lengthKm <= total + 1e-9
      && measuredLengths.length > 0 && measuredLengths.every((length) => best.lengthKm <= length)
      && label.includes(formatKm(best.lengthKm)) && label.includes(KIND_LABELS[best.kind])
      && Object.values(KIND_LABELS).some((kind) => label.includes(kind))
    : label.includes('无数据');
  const geometryFits = Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles || !geometryFits
    || (measured.unmeasurableLines > 0 && !label.includes(`不可测${measured.unmeasurableLines}`))) return null;

  return {
    label, best, lengthKm: best ? best.lengthKm : null,
    unmeasurableLines: measured.unmeasurableLines, skippedPoints: measured.skippedPoints,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles: true,
  };
}

export function shortestStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = shortestStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

// 平均线长 = 当前实际绘制的简化折线反投影近似总长 / 可测折线条数。
// 几何简化会低估弯曲，图幅外/裁剪部分不计，样式隐藏线不进统计；平均值受碎线条数影响，
// 只作图面构成参照，不是真实道路平均长度。预览、PNG、PDF、独立 SVG 共用同一折线与几何。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const AVERAGE_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_AVERAGE_STRIP = 'off';

export function normalizeAverageStrip(id) {
  return AVERAGE_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_AVERAGE_STRIP;
}

export function averageStripSummary(state = {}) {
  return normalizeAverageStrip(state.averageStrip) === 'on' ? '显示平均线长' : '隐藏平均线长';
}

function formatAverageKm(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  return value.toFixed(decimals);
}

export function averageStripLabel(averageKm, validLines) {
  const formatted = formatAverageKm(averageKm);
  return formatted && Number.isInteger(validLines) && validLines > 0
    ? `平均线长 ≈ ${formatted} km/条 · ${validLines} 条` : '';
}

function round2(value) { return Math.round(value * 100) / 100; }
export function averageLabelFits(label, width, fontSize, u) {
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return round2(units * fontSize + 16 * u) <= width - 16 * u;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}

export function averageStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeAverageStrip(state?.averageStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const measured = measureLineLengths(polylines, bbox, width, height, offsetY);
  const totalKm = measured.total;
  const validLines = measured.validLines;
  if (!(validLines > 0) || !(totalKm > 0)) return null;
  const averageKm = totalKm / validLines;
  const label = averageStripLabel(averageKm, validLines);
  if (!label) return null;
  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!averageLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(118 * u);
  const reconciles = Math.abs(averageKm * validLines - totalKm) <= Math.max(1e-9, totalKm * 1e-12)
    && label.includes(formatAverageKm(averageKm)) && label.includes(`${validLines} 条`)
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, averageKm, totalKm, validLines, skippedPoints: measured.skippedPoints,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}

export function averageStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = averageStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

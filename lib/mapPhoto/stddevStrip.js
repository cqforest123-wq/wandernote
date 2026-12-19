// 线长标准差按当前实际绘制的简化折线反投影近似测量；几何简化会低估弯曲，图幅外不计，隐藏线不进统计。
// 使用总体标准差（方差除以 N），只作图面构成参照，不是真实道路标准差；预览与导出共用同一套几何。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const STDDEV_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_STDDEV_STRIP = 'off';

export function normalizeStddevStrip(id) {
  return STDDEV_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_STDDEV_STRIP;
}

export function stddevStripSummary(state = {}) {
  return normalizeStddevStrip(state.stddevStrip) === 'on' ? '显示线长标准差' : '隐藏线长标准差';
}

function formatStddevKm(value) {
  if (!Number.isFinite(value) || value < 0) return '';
  if (value === 0) return '0';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  return value.toFixed(decimals);
}

function formatCvPercent(value) {
  if (!Number.isFinite(value) || value < 0) return '';
  if (value === 0) return '0';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 0.01) return value.toFixed(2);
  return value.toExponential(1);
}

export function stddevStripLabel(stddevKm, cv, validLines) {
  const sigma = formatStddevKm(stddevKm);
  const cvPercent = formatCvPercent(cv * 100);
  return sigma && cvPercent && Number.isInteger(validLines) && validLines > 0
    ? `线长标准差 σ≈${sigma} km · CV ${cvPercent}% · ${validLines} 条` : '';
}

function round2(value) { return Math.round(value * 100) / 100; }
export function stddevLabelFits(label, width, fontSize, u) {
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

function closeEnough(actual, expected, ...scales) {
  const scale = Math.max(Math.abs(actual), Math.abs(expected), ...scales.map(Math.abs), Number.MIN_VALUE);
  return Math.abs(actual - expected) <= scale * 1e-9;
}

export function stddevStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeStddevStrip(state?.stddevStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const lengths = [];
  let skippedPoints = 0;
  let unmeasurableLines = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const lengthKm = measured.total;
    if (!(lengthKm > 0) || !Number.isFinite(lengthKm)) {
      unmeasurableLines += 1;
      continue;
    }
    lengths.push(lengthKm);
  }
  if (!lengths.length) return null;

  const validLines = lengths.length;
  const totalKm = lengths.reduce((sum, value) => sum + value, 0);
  const meanKm = totalKm / validLines;
  const varianceKm2 = lengths.reduce((sum, value) => sum + (value - meanKm) ** 2, 0) / validLines;
  const stddevKm = Math.sqrt(varianceKm2);
  const cv = stddevKm / meanKm;
  const minKm = lengths.reduce((minimum, value) => Math.min(minimum, value), Infinity);
  const maxKm = lengths.reduce((maximum, value) => Math.max(maximum, value), -Infinity);
  const label = stddevStripLabel(stddevKm, cv, validLines);
  if (!label) return null;

  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!stddevLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(184 * u);
  const reconciles = closeEnough(meanKm, totalKm / validLines, totalKm)
    && closeEnough(varianceKm2, lengths.reduce((sum, value) => sum + (value - meanKm) ** 2, 0) / validLines, varianceKm2)
    && varianceKm2 >= 0 && closeEnough(stddevKm ** 2, varianceKm2, varianceKm2)
    && closeEnough(cv * meanKm, stddevKm, stddevKm)
    && minKm <= meanKm && meanKm <= maxKm && stddevKm >= 0
    && label.includes(`σ≈${formatStddevKm(stddevKm)} km`)
    && label.includes(`CV ${formatCvPercent(cv * 100)}%`) && label.includes(`${validLines} 条`)
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, skippedPoints, unmeasurableLines, validLines, meanKm, varianceKm2, stddevKm, cv,
    minKm, maxKm, totalKm, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}

export function stddevStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = stddevStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

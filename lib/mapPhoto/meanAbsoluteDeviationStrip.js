// 线长平均绝对偏差条：AAD 是长度到算术平均的平均绝对距离。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const MEAN_ABSOLUTE_DEVIATION_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_MEAN_ABSOLUTE_DEVIATION_STRIP = 'off';

export function normalizeMeanAbsoluteDeviationStrip(id) {
  return MEAN_ABSOLUTE_DEVIATION_STRIP_OPTIONS.some((option) => option.id === id)
    ? id : DEFAULT_MEAN_ABSOLUTE_DEVIATION_STRIP;
}

export function meanAbsoluteDeviationStripSummary(state = {}) {
  return normalizeMeanAbsoluteDeviationStrip(state.meanAbsoluteDeviationStrip) === 'on'
    ? '显示线长平均绝对偏差' : '隐藏线长平均绝对偏差';
}

function formatKm(value) {
  if (!Number.isFinite(value)) return '';
  if (value > 0 && value < 0.01) return value.toExponential(2);
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

export function meanAbsoluteDeviationStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测 ${summary?.unmeasurableLines ?? 0} 条 · 跳点 ${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.aadKm)) return `线长平均绝对偏差 无数据${counts}`;
  return `线长平均绝对偏差 ${formatKm(summary.aadKm)} km（均值 ${formatKm(summary.meanKm)}）${counts}`;
}

function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}
function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16));
}

function measure(polylines, bbox, width, height, offsetY) {
  const lengths = [];
  let unmeasurableLines = 0;
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) lengths.push(measured.total);
    else unmeasurableLines += 1;
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  if (!validLines) {
    return { lengths, validLines, unmeasurableLines, skippedPoints, meanKm: null, aadKm: null, minKm: null, maxKm: null };
  }

  // 缩放后求和，避免直接累加很大的长度时溢出。
  const maxKm = lengths[validLines - 1];
  const normalized = lengths.map((value) => value / maxKm);
  const normalizedMean = normalized.reduce((sum, value) => sum + value, 0) / validLines;
  const normalizedAad = normalized.reduce((sum, value) => sum + Math.abs(value - normalizedMean), 0) / validLines;
  const meanKm = maxKm * normalizedMean;
  const aadKm = maxKm * normalizedAad;
  return { lengths, validLines, unmeasurableLines, skippedPoints, meanKm, aadKm, minKm: lengths[0], maxKm };
}

export function meanAbsoluteDeviationStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeMeanAbsoluteDeviationStrip(state?.meanAbsoluteDeviationStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = meanAbsoluteDeviationStripLabel(summary);
  const compactLabel = meanAbsoluteDeviationStripLabel(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(650 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);

  // 从原始长度独立重算缩放均值与 AAD，并核对数学边界 AAD ≤ 极差 / 2。
  const n = summary.lengths.length;
  const maxKm = n ? summary.lengths[n - 1] : 0;
  const normalized = n ? summary.lengths.map((value) => value / maxKm) : [];
  const expectedMean = n ? maxKm * (normalized.reduce((sum, value) => sum + value, 0) / n) : null;
  const expectedAad = n
    ? maxKm * (normalized.reduce((sum, value) => sum + Math.abs(value - expectedMean / maxKm), 0) / n)
    : null;
  const expectedMin = n ? summary.lengths[0] : null;
  const expectedMax = n ? summary.lengths[n - 1] : null;
  const valuesReconcile = n === summary.validLines
    && summary.lengths.every((value, index) => Number.isFinite(value) && value > 0
      && (!index || summary.lengths[index - 1] <= value))
    && (n
      ? close(summary.meanKm, expectedMean, maxKm) && close(summary.aadKm, expectedAad, maxKm)
        && summary.minKm === expectedMin && summary.maxKm === expectedMax
        && summary.aadKm >= 0 && summary.aadKm <= (summary.maxKm - summary.minKm) / 2
      : summary.meanKm === null && summary.aadKm === null && summary.minKm === null && summary.maxKm === null);
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel
    && (n ? label.includes(`线长平均绝对偏差 ${formatKm(summary.aadKm)} km（均值 ${formatKm(summary.meanKm)}）`)
      : label.includes('线长平均绝对偏差 无数据'))
    && label.includes(String(summary.validLines))
    && label.includes(String(summary.unmeasurableLines))
    && label.includes(String(summary.skippedPoints));
  const geometryReconciles = pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && Number.isFinite(pillY)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35)
    && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const reconciles = valuesReconcile && labelReconciles && geometryReconciles;
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}

export function meanAbsoluteDeviationStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = meanAbsoluteDeviationStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const background = lengthPillBg(safeColor);
  return `<g class="map-photo-mean-absolute-deviation-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

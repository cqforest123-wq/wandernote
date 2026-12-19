// 线长加权中位数：排序后累计线长首次达到总长一半时的线长。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const WEIGHTED_MEDIAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_WEIGHTED_MEDIAN_STRIP = 'off';

export function normalizeWeightedMedianStrip(id) {
  return WEIGHTED_MEDIAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_WEIGHTED_MEDIAN_STRIP;
}

export function weightedMedianStripSummary(state = {}) {
  return normalizeWeightedMedianStrip(state.weightedMedianStrip) === 'on'
    ? '显示线长加权中位数' : '隐藏线长加权中位数';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

function ordinaryMedian(sorted) {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : sorted[middle - 1] / 2 + sorted[middle] / 2;
}

function calculateWeightedMedian(sorted) {
  const maximum = sorted[sorted.length - 1];
  const scaledTotal = sorted.reduce((sum, value) => sum + value / maximum, 0);
  const halfway = scaledTotal / 2;
  let cumulative = 0;
  for (const value of sorted) {
    cumulative += value / maximum;
    if (cumulative >= halfway) return value;
  }
  return sorted[sorted.length - 1];
}

export function summarizeWeightedMedianLengths(input) {
  const values = Array.isArray(input) ? input : [];
  const lengths = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let nonPositiveLines = 0;
  for (const value of values) {
    if (value === null || value === undefined) unknownLines += 1;
    else if (typeof value !== 'number' || !Number.isFinite(value)) invalidLines += 1;
    else if (value <= 0) { invalidLines += 1; nonPositiveLines += 1; }
    else lengths.push(value);
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const totalLines = values.length;
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  const base = { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines, weightedMedian: null, median: null, ratio: null };
  if (!reconciles || validLines < 1) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '无有效线长', reconciles };
  }
  const weightedMedian = calculateWeightedMedian(lengths);
  const median = ordinaryMedian(lengths);
  const ratio = weightedMedian / median;
  if (!(weightedMedian > 0) || !(median > 0) || !Number.isFinite(weightedMedian) || !Number.isFinite(median)
    || !Number.isFinite(ratio) || ratio <= 0) {
    return { ...base, weightedMedian, median, undefinedReason: '中位数比值超出数值范围', reconciles: false };
  }
  return { ...base, weightedMedian, median, ratio, undefinedReason: null, reconciles };
}

function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  if (value >= 0.01) return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return value.toPrecision(2);
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}有效/未知/无效/非正`
    : ` · 有效 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条（非正 ${summary.nonPositiveLines} 条）`;
  const values = Number.isFinite(summary.weightedMedian)
    ? `加权中位数 ${format(summary.weightedMedian)} / 普通中位数 ${format(summary.median)} · 比值 ${format(summary.ratio)}`
    : `无数据（${summary.undefinedReason}）`;
  return compact ? `${Number.isFinite(summary.weightedMedian) ? `加权/普通 ${format(summary.weightedMedian)}/${format(summary.median)} · 比 ${format(summary.ratio)}` : `无数据(${summary.undefinedReason})`}${counts}`
    : `线长加权中位数 ${values}${counts}`;
}
const round2 = (value) => Math.round(value * 100) / 100;
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4 && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180;
}
function measure(polylines, bbox, width, height, offsetY) {
  const values = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!line || line.points === null || line.points === undefined) { unknownLines += 1; continue; }
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) values.push(measured.total);
    else invalidLines += 1;
  }
  return { ...summarizeWeightedMedianLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function weightedMedianStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeWeightedMedianStrip(state?.weightedMedianStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = labelFor(summary);
  const compactLabel = labelFor(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  // Herfindahl 条位于 848u；继续按 22u 间距排列，避免与前条重叠。
  const pillY = state.stripY ?? round2(870 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const expectedWeighted = n ? calculateWeightedMedian(summary.lengths) : null;
  const expectedMedian = n ? ordinaryMedian(summary.lengths) : null;
  const expectedRatio = n ? expectedWeighted / expectedMedian : null;
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && n === summary.validLines && summary.lengths.every((value, i) => Number.isFinite(value) && value > 0 && (!i || summary.lengths[i - 1] <= value));
  const valuesReconcile = countsReconcile && (n < 1
    ? summary.weightedMedian === null && summary.median === null && summary.ratio === null && Boolean(summary.undefinedReason)
    : close(summary.weightedMedian, expectedWeighted, expectedWeighted) && close(summary.median, expectedMedian, expectedMedian)
      && close(summary.ratio, expectedRatio, expectedRatio) && summary.ratio > 0);
  const geometryReconciles = Number.isFinite(pillY)
    && pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines))
    && (n < 1 ? label.includes(summary.undefinedReason) : label.includes(format(expectedWeighted)) && label.includes(format(expectedMedian)) && label.includes(format(expectedRatio)));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function weightedMedianStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = weightedMedianStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-weighted-median-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

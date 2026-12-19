// 线长十分位比 R=P90/P10；分位数复用 quartileStrip 的 type-7 插值。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const DECILE_RATIO_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_DECILE_RATIO_STRIP = 'off';

export function normalizeDecileRatioStrip(id) {
  return DECILE_RATIO_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_DECILE_RATIO_STRIP;
}

export function decileRatioStripSummary(state = {}) {
  return normalizeDecileRatioStrip(state.decileRatioStrip) === 'on'
    ? '显示线长十分位比' : '隐藏线长十分位比';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

// 缺失值记未知；非数值、非有限或非正线长记无效。
export function summarizeDecileRatioLengths(input) {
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
  const base = { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines, p10Km: null, p90Km: null, ratio: null };
  if (!reconciles || validLines < 2) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '有效样本不足两条', reconciles };
  }
  const p10Km = percentile(lengths, 0.1);
  const p90Km = percentile(lengths, 0.9);
  if (!(p10Km > 0) || !Number.isFinite(p10Km) || !Number.isFinite(p90Km)) {
    return { ...base, p10Km, p90Km, undefinedReason: 'P10 不为正或分位数超出数值范围', reconciles };
  }
  const ratio = p90Km / p10Km;
  if (!Number.isFinite(ratio) || ratio < 1 - Number.EPSILON * 64) {
    return { ...base, p10Km, p90Km, undefinedReason: '十分位比超出理论范围', reconciles: false };
  }
  return { ...base, p10Km, p90Km, ratio: Math.max(1, ratio), undefinedReason: null, reconciles };
}

function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  return value.toFixed(2);
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}测/未知/无效/非正`
    : ` · 可测 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条（非正 ${summary.nonPositiveLines} 条）`;
  return Number.isFinite(summary.ratio)
    ? `${compact ? '十分位比' : '线长十分位比'} P90/P10 ×${format(summary.ratio)}${counts}`
    : `${compact ? '十分位比无数据' : '线长十分位比无数据'}（${summary.undefinedReason}）${counts}`;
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
  return { ...summarizeDecileRatioLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function decileRatioStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeDecileRatioStrip(state?.decileRatioStrip) !== 'on') return null;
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
  // Heronian 平均条位于 804u；此条按既有 22u 间距继续排列。
  const pillY = state.stripY ?? round2(826 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const expectedP10 = n >= 2 ? percentile(summary.lengths, 0.1) : null;
  const expectedP90 = n >= 2 ? percentile(summary.lengths, 0.9) : null;
  const expectedRatio = expectedP10 > 0 ? expectedP90 / expectedP10 : null;
  const valuesReconcile = summary.reconciles
    && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && n === summary.validLines && summary.lengths.every((value, i) => Number.isFinite(value) && value > 0 && (!i || summary.lengths[i - 1] <= value))
    && (n < 2 ? summary.p10Km === null && summary.p90Km === null && summary.ratio === null && Boolean(summary.undefinedReason)
      : close(summary.p10Km, expectedP10, expectedP90) && close(summary.p90Km, expectedP90, expectedP90)
        && (expectedP10 > 0 ? close(summary.ratio, expectedRatio, expectedRatio) && summary.ratio >= 1
          : summary.ratio === null && Boolean(summary.undefinedReason)));
  const geometryReconciles = Number.isFinite(pillY)
    && pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function decileRatioStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = decileRatioStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-decile-ratio-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

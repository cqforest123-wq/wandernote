// Bonferroni inequality index: gives more weight to the shortest lines.
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const BONFERRONI_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_BONFERRONI_STRIP = 'off';

export function normalizeBonferroniStrip(id) {
  return BONFERRONI_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_BONFERRONI_STRIP;
}

export function bonferroniStripSummary(state = {}) {
  return normalizeBonferroniStrip(state.bonferroniStrip) === 'on' ? '显示线长 Bonferroni 不均等指数' : '隐藏线长 Bonferroni 不均等指数';
}

function bounded(value, upper = 1) {
  if (!Number.isFinite(value)) return null;
  if (value < 0 && value >= -1e-12) return 0;
  if (value > upper && value <= upper + 1e-12) return upper;
  return value < 0 || value > upper ? null : value;
}
function close(a, b) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-12);
}

export function summarizeBonferroniLengths(input) {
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
  const maximum = lengths.reduce((largest, value) => Math.max(largest, value), 0);
  const scaled = maximum ? lengths.map((value) => value / maximum) : [];
  const scaledTotal = scaled.reduce((sum, value) => sum + value, 0);
  let prefix = 0;
  const bonferroniSum = scaled.reduce((sum, value, index) => {
    prefix += value;
    return sum + prefix / (index + 1);
  }, 0);
  const rawB = validLines >= 2 && scaledTotal > 0
    ? bounded(1 - bonferroniSum / scaledTotal, 1 - 1 / validLines) : null;
  const rawNormalizedB = rawB === null ? null : bounded(rawB * validLines / (validLines - 1));
  const totalLength = maximum && Number.isFinite(maximum * scaledTotal) ? maximum * scaledTotal : null;
  const reconciles = validLines + unknownLines + invalidLines === totalLines
    && lengths.length === validLines && lengths.every((value) => Number.isFinite(value) && value > 0);
  return {
    lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    totalLength, bonferroniSum, bonferroni: rawB, normalizedBonferroni: rawNormalizedB,
    rangeValid: validLines < 2 || (rawB !== null && rawNormalizedB !== null),
    undefinedReason: validLines < 2 ? (validLines === 0 ? '无有效线长' : '单条无分布意义')
      : (rawB === null || rawNormalizedB === null ? '指标超出数值范围' : null),
    reconciles,
  };
}

function format(value, digits = 3) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
function labelFor(summary, compact = false) {
  const value = summary.bonferroni === null
    ? (compact ? `B=— B*=—（${summary.undefinedReason}）` : `B=— · B*=—（${summary.undefinedReason}）`)
    : (compact ? `B=${format(summary.bonferroni)} B*=${format(summary.normalizedBonferroni)}`
      : `B=${format(summary.bonferroni)} · B*=${format(summary.normalizedBonferroni)}`);
  return compact
    ? `${value} ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`
    : `线长 Bonferroni 不均等 ${value} · 有效 ${summary.validLines} · 未知 ${summary.unknownLines} · 无效 ${summary.invalidLines}（非正 ${summary.nonPositiveLines}）`;
}
const round2 = (value) => Math.round(value * 100) / 100;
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
  return { ...summarizeBonferroniLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function bonferroniStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeBonferroniStrip(state?.bonferroniStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  if (!summary.rangeValid) return null;
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = labelFor(summary);
  const compactLabel = labelFor(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(958 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const expected = summarizeBonferroniLengths(summary.lengths);
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines;
  const valuesReconcile = countsReconcile && summary.bonferroni === expected.bonferroni
    && summary.normalizedBonferroni === expected.normalizedBonferroni
    && (summary.validLines < 2 ? summary.bonferroni === null && summary.normalizedBonferroni === null
      : close(summary.bonferroni, expected.bonferroni) && close(summary.normalizedBonferroni, expected.normalizedBonferroni));
  const geometryReconciles = Number.isFinite(pillY) && pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width
    && pillY >= 0 && pillY + pillH <= height;
  const labelReconciles = label === (fits(fullLabel) ? fullLabel : compactLabel)
    && label.includes(String(summary.validLines)) && label.includes(String(summary.unknownLines))
    && label.includes(String(summary.invalidLines)) && label.includes(String(summary.nonPositiveLines))
    && (summary.bonferroni === null ? label.includes('B=—') : label.includes(`B=${format(summary.bonferroni)}`));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function bonferroniStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = bonferroniStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-bonferroni-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

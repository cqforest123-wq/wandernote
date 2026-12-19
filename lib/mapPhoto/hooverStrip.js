// 线长 Hoover（Robin Hood）指数：使各有效线等长所需转移的总长份额。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const HOOVER_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_HOOVER_STRIP = 'off';

export function normalizeHooverStrip(id) {
  return HOOVER_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_HOOVER_STRIP;
}

export function hooverStripSummary(state = {}) {
  return normalizeHooverStrip(state.hooverStrip) === 'on' ? '显示线长 Hoover 指数' : '隐藏线长 Hoover 指数';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

export function summarizeHooverLengths(input) {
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
  const validLines = lengths.length;
  const totalLines = values.length;
  const maximum = lengths.reduce((largest, value) => Math.max(largest, value), 0);
  const scaledTotal = maximum > 0 ? lengths.reduce((sum, value) => sum + value / maximum, 0) : 0;
  const totalLength = maximum > 0 && Number.isFinite(maximum * scaledTotal) ? maximum * scaledTotal : null;
  const base = {
    lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    totalLength, equalLength: validLines > 0 && Number.isFinite(totalLength) ? totalLength / validLines : null,
    shareSum: null, hoover: null, transferLength: null, maximumHoover: validLines >= 2 ? 1 - 1 / validLines : null,
  };
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  if (!reconciles || validLines < 1) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '无有效线长', reconciles };
  }
  const shares = lengths.map((value) => (value / maximum) / scaledTotal);
  const shareSum = shares.reduce((sum, value) => sum + value, 0);
  const hoover = validLines < 2 ? null : 0.5 * shares.reduce((sum, share) => sum + Math.abs(share - 1 / validLines), 0);
  const transferLength = hoover === null || totalLength === null ? null : hoover * totalLength;
  if (!close(shareSum, 1, 1) || (hoover !== null && (!Number.isFinite(hoover) || hoover < 0 || hoover > base.maximumHoover + Number.EPSILON * 32))
    || (transferLength !== null && !Number.isFinite(transferLength))) {
    return { ...base, undefinedReason: '指数或份额超出数值范围', reconciles: false };
  }
  return { ...base, shareSum, hoover, transferLength, undefinedReason: hoover === null ? '少于两条有效线长，单条无分布意义' : null, reconciles: true };
}

function format(value, digits = 2) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`
    : ` · 有效 ${summary.validLines} · 未知 ${summary.unknownLines} · 无效 ${summary.invalidLines}（非正 ${summary.nonPositiveLines}）`;
  const value = summary.hoover === null
    ? (compact ? 'H=—(n<2)' : `H=—（${summary.undefinedReason}）`)
    : `H=${format(summary.hoover, 3)} 转移=${format(summary.transferLength)} 等长=${format(summary.equalLength)}`;
  return compact ? `${value}${counts}` : `线长 Hoover ${value}${counts}`;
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
  return { ...summarizeHooverLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function hooverStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeHooverStrip(state?.hooverStrip) !== 'on') return null;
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
  const pillY = state.stripY ?? round2(914 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const expected = summarizeHooverLengths(summary.lengths);
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && summary.lengths.length === summary.validLines && summary.lengths.every((value) => Number.isFinite(value) && value > 0);
  const sharesReconcile = summary.validLines < 1 ? summary.shareSum === null : close(summary.shareSum, 1, 1);
  const valuesReconcile = countsReconcile && sharesReconcile && summary.hoover === expected.hoover
    && summary.transferLength === expected.transferLength && summary.equalLength === expected.equalLength
    && summary.totalLength === expected.totalLength && summary.maximumHoover === expected.maximumHoover;
  const geometryReconciles = Number.isFinite(pillY) && pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width
    && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines))
    && (summary.hoover === null ? label.includes('H=—') : label.includes(`H=${format(expected.hoover, 3)}`));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function hooverStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = hooverStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-hoover-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

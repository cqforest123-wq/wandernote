// 线长香农熵：H=-Σ pi·ln(pi)，有效线数 exp(H)。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const ENTROPY_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_ENTROPY_STRIP = 'off';

export function normalizeEntropyStrip(id) {
  return ENTROPY_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_ENTROPY_STRIP;
}

export function entropyStripSummary(state = {}) {
  return normalizeEntropyStrip(state.entropyStrip) === 'on' ? '显示线长香农熵' : '隐藏线长香农熵';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

export function summarizeEntropyLengths(input) {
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
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  const maximum = lengths.reduce((largest, value) => Math.max(largest, value), 0);
  const scaledTotal = maximum > 0 ? lengths.reduce((sum, value) => sum + value / maximum, 0) : 0;
  const totalLength = maximum > 0 && Number.isFinite(maximum * scaledTotal) ? maximum * scaledTotal : null;
  const base = {
    lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    totalLength, shareSum: null, entropy: null, normalizedEntropy: null, effectiveLines: null,
  };
  if (!reconciles || validLines < 1) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '无有效线长', reconciles };
  }
  const entropy = lengths.reduce((sum, value) => {
    const share = (value / maximum) / scaledTotal;
    return sum - share * Math.log(share);
  }, 0);
  const normalizedEntropy = validLines < 2 ? null : entropy / Math.log(validLines);
  const effectiveLines = Math.exp(entropy);
  const sharesSum = lengths.reduce((sum, value) => sum + (value / maximum) / scaledTotal, 0);
  if (!Number.isFinite(entropy) || entropy < 0 || !Number.isFinite(effectiveLines)
    || (normalizedEntropy !== null && (!Number.isFinite(normalizedEntropy) || normalizedEntropy < 0 || normalizedEntropy > 1 + Number.EPSILON * 32))
    || !close(sharesSum, 1, 1)) {
    return { ...base, undefinedReason: '熵或份额超出数值范围', reconciles: false };
  }
  return { ...base, shareSum: sharesSum, entropy, normalizedEntropy, effectiveLines, undefinedReason: null, reconciles: true };
}

function format(value, digits = 2) {
  if (!Number.isFinite(value)) return '';
  return value.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`
    : ` · 有效 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条（非正 ${summary.nonPositiveLines} 条）`;
  const value = Number.isFinite(summary.entropy)
    ? `H=${format(summary.entropy, 3)} nat · H归一=${summary.normalizedEntropy === null ? '—' : format(summary.normalizedEntropy, 3)} · exp(H)=${format(summary.effectiveLines)} · 总长 ${format(summary.totalLength, 2)}`
    : `无数据（${summary.undefinedReason}）`;
  return compact
    ? `${Number.isFinite(summary.entropy) ? `H=${format(summary.entropy, 3)} H归一=${summary.normalizedEntropy === null ? '—' : format(summary.normalizedEntropy, 3)} exp(H)=${format(summary.effectiveLines)}` : `无数据(${summary.undefinedReason})`}${counts}`
    : `线长香农熵 ${value}${counts}`;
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
  return { ...summarizeEntropyLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function entropyStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeEntropyStrip(state?.entropyStrip) !== 'on') return null;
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
  const pillY = state.stripY ?? round2(892 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const expected = summarizeEntropyLengths(summary.lengths);
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && summary.lengths.length === summary.validLines && summary.lengths.every((value) => Number.isFinite(value) && value > 0);
  const sharesReconcile = summary.validLines < 1 ? summary.shareSum === null : close(summary.shareSum, 1, 1);
  const valuesReconcile = countsReconcile && sharesReconcile && summary.entropy === expected.entropy
    && summary.normalizedEntropy === expected.normalizedEntropy && summary.effectiveLines === expected.effectiveLines
    && summary.totalLength === expected.totalLength && (summary.normalizedEntropy === null || (summary.normalizedEntropy >= 0 && summary.normalizedEntropy <= 1 + Number.EPSILON * 32));
  const geometryReconciles = Number.isFinite(pillY)
    && pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines))
    && (summary.entropy === null ? label.includes(summary.undefinedReason) : label.includes(`H=${format(expected.entropy, 3)}`));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function entropyStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = entropyStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-entropy-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

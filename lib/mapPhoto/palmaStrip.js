// Palma ratio: top decile share divided by bottom 40% share of valid line length.
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const PALMA_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_PALMA_STRIP = 'off';

export function normalizePalmaStrip(id) {
  return PALMA_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_PALMA_STRIP;
}

export function palmaStripSummary(state = {}) {
  return normalizePalmaStrip(state.palmaStrip) === 'on' ? '显示线长 Palma 比' : '隐藏线长 Palma 比';
}

function close(a, b, scale = 1) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

export function summarizePalmaLengths(input) {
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
  const scaledTotal = maximum > 0 ? lengths.reduce((sum, value) => sum + value / maximum, 0) : 0;
  const totalLength = maximum > 0 && Number.isFinite(maximum * scaledTotal) ? maximum * scaledTotal : null;
  const topCount = validLines ? Math.ceil(0.1 * validLines) : null;
  const bottomCount = validLines ? Math.floor(0.4 * validLines) : null;
  const topLengths = topCount ? lengths.slice(validLines - topCount) : [];
  const bottomLengths = bottomCount ? lengths.slice(0, bottomCount) : [];
  const topScaledLength = topLengths.reduce((sum, value) => sum + value / (maximum || 1), 0);
  const bottomScaledLength = bottomLengths.reduce((sum, value) => sum + value / (maximum || 1), 0);
  const topLength = maximum > 0 && Number.isFinite(maximum * topScaledLength) ? maximum * topScaledLength : null;
  const bottomLength = maximum > 0 && Number.isFinite(maximum * bottomScaledLength) ? maximum * bottomScaledLength : null;
  const sufficient = validLines >= 10;
  const topShare = sufficient && scaledTotal > 0 ? topScaledLength / scaledTotal : null;
  const bottomShare = sufficient && scaledTotal > 0 ? bottomScaledLength / scaledTotal : null;
  const rawPalma = bottomShare === null || bottomShare === 0 ? null : topShare / bottomShare;
  const palma = Number.isFinite(rawPalma) ? rawPalma : null;
  const reconciles = validLines + unknownLines + invalidLines === totalLines
    && topLengths.length === topCount && bottomLengths.length === bottomCount
    && topCount + bottomCount <= validLines;
  return {
    lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    totalLength, topCount, bottomCount, topLength, bottomLength, topShare, bottomShare,
    palma, sufficient, undefinedReason: !validLines ? '无有效线长' : (!sufficient ? '有效样本不足（n<10）'
      : (bottomShare === 0 ? '最短组份额为零' : (palma === null ? 'Palma 超出数值范围' : null))),
    shareSum: validLines ? lengths.reduce((sum, value) => sum + (value / maximum) / scaledTotal, 0) : null,
    reconciles,
  };
}

function format(value, digits = 3) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
}
function labelFor(summary, compact = false) {
  const value = compact
    ? (summary.palma === null ? `P=—${summary.sufficient ? '' : '(n<10)'}` : `P=${format(summary.palma)} T${format(summary.topShare * 100, 1)}% B${format(summary.bottomShare * 100, 1)}%`)
    : (summary.palma === null
      ? `Palma=—（${summary.undefinedReason}）`
      : `Palma=${format(summary.palma)} · 最长${summary.topCount}条占${format(summary.topShare * 100, 1)}% · 最短${summary.bottomCount}条占${format(summary.bottomShare * 100, 1)}%`);
  const counts = compact
    ? ` ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`
    : ` · 有效 ${summary.validLines} · 未知 ${summary.unknownLines} · 无效 ${summary.invalidLines}（非正 ${summary.nonPositiveLines}）`;
  return compact ? `${value}${counts}` : `线长 Palma 比 ${value}${counts}`;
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
  return { ...summarizePalmaLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function palmaStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizePalmaStrip(state?.palmaStrip) !== 'on') return null;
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
  const pillY = state.stripY ?? round2(936 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const expected = summarizePalmaLengths(summary.lengths);
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && summary.lengths.length === summary.validLines && summary.lengths.every((value) => Number.isFinite(value) && value > 0);
  const valuesReconcile = countsReconcile && summary.topCount === expected.topCount && summary.bottomCount === expected.bottomCount
    && summary.topLength === expected.topLength && summary.bottomLength === expected.bottomLength
    && summary.totalLength === expected.totalLength && summary.topShare === expected.topShare
    && summary.bottomShare === expected.bottomShare && summary.palma === expected.palma
    && (summary.validLines < 1 ? summary.shareSum === null : close(summary.shareSum, 1));
  const geometryReconciles = Number.isFinite(pillY) && pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width
    && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines))
    && (summary.palma === null
      ? (summary.sufficient ? label.includes('P=—') : label.includes('n<10'))
      : (label.includes(`Palma=${format(expected.palma)}`) || label.includes(`P=${format(expected.palma)}`)));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function palmaStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = palmaStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-palma-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

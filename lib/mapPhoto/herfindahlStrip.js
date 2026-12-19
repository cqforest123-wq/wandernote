// 线长集中度 H=Σ(li/L)²；有效线数 Neff=1/H。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const HERFINDAHL_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_HERFINDAHL_STRIP = 'off';

export function normalizeHerfindahlStrip(id) {
  return HERFINDAHL_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_HERFINDAHL_STRIP;
}

export function herfindahlStripSummary(state = {}) {
  return normalizeHerfindahlStrip(state.herfindahlStrip) === 'on' ? '显示线长集中度' : '隐藏线长集中度';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

export function summarizeHerfindahlLengths(input) {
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
  const totalLength = lengths.reduce((sum, value) => sum + value, 0);
  const base = { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines, totalLength, herfindahl: null, effectiveLines: null };
  if (!reconciles || validLines < 1) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '无有效线长', reconciles };
  }
  // 先除以最大值再求份额，避免直接累加长度或长度平方时溢出。
  const maximum = lengths.reduce((largest, value) => Math.max(largest, value), 0);
  const scaledTotal = lengths.reduce((sum, value) => sum + value / maximum, 0);
  const herfindahl = lengths.reduce((sum, value) => {
    const share = (value / maximum) / scaledTotal;
    return sum + share * share;
  }, 0);
  const effectiveLines = 1 / herfindahl;
  if (!(herfindahl > 0) || herfindahl > 1 || !Number.isFinite(herfindahl) || !Number.isFinite(effectiveLines)) {
    return { ...base, undefinedReason: '集中度超出数值范围', reconciles: false };
  }
  return { ...base, herfindahl, effectiveLines, undefinedReason: null, reconciles };
}

function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
  return value.toFixed(2);
}
function formatH(value) { if (!Number.isFinite(value)) return ""; if (value >= 0.01) return value.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""); return value.toPrecision(2); }
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · 测/未知/无效/非正 ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`
    : ` · 有效 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条（非正 ${summary.nonPositiveLines} 条）`;
  const value = Number.isFinite(summary.herfindahl)
    ? `H=${formatH(summary.herfindahl)} Neff=${format(summary.effectiveLines)}` : `无数据（${summary.undefinedReason}）`;
  return compact ? `${Number.isFinite(summary.herfindahl) ? `H=${formatH(summary.herfindahl)} Neff=${format(summary.effectiveLines)}` : `无数据(${summary.undefinedReason})`}${counts}` : `线长集中度 ${value}${counts}`;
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
  return { ...summarizeHerfindahlLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}

export function herfindahlStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeHerfindahlStrip(state?.herfindahlStrip) !== 'on') return null;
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
  const pillY = state.stripY ?? round2(848 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const maximum = n ? summary.lengths.reduce((largest, value) => Math.max(largest, value), 0) : 0;
  const scaledTotal = n ? summary.lengths.reduce((sum, value) => sum + value / maximum, 0) : 0;
  const expectedH = n && scaledTotal > 0
    ? summary.lengths.reduce((sum, value) => { const share = (value / maximum) / scaledTotal; return sum + share * share; }, 0) : null;
  const expectedNeff = expectedH ? 1 / expectedH : null;
  const countsReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && n === summary.validLines && summary.lengths.every((value) => Number.isFinite(value) && value > 0);
  const valuesReconcile = countsReconcile && (n < 1
    ? summary.herfindahl === null && summary.effectiveLines === null && Boolean(summary.undefinedReason)
    : close(summary.herfindahl, expectedH, expectedH) && close(summary.effectiveLines, expectedNeff, expectedNeff)
      && summary.herfindahl > 0 && summary.herfindahl <= 1 && summary.effectiveLines >= 1);
  const geometryReconciles = Number.isFinite(pillY)
    && pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines))
    && (summary.herfindahl === null ? label.includes(summary.undefinedReason) : label.includes(`H=${formatH(expectedH)}`) && label.includes(`Neff=${format(expectedNeff)}`));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function herfindahlStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = herfindahlStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-herfindahl-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

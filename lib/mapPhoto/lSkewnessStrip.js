// L-moment skewness (tau3): positive values indicate a long-line tail.
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const L_SKEWNESS_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_L_SKEWNESS_STRIP = 'off';
export function normalizeLSkewnessStrip(id) { return L_SKEWNESS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_L_SKEWNESS_STRIP; }
export function lSkewnessStripSummary(state = {}) { return normalizeLSkewnessStrip(state.lSkewnessStrip) === 'on' ? '显示线长 L-偏度' : '隐藏线长 L-偏度'; }

function bounded(value) {
  if (!Number.isFinite(value)) return null;
  if (value < -1 && value >= -1 - 1e-12) return -1;
  if (value > 1 && value <= 1 + 1e-12) return 1;
  return value < -1 || value > 1 ? null : value;
}
function close(a, b) { return a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-12); }

export function summarizeLSkewnessLengths(input) {
  const values = Array.isArray(input) ? input : [];
  const lengths = []; let unknownLines = 0; let invalidLines = 0; let nonPositiveLines = 0;
  for (const value of values) {
    if (value === null || value === undefined) unknownLines += 1;
    else if (typeof value !== 'number' || !Number.isFinite(value)) invalidLines += 1;
    else if (value <= 0) { invalidLines += 1; nonPositiveLines += 1; }
    else lengths.push(value);
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length; const totalLines = values.length;
  const maximum = lengths.reduce((largest, value) => Math.max(largest, value), 0);
  const scaled = maximum > 0 ? lengths.map((value) => value / maximum) : [];
  let lSkewness = null; let lambda2 = null; let lambda3 = null;
  if (validLines >= 3) {
    const n = validLines;
    const allEqual = lengths.every((value) => value === lengths[0]);
    const b0 = scaled.reduce((sum, value) => sum + value, 0) / n;
    const b1 = scaled.reduce((sum, value, index) => sum + (index / (n - 1)) * value, 0) / n;
    const b2 = scaled.reduce((sum, value, index) => sum + ((index * (index - 1)) / ((n - 1) * (n - 2))) * value, 0) / n;
    lambda2 = 2 * b1 - b0; lambda3 = 6 * b2 - 6 * b1 + b0;
    lSkewness = allEqual || lambda2 === 0 ? 0 : bounded(lambda3 / lambda2);
    if (lSkewness !== null && Math.abs(lSkewness) <= 1e-12) lSkewness = 0;
  }
  const reconciles = validLines + unknownLines + invalidLines === totalLines
    && lengths.length === validLines && lengths.every((value) => Number.isFinite(value) && value > 0);
  const rangeValid = validLines < 3 || lSkewness !== null;
  return { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines, lambda2, lambda3,
    lSkewness: rangeValid ? lSkewness : null, rangeValid,
    undefinedReason: validLines < 3 ? (validLines === 0 ? '无有效线长' : `${validLines} 条线长不足`)
      : (!rangeValid ? '指标超出数值范围' : null), reconciles };
}

function format(value) { return Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toFixed(3)}` : '—'; }
function textUnits(label) { let units = 0; for (const c of label) units += c === ' ' ? 0.3 : (c.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }
function measure(polylines, bbox, width, height, offsetY) {
  const values = []; let unknownLines = 0; let invalidLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!line || line.points == null) { unknownLines += 1; continue; }
    const measured = measureLineLengths([line], bbox, width, height, offsetY); skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) values.push(measured.total); else invalidLines += 1;
  }
  return { ...summarizeLSkewnessLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}
export function lSkewnessStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeLSkewnessStrip(state?.lSkewnessStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); if (!summary.rangeValid) return null;
  const value = summary.lSkewness === null ? `τ₃=—（${summary.undefinedReason}）` : `τ₃=${format(summary.lSkewness)}`;
  const full = `线长 L-偏度 ${value} · 有效 ${summary.validLines} · 未知 ${summary.unknownLines} · 无效 ${summary.invalidLines}（非正 ${summary.nonPositiveLines}）`;
  const compact = `${value} ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`;
  const unit = width / 360; const fontSize = Math.round(Math.max(8, 10 * unit) * 100) / 100;
  const fits = (label) => textUnits(label) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(full) ? full : compact; const pillW = Math.round((textUnits(label) * fontSize + 16 * unit) * 100) / 100;
  const pillH = Math.round((fontSize + 8 * unit) * 100) / 100; const pillX = Math.round((width - pillW) / 2 * 100) / 100;
  const pillY = state.stripY ?? Math.round(1006 * unit * 100) / 100; const pillRx = Math.round(pillH / 2 * 100) / 100;
  const textX = Math.round(width / 2 * 100) / 100; const textY = Math.round((pillY + pillH / 2 + fontSize * 0.35) * 100) / 100;
  const expected = summarizeLSkewnessLengths(summary.lengths);
  const reconciles = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && (summary.validLines < 3 ? summary.lSkewness === null : close(summary.lSkewness, expected.lSkewness))
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height && textY >= pillY && textY <= pillY + pillH
    && label.includes(String(summary.validLines)) && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}
export function lSkewnessStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = lSkewnessStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-l-skewness-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

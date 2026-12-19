// L-moment kurtosis (tau4): positive values indicate a heavier line-length tail.
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const L_KURTOSIS_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_L_KURTOSIS_STRIP = 'off';
export function normalizeLKurtosisStrip(id) { return L_KURTOSIS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_L_KURTOSIS_STRIP; }
export function lKurtosisStripSummary(state = {}) { return normalizeLKurtosisStrip(state.lKurtosisStrip) === 'on' ? '显示线长 L-峰度' : '隐藏线长 L-峰度'; }

function bounded(value) {
  if (!Number.isFinite(value)) return null;
  if (value < -0.25 && value >= -0.25 - 1e-12) return -0.25;
  if (value > 1 && value <= 1 + 1e-12) return 1;
  return value < -0.25 || value > 1 ? null : value;
}
function close(a, b) { return a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-12); }

export function summarizeLKurtosisLengths(input) {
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
  let lKurtosis = null; let lambda2Scaled = null; let lambda4Scaled = null;
  if (validLines >= 4) {
    const n = validLines;
    const b = [0, 1, 2, 3].map((r) => scaled.reduce((sum, value, index) => {
      let weight = 1;
      for (let k = 0; k < r; k += 1) weight *= (index - k) / (n - 1 - k);
      return sum + value * weight;
    }, 0) / n);
    lambda2Scaled = 2 * b[1] - b[0];
    lambda4Scaled = 20 * b[3] - 30 * b[2] + 12 * b[1] - b[0];
    const allEqual = lengths.every((value) => value === lengths[0]);
    lKurtosis = allEqual || lambda2Scaled === 0 ? 0 : bounded(lambda4Scaled / lambda2Scaled);
    if (lKurtosis !== null && Math.abs(lKurtosis) <= 1e-12) lKurtosis = 0;
  }
  const reconciles = validLines + unknownLines + invalidLines === totalLines
    && lengths.length === validLines && lengths.every((value) => Number.isFinite(value) && value > 0);
  const rangeValid = validLines < 4 || lKurtosis !== null;
  return { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    lambda2: lambda2Scaled === null ? null : lambda2Scaled * maximum,
    lambda4: lambda4Scaled === null ? null : lambda4Scaled * maximum,
    lKurtosis: rangeValid ? lKurtosis : null, rangeValid,
    undefinedReason: validLines < 4 ? (validLines === 0 ? '无有效线长' : `${validLines} 条线长不足`)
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
  return { ...summarizeLKurtosisLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}
export function lKurtosisStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeLKurtosisStrip(state?.lKurtosisStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); if (!summary.rangeValid) return null;
  const value = summary.lKurtosis === null ? `τ₄=—（${summary.undefinedReason}）` : `τ₄=${format(summary.lKurtosis)}`;
  const full = `线长 L-峰度 ${value} · 有效 ${summary.validLines} · 未知 ${summary.unknownLines} · 无效 ${summary.invalidLines}（非正 ${summary.nonPositiveLines}）`;
  const compact = `${value} ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}`;
  const unit = width / 360; const fontSize = Math.round(Math.max(8, 10 * unit) * 100) / 100;
  const fits = (label) => textUnits(label) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(full) ? full : compact; const pillW = Math.round((textUnits(label) * fontSize + 16 * unit) * 100) / 100;
  const pillH = Math.round((fontSize + 8 * unit) * 100) / 100; const pillX = Math.round((width - pillW) / 2 * 100) / 100;
  const pillY = state.stripY ?? Math.round(1030 * unit * 100) / 100; const pillRx = Math.round(pillH / 2 * 100) / 100;
  const textX = Math.round(width / 2 * 100) / 100; const textY = Math.round((pillY + pillH / 2 + fontSize * 0.35) * 100) / 100;
  const expected = summarizeLKurtosisLengths(summary.lengths);
  const reconciles = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && (summary.validLines < 4 ? summary.lKurtosis === null : close(summary.lKurtosis, expected.lKurtosis))
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height && textY >= pillY && textY <= pillY + pillH
    && label.includes(String(summary.validLines)) && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}
export function lKurtosisStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = lKurtosisStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-l-kurtosis-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

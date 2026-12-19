// 线长 IQR 基于当前可见的简化折线反投影近似，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const IQR_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_IQR_STRIP = 'off';

export function normalizeIqrStrip(id) {
  return IQR_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_IQR_STRIP;
}
export function iqrStripSummary(state = {}) {
  return normalizeIqrStrip(state.iqrStrip) === 'on' ? '显示线长 IQR' : '隐藏线长 IQR';
}
function formatKm(value) {
  if (!Number.isFinite(value) || value < 0) return '';
  if (value === 0) return '0';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  const fixed = value.toFixed(decimals);
  return Number(fixed) === 0 ? value.toExponential(1) : fixed;
}
export function iqrStripLabel(iqrKm, validLines, unmeasurableLines = 0) {
  const unknown = Number.isInteger(unmeasurableLines) && unmeasurableLines > 0 ? ` · 不可测 ${unmeasurableLines} 条` : '';
  if (validLines === 0) return `线长IQR 无数据 · 可测 0 条${unknown}`;
  const value = formatKm(iqrKm);
  return Number.isInteger(validLines) && validLines > 0 && value
    ? `线长IQR ≈${value} km · 可测 ${validLines} 条${unknown}` : '';
}
function round2(value) { return Math.round(value * 100) / 100; }
export function iqrLabelFits(label, width, fontSize, u) {
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return round2(units * fontSize + 16 * u) <= width - 16 * u;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}
function percentile(sorted, p) {
  const position = p * (sorted.length - 1);
  const lower = Math.floor(position); const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}
function closeEnough(actual, expected) {
  const scale = Math.max(Math.abs(actual), Math.abs(expected), Number.MIN_VALUE);
  return Math.abs(actual - expected) <= scale * 1e-9;
}

export function iqrStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeIqrStrip(state?.iqrStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const lengths = []; let skippedPoints = 0; let unmeasurableLines = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (!(measured.total > 0) || !Number.isFinite(measured.total)) { unmeasurableLines += 1; continue; }
    lengths.push(measured.total);
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const minKm = validLines ? lengths[0] : null;
  const q1Km = validLines ? percentile(lengths, 0.25) : null;
  const medianKm = validLines ? percentile(lengths, 0.5) : null;
  const q3Km = validLines ? percentile(lengths, 0.75) : null;
  const maxKm = validLines ? lengths[validLines - 1] : null;
  const iqrKm = validLines ? q3Km - q1Km : null;
  const label = iqrStripLabel(iqrKm, validLines, unmeasurableLines);
  if (!label) return null;
  const u = width / 360; const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!iqrLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u); const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(268 * u);
  const hasData = validLines > 0;
  const reconciles = (!hasData || (closeEnough(iqrKm, q3Km - q1Km)
    && q1Km <= medianKm && medianKm <= q3Km && minKm <= q1Km && q3Km <= maxKm))
    && label.includes(hasData ? `≈${formatKm(iqrKm)} km` : '无数据')
    && label.includes(`可测 ${validLines} 条`)
    && (unmeasurableLines === 0 || label.includes(`不可测 ${unmeasurableLines} 条`))
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, skippedPoints, unmeasurableLines, validLines, q1Km, medianKm, q3Km, iqrKm, minKm, maxKm,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35), bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}
export function iqrStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = iqrStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF'; const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

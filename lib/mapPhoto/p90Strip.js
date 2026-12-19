// 线长 P90 按当前可见的简化折线反投影近似；只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const P90_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_P90_STRIP = 'off';

export function normalizeP90Strip(id) {
  return P90_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_P90_STRIP;
}
export function p90StripSummary(state = {}) {
  return normalizeP90Strip(state.p90Strip) === 'on' ? '显示线长 P90' : '隐藏线长 P90';
}

function formatKm(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  const fixed = value.toFixed(decimals);
  return Number(fixed) === 0 ? value.toExponential(1) : fixed;
}
export function p90StripLabel(p90Km, validLines) {
  const value = formatKm(p90Km);
  return value && Number.isInteger(validLines) && validLines > 0
    ? `线长P90 ≈${value} km · ${validLines} 条` : '';
}
function round2(value) { return Math.round(value * 100) / 100; }
export function p90LabelFits(label, width, fontSize, u) {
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
function closeEnough(actual, expected) {
  const scale = Math.max(Math.abs(actual), Math.abs(expected), Number.MIN_VALUE);
  return Math.abs(actual - expected) <= scale * 1e-9;
}
function type7(sorted, quantile) {
  const position = quantile * (sorted.length - 1);
  const lower = Math.floor(position); const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function p90StripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeP90Strip(state?.p90Strip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const lengths = []; let skippedPoints = 0; let unmeasurableLines = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (!(measured.total > 0) || !Number.isFinite(measured.total)) { unmeasurableLines += 1; continue; }
    lengths.push(measured.total);
  }
  if (!lengths.length) return null;
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const minKm = lengths[0]; const medianKm = type7(lengths, 0.5);
  const p90Km = type7(lengths, 0.9); const maxKm = lengths[lengths.length - 1];
  const label = p90StripLabel(p90Km, validLines);
  if (!label) return null;
  const u = width / 360; const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!p90LabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u); const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(228 * u);
  const reconciles = closeEnough(p90Km, type7(lengths, 0.9))
    && minKm <= medianKm && medianKm <= p90Km && p90Km <= maxKm
    && label.includes(`≈${formatKm(p90Km)} km`) && label.includes(`${validLines} 条`)
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, skippedPoints, unmeasurableLines, validLines, minKm, medianKm, p90Km, maxKm,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35), bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}
export function p90StripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = p90StripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF'; const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

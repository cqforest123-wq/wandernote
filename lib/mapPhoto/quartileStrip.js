// 四分位线长按当前实际绘制的简化折线反投影近似测量；几何简化会低估弯曲，图幅外不计，隐藏线不进统计。
// 统计只作图面构成参照，不代表真实道路四分位；预览与导出共用同一套几何。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const QUARTILE_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_QUARTILE_STRIP = 'off';

export function normalizeQuartileStrip(id) {
  return QUARTILE_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_QUARTILE_STRIP;
}

export function quartileStripSummary(state = {}) {
  return normalizeQuartileStrip(state.quartileStrip) === 'on' ? '显示线长四分位' : '隐藏线长四分位';
}

function formatQuartileKm(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  return value.toFixed(decimals);
}

export function quartileStripLabel(q1Km, q3Km, validLines) {
  const q1 = formatQuartileKm(q1Km);
  const q3 = formatQuartileKm(q3Km);
  return q1 && q3 && Number.isInteger(validLines) && validLines > 0
    ? `线长四分位 Q1≈${q1} Q3≈${q3} km · ${validLines} 条` : '';
}

function round2(value) { return Math.round(value * 100) / 100; }
export function quartileLabelFits(label, width, fontSize, u) {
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
export function percentile(sorted, p) {
  const position = p * (sorted.length - 1);
  const lower = Math.floor(position);
  const fraction = position - lower;
  return sorted[lower] + (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower]) * fraction;
}

export function quartileStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeQuartileStrip(state?.quartileStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const lengths = [];
  let skippedPoints = 0;
  let unmeasurableLines = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const lengthKm = measured.total;
    if (!(lengthKm > 0) || !Number.isFinite(lengthKm)) {
      unmeasurableLines += 1;
      continue;
    }
    lengths.push(lengthKm);
  }
  if (!lengths.length) return null;
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const q1Km = percentile(lengths, 0.25);
  const medianKm = percentile(lengths, 0.5);
  const q3Km = percentile(lengths, 0.75);
  const iqrKm = q3Km - q1Km;
  const minKm = lengths[0];
  const maxKm = lengths[lengths.length - 1];
  const label = quartileStripLabel(q1Km, q3Km, validLines);
  if (!label) return null;

  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!quartileLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(162 * u);
  const tolerance = Math.max(1e-12, maxKm * 1e-12);
  const reconciles = q1Km <= medianKm + tolerance && medianKm <= q3Km + tolerance
    && Math.abs(iqrKm - (q3Km - q1Km)) <= tolerance
    && q1Km >= minKm - tolerance && q1Km <= maxKm + tolerance
    && q3Km >= minKm - tolerance && q3Km <= maxKm + tolerance
    && label.includes(`Q1≈${formatQuartileKm(q1Km)}`) && label.includes(`Q3≈${formatQuartileKm(q3Km)}`)
    && label.includes(`${validLines} 条`)
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, skippedPoints, unmeasurableLines, validLines, q1Km, medianKm, q3Km, iqrKm, minKm, maxKm,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}

export function quartileStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = quartileStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

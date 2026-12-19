// 线长中列数条：逐条复用 lengthStrip 反投影测量，以 type-7 分位数计算中列数。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const MIDHINGE_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_MIDHINGE_STRIP = 'off';
export function normalizeMidhingeStrip(id) {
  return MIDHINGE_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_MIDHINGE_STRIP;
}
export function midhingeStripSummary(state = {}) {
  return normalizeMidhingeStrip(state.midhingeStrip) === 'on' ? '显示线长中列数' : '隐藏线长中列数';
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
export function midhingeStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测 ${summary?.unmeasurableLines ?? 0} 条 · 跳点 ${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.midhingeKm)) return `线长中列数 无数据${counts}`;
  if (compact) return `线长中列数 ≈${formatKm(summary.midhingeKm)} km/条${counts}`;
  return `线长中列数 ≈${formatKm(summary.midhingeKm)} km/条（Q1 ${formatKm(summary.q1Km)} · Q3 ${formatKm(summary.q3Km)}）${counts}`;
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}
function measure(polylines, bbox, width, height, offsetY) {
  const lengths = [];
  let unmeasurableLines = 0;
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) lengths.push(measured.total);
    else unmeasurableLines += 1;
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  if (!validLines) return { lengths, validLines, unmeasurableLines, skippedPoints,
    q1Km: null, q3Km: null, midhingeKm: null };
  const q1Km = percentile(lengths, 0.25);
  const q3Km = percentile(lengths, 0.75);
  return { lengths, validLines, unmeasurableLines, skippedPoints, q1Km, q3Km, midhingeKm: q1Km / 2 + q3Km / 2 };
}
function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16));
}
export function midhingeStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeMidhingeStrip(state?.midhingeStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = midhingeStripLabel(summary);
  const compactLabel = midhingeStripLabel(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(562 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const expectedQ1 = n ? percentile(summary.lengths, 0.25) : null;
  const expectedQ3 = n ? percentile(summary.lengths, 0.75) : null;
  const expectedMidhinge = n ? expectedQ1 / 2 + expectedQ3 / 2 : null;
  const scale = n ? summary.lengths[n - 1] : 0;
  const valuesReconcile = n === summary.validLines
    && summary.lengths.every((value, index) => Number.isFinite(value) && value > 0
      && (index === 0 || summary.lengths[index - 1] <= value))
    && (n ? close(summary.q1Km, expectedQ1, scale) && close(summary.q3Km, expectedQ3, scale)
      && close(summary.midhingeKm, expectedMidhinge, scale)
      && summary.q1Km <= summary.midhingeKm && summary.midhingeKm <= summary.q3Km
      : summary.q1Km === null && summary.q3Km === null && summary.midhingeKm === null);
  const labelReconciles = label === (fits(fullLabel) ? fullLabel : compactLabel)
    && (n ? label.includes(`≈${formatKm(summary.midhingeKm)} km/条`)
      && (label === compactLabel || (label.includes(`Q1 ${formatKm(summary.q1Km)}`)
        && label.includes(`Q3 ${formatKm(summary.q3Km)}`))) : label.includes('无数据'))
    && label.includes(String(summary.validLines)) && label.includes(String(summary.unmeasurableLines))
    && label.includes(String(summary.skippedPoints));
  const geometryReconciles = pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && Number.isFinite(pillY)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35)
    && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const reconciles = valuesReconcile && labelReconciles && geometryReconciles;
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY,
    bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function midhingeStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = midhingeStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const background = lengthPillBg(safeColor);
  return `<g class="map-photo-midhinge-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

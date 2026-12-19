// 线长均方根条逐条复用长度条反投影测量，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const RMS_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_RMS_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];

export function normalizeRmsStrip(id) {
  return RMS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_RMS_STRIP;
}
export function rmsStripSummary(state = {}) {
  return normalizeRmsStrip(state.rmsStrip) === 'on' ? '显示线长均方根' : '隐藏线长均方根';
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
export function rmsStripLabel(summary) {
  const counts = ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.rmsKm)) return `线长均方根 无数据${counts}`;
  return `线长均方根 ≈ ${formatKm(summary.rmsKm)} km${counts}`;
}
function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}
function measure(polylines, bbox, width, height, offsetY) {
  const lengths = []; let unmeasurableLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const lengthKm = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (Number.isFinite(lengthKm) && lengthKm > 0) lengths.push(lengthKm);
    else unmeasurableLines += 1;
  }
  if (!lengths.length) return { lengths, rmsKm: null, arithmeticMeanKm: null, minKm: null, maxKm: null, squareScaleKm: null,
    scaledSquareMean: null, validLines: 0, unmeasurableLines, skippedPoints };
  // Divide by the maximum before squaring. The scaled terms are in (0, 1], so neither
  // squaring nor summing can overflow; multiply back only after taking the root.
  const squareScaleKm = lengths.reduce((max, length) => Math.max(max, length), 0);
  const scaledSquareMean = lengths.reduce((sum, length) => {
    const ratio = length / squareScaleKm;
    return sum + ratio * ratio;
  }, 0) / lengths.length;
  const rmsKm = squareScaleKm * Math.sqrt(scaledSquareMean);
  const arithmeticMeanKm = squareScaleKm * lengths.reduce((sum, length) => sum + length / squareScaleKm, 0) / lengths.length;
  const minKm = lengths.reduce((min, length) => Math.min(min, length), Infinity);
  return { lengths, rmsKm, arithmeticMeanKm, minKm, maxKm: squareScaleKm, squareScaleKm,
    scaledSquareMean, validLines: lengths.length, unmeasurableLines, skippedPoints };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
export function rmsStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeRmsStrip(state?.rmsStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const label = rmsStripLabel(summary); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(386 * unit);
  const scale = summary.lengths.length ? summary.maxKm : null;
  const formula = scale === null ? null : scale * Math.sqrt(summary.lengths.reduce((sum, length) => {
    const ratio = length / scale; return sum + ratio * ratio;
  }, 0) / summary.lengths.length);
  const tolerance = formula === null ? 0 : Math.max(Number.MIN_VALUE, Math.abs(formula) * 1e-12);
  const reconciles = summary.validLines === summary.lengths.length && (formula === null
    ? summary.rmsKm === null && summary.arithmeticMeanKm === null && summary.minKm === null && summary.maxKm === null
      && summary.squareScaleKm === null && summary.scaledSquareMean === null
      && label.includes('无数据') && label.includes('可测 0 条')
    : summary.squareScaleKm === scale
      && summary.maxKm === summary.lengths.reduce((max, length) => Math.max(max, length), 0)
      && summary.minKm === summary.lengths.reduce((min, length) => Math.min(min, length), Infinity)
      && summary.scaledSquareMean === summary.lengths.reduce((sum, length) => {
        const ratio = length / scale; return sum + ratio * ratio;
      }, 0) / summary.lengths.length
      && Math.abs(summary.rmsKm - formula) <= tolerance
      && Math.abs(summary.arithmeticMeanKm - scale * summary.lengths.reduce((sum, length) => sum + length / scale, 0) / summary.lengths.length) <= tolerance
      && summary.arithmeticMeanKm <= summary.rmsKm + tolerance
      && summary.rmsKm <= summary.maxKm + tolerance && summary.minKm <= summary.rmsKm + tolerance
      && label.includes(formatKm(summary.rmsKm)) && label.includes(`可测 ${summary.validLines} 条`));
  const centeredAndInside = Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (pillW > width - 16 * unit || !centeredAndInside || !reconciles
    || !label.includes(`不可测${summary.unmeasurableLines}`)
    || !label.includes(`跳点${summary.skippedPoints}`)
    || !label.includes(`可测 ${summary.validLines} 条`)) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles: true };
}
export function rmsStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = rmsStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF'; const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长调和平均条逐条复用长度条反投影测量，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const HARMONIC_MEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_HARMONIC_MEAN_STRIP = 'off';

const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];

export function normalizeHarmonicMeanStrip(id) {
  return HARMONIC_MEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_HARMONIC_MEAN_STRIP;
}

export function harmonicMeanStripSummary(state = {}) {
  return normalizeHarmonicMeanStrip(state.harmonicMeanStrip) === 'on' ? '显示线长调和平均' : '隐藏线长调和平均';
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

export function harmonicMeanStripLabel(summary) {
  const unknown = summary?.unmeasurableLines > 0 ? ` ·不可测${summary.unmeasurableLines}` : '';
  if (!summary || !Number.isFinite(summary.harmonicMeanKm)) return `线长调和平均 无数据 · 可测 ${summary?.validLines ?? 0} 条${unknown}`;
  return `线长调和平均 ≈ ${formatKm(summary.harmonicMeanKm)} km · 可测 ${summary.validLines} 条${unknown}`;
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
    const lengthKm = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (Number.isFinite(lengthKm) && lengthKm > 0) lengths.push(lengthKm);
    else unmeasurableLines += 1;
  }
  if (!lengths.length) return { lengths, harmonicMeanKm: null, arithmeticMeanKm: null, geometricMeanKm: null,
    minKm: null, maxKm: null, reciprocalScaleKm: null, scaledReciprocalSum: null, validLines: 0, unmeasurableLines, skippedPoints };
  // Scale reciprocal terms by the shortest length to avoid overflow for tiny positives.
  const reciprocalScaleKm = Math.min(...lengths);
  const scaledReciprocalSum = lengths.reduce((sum, length) => sum + reciprocalScaleKm / length, 0);
  const harmonicMeanKm = lengths.length * reciprocalScaleKm / scaledReciprocalSum;
  const arithmeticMeanKm = lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
  const geometricMeanKm = Math.exp(lengths.reduce((sum, length) => sum + Math.log(length), 0) / lengths.length);
  return { lengths, harmonicMeanKm, arithmeticMeanKm, geometricMeanKm, minKm: reciprocalScaleKm,
    maxKm: Math.max(...lengths), reciprocalScaleKm, scaledReciprocalSum,
    validLines: lengths.length, unmeasurableLines, skippedPoints };
}

function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}

export function harmonicMeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeHarmonicMeanStrip(state?.harmonicMeanStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const label = harmonicMeanStripLabel(summary);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(364 * unit);
  const formulaScaleKm = summary.lengths.length ? Math.min(...summary.lengths) : null;
  const formula = summary.lengths.length
    ? summary.lengths.length * formulaScaleKm
      / summary.lengths.reduce((sum, length) => sum + formulaScaleKm / length, 0)
    : null;
  const tolerance = formula === null ? 0 : Math.max(Number.MIN_VALUE, Math.abs(formula) * 1e-12);
  const reconciles = summary.validLines === summary.lengths.length
    && (formula === null
      ? summary.harmonicMeanKm === null && summary.arithmeticMeanKm === null && summary.geometricMeanKm === null
        && summary.minKm === null && summary.maxKm === null
        && summary.reciprocalScaleKm === null && summary.scaledReciprocalSum === null
        && label.includes('无数据') && label.includes('可测 0 条')
      : summary.reciprocalScaleKm === formulaScaleKm
        && summary.scaledReciprocalSum === summary.lengths.reduce((sum, length) => sum + summary.reciprocalScaleKm / length, 0)
        && Math.abs(summary.harmonicMeanKm - formula) <= tolerance
        && summary.harmonicMeanKm <= summary.geometricMeanKm + tolerance
        && summary.geometricMeanKm <= summary.arithmeticMeanKm + tolerance
        && summary.minKm - tolerance <= summary.harmonicMeanKm && summary.harmonicMeanKm <= summary.maxKm + tolerance
        && label.includes(formatKm(summary.harmonicMeanKm)) && label.includes(`可测 ${summary.validLines} 条`));
  const centeredAndInside = Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (pillW > width - 16 * unit || !centeredAndInside || !reconciles
    || (summary.unmeasurableLines > 0 && !label.includes(`不可测${summary.unmeasurableLines}`))) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles: true };
}

export function harmonicMeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = harmonicMeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长 10% 截尾平均基于当前可见的简化折线反投影近似，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const TRIMMED_MEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_TRIMMED_MEAN_STRIP = 'off';
export function normalizeTrimmedMeanStrip(id) {
  return TRIMMED_MEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_TRIMMED_MEAN_STRIP;
}
export function trimmedMeanStripSummary(state = {}) {
  return normalizeTrimmedMeanStrip(state.trimmedMeanStrip) === 'on' ? '显示线长 10% 截尾平均' : '隐藏线长 10% 截尾平均';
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

export function trimmedMeanStripLabel(meanKm, validLines, unmeasurableLines = 0, trimmedEachSide = 0) {
  const unknown = Number.isInteger(unmeasurableLines) && unmeasurableLines > 0 ? ` · 不可测${unmeasurableLines}` : '';
  if (validLines === 0) return `线长10%截尾平均 无数据 · 可测0${unknown} · 截尾0 · 保留0`;
  const value = formatKm(meanKm);
  const retained = validLines - 2 * trimmedEachSide;
  return Number.isInteger(validLines) && validLines > 0 && value
    ? `线长10%截尾平均 ≈${value} km · 可测${validLines} · 截尾${2 * trimmedEachSide} · 保留${retained}${unknown}` : '';
}
function round2(value) { return Math.round(value * 100) / 100; }
export function trimmedMeanLabelFits(label, width, fontSize, u) {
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

export function trimmedMeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeTrimmedMeanStrip(state?.trimmedMeanStrip) !== 'on') return null;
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
  const trimmedEachSide = validLines ? Math.floor(0.1 * validLines) : 0;
  const trimmedLines = 2 * trimmedEachSide;
  const retainedLines = validLines - trimmedLines;
  const retainedLengths = lengths.slice(trimmedEachSide, validLines - trimmedEachSide);
  const minKm = validLines ? lengths[0] : null;
  const maxKm = validLines ? lengths[validLines - 1] : null;
  const trimmedMeanKm = retainedLines ? retainedLengths.reduce((sum, value) => sum + value, 0) / retainedLines : null;
  const label = trimmedMeanStripLabel(trimmedMeanKm, validLines, unmeasurableLines, trimmedEachSide);
  if (!label) return null;
  const u = width / 360; const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!trimmedMeanLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u); const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(306 * u);
  const hasData = validLines > 0;
  const recomputed = retainedLengths.length
    ? retainedLengths.reduce((sum, value) => sum + value, 0) / retainedLengths.length : null;
  const reconciles = (!hasData || (retainedLines === validLines - 2 * trimmedEachSide
    && retainedLengths.length === retainedLines && closeEnough(trimmedMeanKm, recomputed)
    && minKm <= trimmedMeanKm && trimmedMeanKm <= maxKm))
    && label.includes(hasData ? `≈${formatKm(trimmedMeanKm)} km` : '无数据')
    && label.includes(`可测${validLines}`) && label.includes(`截尾${trimmedLines}`)
    && label.includes(`保留${retainedLines}`)
    && (unmeasurableLines === 0 || label.includes(`不可测${unmeasurableLines}`))
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, skippedPoints, unmeasurableLines, validLines, trimmedEachSide, trimmedLines, retainedLines,
    trimmedMeanKm, minKm, maxKm, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}
export function trimmedMeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = trimmedMeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF'; const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

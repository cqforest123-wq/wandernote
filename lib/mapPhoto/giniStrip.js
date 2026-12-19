// 线长基尼系数逐条复用长度条反投影测量，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const GINI_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_GINI_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];

export function normalizeGiniStrip(id) {
  return GINI_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_GINI_STRIP;
}
export function giniStripSummary(state = {}) {
  return normalizeGiniStrip(state.giniStrip) === 'on' ? '显示线长基尼系数' : '隐藏线长基尼系数';
}

function formatValue(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  if (value < 1e-6) return value.toExponential(1);
  return value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
export function giniStripLabel(summary) {
  const counts = ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.gini)) return `线长基尼系数 无数据${counts}`;
  return `线长基尼系数 G=${formatValue(summary.gini)}${counts}`;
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
  if (!lengths.length) return { lengths, gini: null, validLines: 0, unmeasurableLines, skippedPoints };
  // 先按长度升序，再用归一化长度求和，避免极大长度求和溢出。
  lengths.sort((a, b) => a - b);
  const scale = lengths[lengths.length - 1];
  const normalizedSum = lengths.reduce((sum, value) => sum + value / scale, 0);
  const weightedSum = lengths.reduce((sum, value, index) => sum + (index + 1) * (value / scale), 0);
  const n = lengths.length;
  let gini = (2 * weightedSum) / (n * normalizedSum) - (n + 1) / n;
  // 只把舍入产生的域外微差拉回边界，不压掉任何正的微小系数。
  const maxGini = (n - 1) / n;
  const domainTolerance = Math.max(1e-12, Number.EPSILON * n * 16);
  if (gini < 0 && gini >= -domainTolerance) gini = 0;
  if (gini > maxGini && gini <= maxGini + domainTolerance) gini = maxGini;
  return { lengths, gini, validLines: n, unmeasurableLines, skippedPoints };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  let units = 0;
  for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  return units;
}
export function giniStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeGiniStrip(state?.giniStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const label = giniStripLabel(summary); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(408 * unit);
  const n = summary.lengths.length;
  const scale = n ? summary.lengths[n - 1] : null;
  const normalizedSum = n ? summary.lengths.reduce((sum, value) => sum + value / scale, 0) : null;
  const weightedSum = n ? summary.lengths.reduce((sum, value, index) => sum + (index + 1) * (value / scale), 0) : null;
  const formula = n ? (2 * weightedSum) / (n * normalizedSum) - (n + 1) / n : null;
  const tolerance = n ? Math.max(1e-12, Number.EPSILON * n * 16) : 0;
  const maxGini = n ? (n - 1) / n : 0;
  const reconciles = summary.validLines === n && (n === 0
    ? summary.gini === null && label.includes('无数据') && label.includes('可测 0 条')
    : summary.lengths.every((value, index) => value > 0 && Number.isFinite(value)
      && (index === 0 || summary.lengths[index - 1] <= value))
      && Math.abs(summary.gini - formula) <= tolerance
      && summary.gini >= -tolerance && summary.gini <= maxGini + tolerance
      && label.includes(`G=${formatValue(summary.gini)}`)
      && label.includes(`可测 ${n} 条`)
      && label.includes(`不可测${summary.unmeasurableLines}`)
      && label.includes(`跳点${summary.skippedPoints}`));
  const fits = pillW <= width && pillX >= 0 && pillY >= 0 && pillY + pillH <= height;
  if (!reconciles || !fits) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35), bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function giniStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = giniStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const bg = lengthPillBg(safeColor);
  return `<g class="map-photo-gini-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

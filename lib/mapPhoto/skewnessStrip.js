// 线长偏度条：逐条复用当前简化折线的反投影测量。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const SKEWNESS_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_SKEWNESS_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];
export function normalizeSkewnessStrip(id) { return SKEWNESS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_SKEWNESS_STRIP; }
export function skewnessStripSummary(state = {}) { return normalizeSkewnessStrip(state.skewnessStrip) === 'on' ? '显示线长偏度' : '隐藏线长偏度'; }
function formatValue(value) {
  if (!Number.isFinite(value)) return '';
  const sign = value >= 0 ? '+' : '-'; const magnitude = Math.abs(value);
  if (magnitude === 0) return '+0.00';
  return magnitude < 1e-4 || magnitude >= 1e6 ? `${sign}${magnitude.toExponential(2)}` : `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
}
export function skewnessStripLabel(summary) {
  const counts = ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.skewness)) return `线长偏度 无数据/不可定义${counts}`;
  const direction = Math.abs(summary.skewness) < 0.1 ? '近对称' : summary.skewness > 0 ? '右偏' : '左偏';
  return `线长偏度 g=${formatValue(summary.skewness)} ${direction}${counts}`;
}
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }
function measure(polylines, bbox, width, height, offsetY) {
  const lengths = []; let unmeasurableLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY); skippedPoints += measured.skippedPoints;
    const lengthKm = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (Number.isFinite(lengthKm) && lengthKm > 0) lengths.push(lengthKm); else unmeasurableLines += 1;
  }
  const validLines = lengths.length;
  if (!validLines) return { lengths, skewness: null, meanKm: null, validLines, unmeasurableLines, skippedPoints };
  const scale = Math.max(...lengths); const normalized = lengths.map((value) => value / scale);
  const meanNormalized = normalized.reduce((sum, value) => sum + value / validLines, 0);
  const m2 = normalized.reduce((sum, value) => sum + ((value - meanNormalized) ** 2) / validLines, 0);
  const m3 = normalized.reduce((sum, value) => sum + ((value - meanNormalized) ** 3) / validLines, 0);
  const skewness = validLines < 2 || m2 <= 1e-24 ? null : m3 / (m2 ** 1.5); // 等长浮点噪声 m2~1e-30，低于阈值视为不可定义
  return { lengths, skewness, meanKm: scale * meanNormalized, m2, m3, validLines, unmeasurableLines, skippedPoints };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
export function skewnessStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeSkewnessStrip(state?.skewnessStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); const label = skewnessStripLabel(summary); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit)); const pillW = round2(textUnits(label) * fontSize + 16 * unit); const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(452 * unit); const pillRx = round2(pillH / 2);
  const n = summary.lengths.length; const scale = n ? Math.max(...summary.lengths) : null; const normalized = n ? summary.lengths.map((value) => value / scale) : [];
  const mean = n ? normalized.reduce((sum, value) => sum + value / n, 0) : null;
  const m2 = n ? normalized.reduce((sum, value) => sum + (value - mean) ** 2 / n, 0) : null;
  const m3 = n ? normalized.reduce((sum, value) => sum + (value - mean) ** 3 / n, 0) : null;
  const formula = n < 2 || m2 <= 1e-24 ? null : m3 / m2 ** 1.5;
  const scaledAgain = normalized.map((value) => value * 0.5);
  const meanAgain = n ? scaledAgain.reduce((sum, value) => sum + value / n, 0) : null;
  const m2Again = n ? scaledAgain.reduce((sum, value) => sum + (value - meanAgain) ** 2 / n, 0) : null;
  const m3Again = n ? scaledAgain.reduce((sum, value) => sum + (value - meanAgain) ** 3 / n, 0) : null;
  const formulaAgain = n < 2 || m2Again <= 2.5e-25 ? null : m3Again / m2Again ** 1.5;
  const close = (a, b) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, Math.max(Math.abs(a), Math.abs(b)) * Number.EPSILON * n * 32));
  const textX = round2(width / 2); const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const direction = Number.isFinite(formula) ? (Math.abs(formula) < 0.1 ? '近对称' : formula > 0 ? '右偏' : '左偏') : '';
  const reconciles = summary.validLines === n && (n === 0
    ? summary.skewness === null && label.includes('无数据/不可定义') && label.includes('可测 0 条')
    : summary.lengths.every((value) => Number.isFinite(value) && value > 0) && close(summary.skewness, formula)
      && close(summary.m2, m2) && close(summary.m3, m3) && close(formula, formulaAgain) && (n >= 2 && m2 > 1e-24 || summary.skewness === null)
      && (summary.skewness === null ? label.includes('不可定义') : label.includes(`g=${formatValue(summary.skewness)}`) && label.includes(direction))
      && label.includes(`可测 ${n} 条`) && label.includes(`不可测${summary.unmeasurableLines}`) && label.includes(`跳点${summary.skippedPoints}`));
  const centered = Math.abs(pillX * 2 + pillW - width) <= 0.02 && Math.abs(round2(width / 2) - width / 2) <= 0.02;
  const geometry = pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && Number.isFinite(pillY)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35)
    && textY >= pillY && textY <= pillY + pillH;
  const fits = centered && geometry && pillW <= width && pillX >= 0 && pillY >= 0 && pillY + pillH <= height;
  if (!reconciles || !fits) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function skewnessStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = skewnessStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF'; const bg = lengthPillBg(safeColor);
  return `<g class="map-photo-skewness-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长变异系数条：逐条复用当前简化折线的反投影测量。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const CV_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_CV_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];
export function normalizeCvStrip(id) { return CV_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_CV_STRIP; }
export function cvStripSummary(state = {}) { return normalizeCvStrip(state.cvStrip) === 'on' ? '显示线长变异系数' : '隐藏线长变异系数'; }
function formatValue(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  if (Math.abs(value) < 1e-6) return value.toExponential(1);
  return value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
export function cvStripLabel(summary) {
  const counts = ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.cv)) return `线长变异系数 无数据${counts}`;
  return `线长变异系数 CV=${formatValue(summary.cv)}${counts}`;
}
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }
function measure(polylines, bbox, width, height, offsetY) {
  const lengths = []; let unmeasurableLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const lengthKm = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (Number.isFinite(lengthKm) && lengthKm > 0) lengths.push(lengthKm); else unmeasurableLines += 1;
  }
  const validLines = lengths.length;
  if (!validLines) return { lengths, cv: null, meanKm: null, stddevKm: null, validLines, unmeasurableLines, skippedPoints };
  const scale = Math.max(...lengths);
  const normalized = lengths.map((value) => value / scale);
  const meanNormalized = normalized.reduce((sum, value) => sum + value / validLines, 0);
  const varianceNormalized = normalized.reduce((sum, value) => { const delta = value - meanNormalized; return sum + (delta * delta) / validLines; }, 0);
  const stddevNormalized = Math.sqrt(varianceNormalized);
  return { lengths, cv: stddevNormalized / meanNormalized, meanKm: scale * meanNormalized, stddevKm: scale * stddevNormalized, validLines, unmeasurableLines, skippedPoints };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
export function cvStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeCvStrip(state?.cvStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); const label = cvStripLabel(summary); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit)); const pillW = round2(textUnits(label) * fontSize + 16 * unit); const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(1100 * unit); const pillRx = round2(pillH / 2);
  const n = summary.lengths.length; const scale = n ? Math.max(...summary.lengths) : null;
  const normalized = n ? summary.lengths.map((value) => value / scale) : [];
  const meanN = n ? normalized.reduce((sum, value) => sum + value / n, 0) : null;
  const varianceN = n ? normalized.reduce((sum, value) => { const d = value - meanN; return sum + d * d / n; }, 0) : null;
  const formula = n ? Math.sqrt(varianceN) / meanN : null;
  const tol = n ? Math.max(1e-12, Number.EPSILON * n * 16) : 0;
  const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.max(Math.abs(a), Math.abs(b)) * tol);
  const reconciles = summary.validLines === n && (n === 0
    ? summary.cv === null && summary.meanKm === null && summary.stddevKm === null && label.includes('无数据') && label.includes('可测 0 条')
    : summary.lengths.every((value) => Number.isFinite(value) && value > 0) && summary.cv >= 0
      && close(summary.cv, formula) && close(summary.meanKm, scale * meanN)
      && close(summary.stddevKm, scale * Math.sqrt(varianceN))
      && label.includes(`CV=${formatValue(summary.cv)}`) && label.includes(`可测 ${n} 条`)
      && label.includes(`不可测${summary.unmeasurableLines}`) && label.includes(`跳点${summary.skippedPoints}`));
  const centered = Math.abs(pillX * 2 + pillW - width) <= 0.02 && Math.abs(round2(width / 2) - width / 2) <= 0.02;
  const fits = centered && pillW <= width && pillX >= 0 && pillY >= 0 && pillY + pillH <= height && pillRx === round2(pillH / 2);
  if (!reconciles || !fits) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35), bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function cvStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = cvStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF'; const bg = lengthPillBg(safeColor);
  return `<g class="map-photo-cv-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长超额峰度条：逐条复用当前简化折线的反投影测量。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const KURTOSIS_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_KURTOSIS_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];
export function normalizeKurtosisStrip(id) { return KURTOSIS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_KURTOSIS_STRIP; }
export function kurtosisStripSummary(state = {}) { return normalizeKurtosisStrip(state.kurtosisStrip) === 'on' ? '显示线长峰度' : '隐藏线长峰度'; }
function formatValue(value) {
  if (!Number.isFinite(value)) return '';
  const sign = value >= 0 ? '+' : '-'; const magnitude = Math.abs(value);
  if (magnitude === 0) return '+0.00';
  return magnitude < 1e-4 || magnitude >= 1e6 ? `${sign}${magnitude.toExponential(2)}` : `${sign}${magnitude.toFixed(2)}`;
}
export function kurtosisStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.kurtosis)) return `线长峰度 无数据/不可定义${counts}`;
  const direction = summary.kurtosis > 0.5 ? '尖峰' : summary.kurtosis < -0.5 ? '平坦' : '近正态';
  return `线长峰度 κ=${formatValue(summary.kurtosis)} ${direction}${counts}`;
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
  if (!validLines) return { lengths, kurtosis: null, validLines, unmeasurableLines, skippedPoints, m2: null, m4: null };
  const scale = Math.max(...lengths); const normalized = lengths.map((value) => value / scale);
  const mean = normalized.reduce((sum, value) => sum + value / validLines, 0);
  const m2 = normalized.reduce((sum, value) => sum + ((value - mean) ** 2) / validLines, 0);
  const m4 = normalized.reduce((sum, value) => sum + ((value - mean) ** 4) / validLines, 0);
  const kurtosis = validLines < 2 || m2 <= 1e-24 ? null : m4 / (m2 ** 2) - 3;
  return { lengths, kurtosis, m2, m4, validLines, unmeasurableLines, skippedPoints };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
export function kurtosisStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeKurtosisStrip(state?.kurtosisStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); const unit = width / 360;
  const fullLabel = kurtosisStripLabel(summary); let label = fullLabel;
  const fontSize = round2(Math.max(8, 10 * unit));
  const compactLabel = kurtosisStripLabel(summary, true);
  if (textUnits(label) * fontSize + 16 * unit > width) label = compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit); const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(474 * unit); const pillRx = round2(pillH / 2);
  const n = summary.lengths.length; const scale = n ? Math.max(...summary.lengths) : null; const normalized = n ? summary.lengths.map((value) => value / scale) : [];
  const mean = n ? normalized.reduce((sum, value) => sum + value / n, 0) : null;
  const m2 = n ? normalized.reduce((sum, value) => sum + (value - mean) ** 2 / n, 0) : null;
  const m4 = n ? normalized.reduce((sum, value) => sum + (value - mean) ** 4 / n, 0) : null;
  const formula = n < 2 || m2 <= 1e-24 ? null : m4 / m2 ** 2 - 3;
  const half = normalized.map((value) => value * 0.5); const halfMean = n ? half.reduce((sum, value) => sum + value / n, 0) : null;
  const halfM2 = n ? half.reduce((sum, value) => sum + (value - halfMean) ** 2 / n, 0) : null;
  const halfM4 = n ? half.reduce((sum, value) => sum + (value - halfMean) ** 4 / n, 0) : null;
  const halfFormula = n < 2 || halfM2 <= 2.5e-25 ? null : halfM4 / halfM2 ** 2 - 3;
  const close = (a, b) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-12, Math.max(Math.abs(a), Math.abs(b)) * Number.EPSILON * n * 32));
  const expectedDirection = Number.isFinite(formula) ? (formula > 0.5 ? '尖峰' : formula < -0.5 ? '平坦' : '近正态') : '';
  const reconciles = summary.validLines === n && summary.lengths.every((value) => Number.isFinite(value) && value > 0)
    && close(summary.kurtosis, formula) && close(summary.m2, m2) && close(summary.m4, m4) && close(formula, halfFormula)
    && (n >= 2 && m2 > 1e-24 ? Number.isFinite(summary.kurtosis) : summary.kurtosis === null)
    && (summary.kurtosis === null ? label.includes('无数据/不可定义') : label.includes(`κ=${formatValue(summary.kurtosis)}`) && label.includes(expectedDirection))
    && label === (textUnits(fullLabel) * fontSize + 16 * unit > width ? compactLabel : fullLabel);
  const textX = round2(width / 2); const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const centered = Math.abs(pillX * 2 + pillW - width) <= 0.02;
  const geometry = pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && Number.isFinite(pillY) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH;
  if (!reconciles || !centered || !geometry || pillW > width || pillX < 0 || pillY < 0 || pillY + pillH > height) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function kurtosisStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = kurtosisStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF'; const bg = lengthPillBg(safeColor);
  return `<g class="map-photo-kurtosis-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

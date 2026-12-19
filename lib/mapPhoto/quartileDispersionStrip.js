// 线长四分位离散系数条：QCD=(Q3-Q1)/(Q3+Q1)，以 type-7 分位数计算。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const QUARTILE_DISPERSION_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_QUARTILE_DISPERSION_STRIP = 'off';
export function normalizeQuartileDispersionStrip(id) { return QUARTILE_DISPERSION_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_QUARTILE_DISPERSION_STRIP; }
export function quartileDispersionStripSummary(state = {}) { return normalizeQuartileDispersionStrip(state.quartileDispersionStrip) === 'on' ? '显示线长四分位离散系数' : '隐藏线长四分位离散系数'; }
function formatQcd(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0%';
  const percent = value * 100;
  if (percent < 1e-6) return `${percent.toExponential(1)}%`;
  return `${percent.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}%`;
}
export function quartileDispersionStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测 ${summary?.unmeasurableLines ?? 0} 条 · 跳点 ${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.qcd)) return `线长四分位离散系数 无数据${counts}`;
  return `线长四分位离散系数 QCD=${formatQcd(summary.qcd)}${counts}`;
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const character of label) units += character === ' ' ? 0.3 : (character.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }
function measure(polylines, bbox, width, height, offsetY) {
  const lengths = []; let unmeasurableLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) lengths.push(measured.total); else unmeasurableLines += 1;
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  if (!validLines) return { lengths, validLines, unmeasurableLines, skippedPoints, q1Km: null, q3Km: null, qcd: null };
  const q1Km = percentile(lengths, 0.25); const q3Km = percentile(lengths, 0.75);
  const ratioQ1 = q1Km / q3Km;
  const rawQcd = ((q3Km - q1Km) / q3Km) / (1 + ratioQ1);
  const qcd = Math.max(0, Math.min(1 - Number.EPSILON / 2, rawQcd));
  return { lengths, validLines, unmeasurableLines, skippedPoints, q1Km, q3Km, qcd };
}
function close(a, b, scale) { return a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16)); }
export function quartileDispersionStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeQuartileDispersionStrip(state?.quartileDispersionStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit)); const fullLabel = quartileDispersionStripLabel(summary); const compactLabel = quartileDispersionStripLabel(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel; const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit); const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(584 * unit);
  const pillRx = round2(pillH / 2); const textX = round2(width / 2); const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length; const expectedQ1 = n ? percentile(summary.lengths, 0.25) : null; const expectedQ3 = n ? percentile(summary.lengths, 0.75) : null;
  const q1Ratio = n ? expectedQ1 / expectedQ3 : null; const expectedQcd = n ? Math.max(0, Math.min(1 - Number.EPSILON / 2, ((expectedQ3 - expectedQ1) / expectedQ3) / (1 + q1Ratio))) : null;
  const scale = n ? summary.lengths[n - 1] : 0;
  const valuesReconcile = n === summary.validLines && summary.lengths.every((v, i) => Number.isFinite(v) && v > 0 && (!i || summary.lengths[i - 1] <= v))
    && (n ? close(summary.q1Km, expectedQ1, scale) && close(summary.q3Km, expectedQ3, scale) && close(summary.qcd, expectedQcd, 1)
      && summary.q1Km <= summary.q3Km && summary.qcd >= 0 && summary.qcd < 1
      && close(summary.qcd * (summary.q3Km + summary.q1Km), summary.q3Km - summary.q1Km, Math.max(summary.q3Km, 1))
      : summary.q1Km === null && summary.q3Km === null && summary.qcd === null);
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && (n ? label.includes(`QCD=${formatQcd(summary.qcd)}`) : label.includes('无数据'))
    && label.includes(String(summary.validLines)) && label.includes(String(summary.unmeasurableLines)) && label.includes(String(summary.skippedPoints));
  const geometryReconciles = pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && Number.isFinite(pillY) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const reconciles = valuesReconcile && labelReconciles && geometryReconciles;
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function quartileDispersionStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = quartileDispersionStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF'; const background = lengthPillBg(safeColor);
  return `<g class="map-photo-quartile-dispersion-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

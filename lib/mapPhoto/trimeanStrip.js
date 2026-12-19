// 线长三均值条：逐条复用当前简化折线的反投影测量。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const TRIMEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_TRIMEAN_STRIP = 'off';

export function normalizeTrimeanStrip(id) {
  return TRIMEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_TRIMEAN_STRIP;
}

export function trimeanStripSummary(state = {}) {
  return normalizeTrimeanStrip(state.trimeanStrip) === 'on' ? '显示线长三均值' : '隐藏线长三均值';
}

function formatKm(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  return value.toFixed(decimals);
}

export function trimeanStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测 ${summary?.unmeasurableLines ?? 0} 条 · 跳点 ${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.trimeanKm)) return `线长三均值 无数据${counts}`;
  if (compact === 2) return `线长三均值 ≈${formatKm(summary.trimeanKm)} km/条${counts}`;
  return `线长三均值 ≈${formatKm(summary.trimeanKm)} km/条（Q1 ${formatKm(summary.q1Km)} · 中位 ${formatKm(summary.medianKm)} · Q3 ${formatKm(summary.q3Km)}）${counts}`;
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
    const lengthKm = measured.total;
    if (Number.isFinite(lengthKm) && lengthKm > 0) lengths.push(lengthKm);
    else unmeasurableLines += 1;
  }

  const validLines = lengths.length;
  if (!validLines) {
    return { lengths, validLines, unmeasurableLines, skippedPoints,
      trimeanKm: null, q1Km: null, medianKm: null, q3Km: null };
  }

  lengths.sort((a, b) => a - b);
  const q1Km = percentile(lengths, 0.25);
  const medianKm = percentile(lengths, 0.5);
  const q3Km = percentile(lengths, 0.75);
  const trimeanKm = (q1Km + 2 * medianKm + q3Km) / 4;
  return { lengths, validLines, unmeasurableLines, skippedPoints, trimeanKm, q1Km, medianKm, q3Km };
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16));
}

export function trimeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeTrimeanStrip(state?.trimeanStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = trimeanStripLabel(summary);
  const compactLabel = trimeanStripLabel(summary, true);
  const minimalLabel = trimeanStripLabel(summary, 2);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : (fits(compactLabel) ? compactLabel : minimalLabel);
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(496 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);

  const n = summary.lengths.length;
  const expectedQ1 = n ? percentile(summary.lengths, 0.25) : null;
  const expectedMedian = n ? percentile(summary.lengths, 0.5) : null;
  const expectedQ3 = n ? percentile(summary.lengths, 0.75) : null;
  const expectedTrimean = n ? (expectedQ1 + 2 * expectedMedian + expectedQ3) / 4 : null;
  const scale = n ? summary.lengths[n - 1] : 0;
  const valuesReconcile = n === summary.validLines && summary.lengths.every((value) => Number.isFinite(value) && value > 0)
    && close(summary.q1Km, expectedQ1, scale)
    && close(summary.medianKm, expectedMedian, scale)
    && close(summary.q3Km, expectedQ3, scale)
    && close(summary.trimeanKm, expectedTrimean, scale)
    && (n ? summary.q1Km <= summary.medianKm && summary.medianKm <= summary.q3Km
      && summary.trimeanKm >= summary.q1Km && summary.trimeanKm <= summary.q3Km
      : summary.q1Km === null && summary.medianKm === null && summary.q3Km === null && summary.trimeanKm === null);
  const labelReconciles = label === (fits(fullLabel) ? fullLabel : (fits(compactLabel) ? compactLabel : minimalLabel))
    && (n ? label.includes(`≈${formatKm(summary.trimeanKm)} km/条`)
      && (label === minimalLabel || (label.includes(`Q1 ${formatKm(summary.q1Km)}`)
        && label.includes(`中位 ${formatKm(summary.medianKm)}`)
        && label.includes(`Q3 ${formatKm(summary.q3Km)}`)))
      : label.includes('无数据'))
    && label.includes(String(summary.validLines))
    && label.includes(String(summary.unmeasurableLines))
    && label.includes(String(summary.skippedPoints));
  const geometryReconciles = pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit)
    && Number.isFinite(pillY)
    && pillRx === round2(pillH / 2)
    && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35)
    && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const reconciles = valuesReconcile && labelReconciles && geometryReconciles;
  if (!reconciles) return null;

  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY,
    bgOpacity: 0.72, labelOpacity: 1, reconciles };
}

export function trimeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = trimeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const background = lengthPillBg(safeColor);
  return `<g class="map-photo-trimean-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

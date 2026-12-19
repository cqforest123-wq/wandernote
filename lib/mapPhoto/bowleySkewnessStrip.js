// 线长四分位偏度条：Bowley B=(Q3+Q1-2×median)/(Q3-Q1)，范围 [-1, 1]。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const BOWLEY_SKEWNESS_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_BOWLEY_SKEWNESS_STRIP = 'off';

export function normalizeBowleySkewnessStrip(id) {
  return BOWLEY_SKEWNESS_STRIP_OPTIONS.some((option) => option.id === id)
    ? id : DEFAULT_BOWLEY_SKEWNESS_STRIP;
}

export function bowleySkewnessStripSummary(state = {}) {
  return normalizeBowleySkewnessStrip(state.bowleySkewnessStrip) === 'on'
    ? '显示线长四分位偏度' : '隐藏线长四分位偏度';
}

function formatBowley(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  if (magnitude < 0.001) return `${value > 0 ? '+' : ''}${value.toExponential(2)}`;
  const fixed = magnitude.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return `${value > 0 ? '+' : '-'}${fixed}`;
}

export function bowleySkewnessStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测 ${summary?.validLines ?? 0} 条 · 不可测 ${summary?.unmeasurableLines ?? 0} 条 · 跳点 ${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.bowley)) return `线长四分位偏度 无数据${counts}`;
  return `线长四分位偏度 B=${formatBowley(summary.bowley)}${counts}`;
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
  if (!validLines) {
    return { lengths, validLines, unmeasurableLines, skippedPoints, q1Km: null, medianKm: null, q3Km: null, bowley: null };
  }
  const q1Km = percentile(lengths, 0.25);
  const medianKm = percentile(lengths, 0.5);
  const q3Km = percentile(lengths, 0.75);
  const iqr = q3Km - q1Km;
  const numerator = q3Km + q1Km - 2 * medianKm;
  const roundoff = Number.EPSILON * (Math.abs(q1Km) + 2 * Math.abs(medianKm) + Math.abs(q3Km)) * 1024;
  const rawBowley = iqr === 0 ? null : (Math.abs(numerator) <= roundoff ? 0 : numerator / iqr);
  const bowley = rawBowley === null ? null : Math.max(-1, Math.min(1, rawBowley));
  return { lengths, validLines, unmeasurableLines, skippedPoints, q1Km, medianKm, q3Km, bowley };
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16));
}

export function bowleySkewnessStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeBowleySkewnessStrip(state?.bowleySkewnessStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = bowleySkewnessStripLabel(summary);
  const compactLabel = bowleySkewnessStripLabel(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(606 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);

  const n = summary.lengths.length;
  const expectedQ1 = n ? percentile(summary.lengths, 0.25) : null;
  const expectedMedian = n ? percentile(summary.lengths, 0.5) : null;
  const expectedQ3 = n ? percentile(summary.lengths, 0.75) : null;
  const expectedIqr = n ? expectedQ3 - expectedQ1 : null;
  const expectedNumerator = n ? expectedQ3 + expectedQ1 - 2 * expectedMedian : null;
  const expectedRoundoff = n
    ? Number.EPSILON * (Math.abs(expectedQ1) + 2 * Math.abs(expectedMedian) + Math.abs(expectedQ3)) * 1024 : 0;
  const rawBowley = n && expectedIqr !== 0
    ? (Math.abs(expectedNumerator) <= expectedRoundoff ? 0 : expectedNumerator / expectedIqr) : null;
  const expectedBowley = rawBowley === null ? null : Math.max(-1, Math.min(1, rawBowley));
  const scale = n ? summary.lengths[n - 1] : 0;
  const valuesReconcile = n === summary.validLines
    && summary.lengths.every((value, index) => Number.isFinite(value) && value > 0
      && (!index || summary.lengths[index - 1] <= value))
    && (n
      ? close(summary.q1Km, expectedQ1, scale)
        && close(summary.medianKm, expectedMedian, scale)
        && close(summary.q3Km, expectedQ3, scale)
        && (expectedIqr === 0
          ? summary.bowley === null
          : Number.isFinite(summary.bowley) && close(summary.bowley, expectedBowley, 1)
            && summary.bowley >= -1 && summary.bowley <= 1
            && (close(summary.bowley * (summary.q3Km - summary.q1Km), summary.q3Km + summary.q1Km - 2 * summary.medianKm, scale)
              || (summary.bowley === 0 && Math.abs(expectedNumerator) <= expectedRoundoff)))
        && summary.q1Km <= summary.medianKm && summary.medianKm <= summary.q3Km
      : summary.q1Km === null && summary.medianKm === null && summary.q3Km === null && summary.bowley === null);
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const hasData = Number.isFinite(summary.bowley);
  const labelReconciles = label === expectedLabel
    && (hasData ? label.includes(`B=${formatBowley(summary.bowley)}`) : label.includes('无数据'))
    && label.includes(String(summary.validLines))
    && label.includes(String(summary.unmeasurableLines))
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
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}

export function bowleySkewnessStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = bowleySkewnessStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const background = lengthPillBg(safeColor);
  return `<g class="map-photo-bowley-skewness-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长反调和平均条：逐条测量正长度折线，长线权重更高。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const CONTRAHARMONIC_MEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_CONTRAHARMONIC_MEAN_STRIP = 'off';

export function normalizeContraharmonicMeanStrip(id) {
  return CONTRAHARMONIC_MEAN_STRIP_OPTIONS.some((option) => option.id === id)
    ? id : DEFAULT_CONTRAHARMONIC_MEAN_STRIP;
}

export function contraharmonicMeanStripSummary(state = {}) {
  return normalizeContraharmonicMeanStrip(state.contraharmonicMeanStrip) === 'on'
    ? '显示线长反调和平均' : '隐藏线长反调和平均';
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

export function contraharmonicMeanStripLabel(summary, compact = false) {
  const counts = compact
    ? ` · ${summary?.validLines ?? 0}测/${summary?.unmeasurableLines ?? 0}不可测/${summary?.skippedPoints ?? 0}跳点`
    : ` · 可测${summary?.validLines ?? 0} · 不可测${summary?.unmeasurableLines ?? 0} · 跳点${summary?.skippedPoints ?? 0}`;
  if (!summary || !Number.isFinite(summary.contraharmonicMeanKm)) return `线长反调和平均 无数据${counts}`;
  return `线长反调和平均 ≈${formatKm(summary.contraharmonicMeanKm)} km${counts}`;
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
  if (!validLines) return { lengths, validLines, unmeasurableLines, skippedPoints,
    minKm: null, maxKm: null, contraharmonicMeanKm: null };

  const scale = lengths[validLines - 1];
  let normalizedSquares = 0;
  let normalizedSum = 0;
  for (const length of lengths) {
    const normalized = length / scale;
    normalizedSquares += normalized * normalized;
    normalizedSum += normalized;
  }
  const contraharmonicMeanKm = (normalizedSquares / normalizedSum) * scale;
  return { lengths, validLines, unmeasurableLines, skippedPoints,
    minKm: lengths[0], maxKm: scale, contraharmonicMeanKm };
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

export function contraharmonicMeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeContraharmonicMeanStrip(state?.contraharmonicMeanStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = contraharmonicMeanStripLabel(summary);
  const compactLabel = contraharmonicMeanStripLabel(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(540 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);

  const n = summary.lengths.length;
  const scale = n ? summary.lengths[n - 1] : 0;
  let expectedMean = null;
  if (n) {
    let normalizedSquares = 0;
    let normalizedSum = 0;
    for (const length of summary.lengths) {
      const normalized = length / scale;
      normalizedSquares += normalized * normalized;
      normalizedSum += normalized;
    }
    expectedMean = (normalizedSquares / normalizedSum) * scale;
  }
  let normalizedArithmeticMean = 0;
  if (n) normalizedArithmeticMean = summary.lengths.reduce((sum, length) => sum + length / scale, 0) / n;
  const valuesReconcile = summary.validLines === n
    && summary.lengths.every((value, index) => Number.isFinite(value) && value > 0
      && (index === 0 || summary.lengths[index - 1] <= value))
    && (n ? close(summary.minKm, summary.lengths[0], scale)
      && close(summary.maxKm, scale, scale)
      && close(summary.contraharmonicMeanKm, expectedMean, scale)
      && summary.contraharmonicMeanKm / scale >= normalizedArithmeticMean
      && summary.contraharmonicMeanKm <= scale
      : summary.minKm === null && summary.maxKm === null && summary.contraharmonicMeanKm === null);
  const labelReconciles = label === (fits(fullLabel) ? fullLabel : compactLabel)
    && (n ? label.includes(`≈${formatKm(summary.contraharmonicMeanKm)} km`) : label.includes('无数据'))
    && (label.includes(`可测${summary.validLines}`) || label.includes(`${summary.validLines}测/`))
    && (label.includes(`不可测${summary.unmeasurableLines}`) || label.includes(`/${summary.unmeasurableLines}不可测/`))
    && (label.includes(`跳点${summary.skippedPoints}`) || label.includes(`/${summary.skippedPoints}跳点`));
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

export function contraharmonicMeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = contraharmonicMeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  const background = lengthPillBg(safeColor);
  return `<g class="map-photo-contraharmonic-mean-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

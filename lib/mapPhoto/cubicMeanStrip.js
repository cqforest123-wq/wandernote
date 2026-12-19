// 线长三次均值条：广义均值 p=3，(Σx³/n)^(1/3)。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const CUBIC_MEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_CUBIC_MEAN_STRIP = 'off';

export function normalizeCubicMeanStrip(id) {
  return CUBIC_MEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_CUBIC_MEAN_STRIP;
}

export function cubicMeanStripSummary(state = {}) {
  return normalizeCubicMeanStrip(state.cubicMeanStrip) === 'on' ? '显示线长三次均值' : '隐藏线长三次均值';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

// 缺失数据记未知；非数值、非有限或非正长度记无效。
export function summarizeCubicMeanLengths(input) {
  const values = Array.isArray(input) ? input : [];
  const lengths = [];
  let unknownLines = 0;
  let invalidLines = 0;
  for (const value of values) {
    if (value === null || value === undefined) unknownLines += 1;
    else if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) invalidLines += 1;
    else lengths.push(value);
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const totalLines = values.length;
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  if (!reconciles || !validLines) {
    return { lengths, validLines, unknownLines, invalidLines, totalLines, cubicMeanKm: null,
      undefinedReason: !reconciles ? '计数不一致' : '无有效线长', reconciles };
  }

  // 先缩放再立方，避免直接计算 x³ 溢出。
  const maxKm = lengths[validLines - 1];
  const scaledCubes = lengths.map((value) => (value / maxKm) ** 3);
  const scaledMeanCube = scaledCubes.reduce((sum, value) => sum + value, 0) / validLines;
  const cubicMeanKm = maxKm * Math.cbrt(scaledMeanCube);
  const arithmeticMeanKm = maxKm * (lengths.reduce((sum, value) => sum + value / maxKm, 0) / validLines);
  const roundoff = Number.EPSILON * 32;
  const inBounds = Number.isFinite(cubicMeanKm)
    && cubicMeanKm + maxKm * roundoff >= arithmeticMeanKm
    && cubicMeanKm <= maxKm + maxKm * roundoff;
  if (!inBounds) {
    return { lengths, validLines, unknownLines, invalidLines, totalLines, cubicMeanKm: null,
      arithmeticMeanKm, maxKm, undefinedReason: '结果超出理论范围', reconciles: false };
  }
  const boundedMean = Math.max(arithmeticMeanKm, Math.min(maxKm, cubicMeanKm));
  return { lengths, validLines, unknownLines, invalidLines, totalLines, cubicMeanKm: boundedMean,
    arithmeticMeanKm, maxKm, undefinedReason: null, reconciles };
}

function formatKm(value) {
  if (!Number.isFinite(value)) return '';
  if (value > 0 && value < 0.01) return value.toExponential(2);
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}测/${summary.unknownLines}未知/${summary.invalidLines}无效`
    : ` · 可测 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条`;
  return Number.isFinite(summary.cubicMeanKm)
    ? `线长三次均值 ${formatKm(summary.cubicMeanKm)} km${counts}`
    : `线长三次均值 无数据（${summary.undefinedReason}）${counts}`;
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const c of label) units += c === ' ' ? 0.3 : (c.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }

function measure(polylines, bbox, width, height, offsetY) {
  const values = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!line || line.points === null || line.points === undefined) { unknownLines += 1; continue; }
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) values.push(measured.total);
    else invalidLines += 1;
  }
  const summary = summarizeCubicMeanLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]);
  return { ...summary, skippedPoints };
}

export function cubicMeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeCubicMeanStrip(state?.cubicMeanStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360; const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = labelFor(summary); const compactLabel = labelFor(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit); const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(760 * unit); const pillRx = round2(pillH / 2);
  const textX = round2(width / 2); const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const maxKm = n ? summary.lengths[n - 1] : 0;
  const normalizedMean = n ? summary.lengths.reduce((sum, value) => sum + value / maxKm, 0) / n : null;
  const normalizedCubeMean = n ? Math.cbrt(summary.lengths.reduce((sum, value) => sum + (value / maxKm) ** 3, 0) / n) : null;
  const expectedArithmetic = n ? normalizedMean * maxKm : null;
  const expectedCubic = n ? normalizedCubeMean * maxKm : null;
  const valuesReconcile = summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && n === summary.validLines && summary.lengths.every((v, i) => Number.isFinite(v) && v > 0 && (!i || summary.lengths[i - 1] <= v))
    && (n ? close(summary.arithmeticMeanKm, expectedArithmetic, maxKm) && close(summary.cubicMeanKm, expectedCubic, maxKm)
      && summary.cubicMeanKm >= summary.arithmeticMeanKm && summary.cubicMeanKm <= maxKm
      : summary.cubicMeanKm === null && summary.undefinedReason === '无有效线长');
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  const geometryReconciles = Number.isFinite(pillY) && pillH === round2(fontSize + 8 * unit)
    && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY === round2(pillY + pillH / 2 + fontSize * 0.35) && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02 && pillX >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  const reconciles = summary.reconciles && valuesReconcile && labelReconciles && geometryReconciles;
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}

export function cubicMeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = cubicMeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-cubic-mean-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(safeColor)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

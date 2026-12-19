// 线长 Kelly 偏度条：K=(P90+P10−2×P50)/(P90−P10)，范围 [-1, 1]。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { percentile } from './quartileStrip';

export const KELLY_SKEWNESS_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_KELLY_SKEWNESS_STRIP = 'off';

export function normalizeKellySkewnessStrip(id) {
  return KELLY_SKEWNESS_STRIP_OPTIONS.some((option) => option.id === id)
    ? id : DEFAULT_KELLY_SKEWNESS_STRIP;
}

export function kellySkewnessStripSummary(state = {}) {
  return normalizeKellySkewnessStrip(state.kellySkewnessStrip) === 'on'
    ? '显示线长 Kelly 偏度' : '隐藏线长 Kelly 偏度';
}

function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 32));
}

// 缺失数据记未知；非数值、非有限或非正长度记无效。
export function summarizeKellySkewnessLengths(input) {
  const values = Array.isArray(input) ? input : [];
  const lengths = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let nonPositiveLines = 0;
  for (const value of values) {
    if (value === null || value === undefined) unknownLines += 1;
    else if (typeof value !== 'number' || !Number.isFinite(value)) invalidLines += 1;
    else if (value <= 0) { invalidLines += 1; nonPositiveLines += 1; }
    else lengths.push(value);
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length;
  const totalLines = values.length;
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  const base = { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines, p10Km: null, p50Km: null, p90Km: null, kelly: null };
  if (!reconciles || validLines < 2) {
    return { ...base, undefinedReason: !reconciles ? '计数不一致' : '有效线长不足以定义 P10/P90', reconciles };
  }

  const p10Km = percentile(lengths, 0.1);
  const p50Km = percentile(lengths, 0.5);
  const p90Km = percentile(lengths, 0.9);
  const spread = p90Km - p10Km;
  if (!(spread > 0)) {
    return { ...base, p10Km, p50Km, p90Km, undefinedReason: 'P90 等于 P10', reconciles };
  }
  const raw = (p90Km + p10Km - 2 * p50Km) / spread;
  const roundoff = Number.EPSILON * 64;
  if (!Number.isFinite(raw) || Math.abs(raw) > 1 + roundoff) {
    return { ...base, p10Km, p50Km, p90Km, undefinedReason: '结果超出理论范围', reconciles: false };
  }
  return { ...base, p10Km, p50Km, p90Km, kelly: Math.max(-1, Math.min(1, raw)), undefinedReason: null, reconciles };
}

function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  if (Math.abs(value) < 0.001) return `${value > 0 ? '+' : ''}${value.toExponential(2)}`;
  return `${value > 0 ? '+' : ''}${value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
}
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}/${summary.unknownLines}/${summary.invalidLines}/${summary.nonPositiveLines}测/未知/无效/非正`
    : ` · 可测 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条（非正 ${summary.nonPositiveLines} 条）`;
  return Number.isFinite(summary.kelly)
    ? `${compact ? 'Kelly K' : '线长 Kelly 偏度 K'}=${format(summary.kelly)}${counts}`
    : `${compact ? 'Kelly 无数据' : '线长 Kelly 偏度 无数据'}（${compact ? (summary.validLines < 2 ? '样本不足' : summary.undefinedReason) : summary.undefinedReason}）${counts}`;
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
  const values = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!line || line.points === null || line.points === undefined) {
      unknownLines += 1;
      continue;
    }
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) values.push(measured.total);
    else invalidLines += 1;
  }
  const summary = summarizeKellySkewnessLengths([
    ...values,
    ...Array(unknownLines).fill(null),
    ...Array(invalidLines).fill(0),
  ]);
  return { ...summary, skippedPoints };
}

export function kellySkewnessStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeKellySkewnessStrip(state?.kellySkewnessStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = labelFor(summary);
  const compactLabel = labelFor(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2);
  // cubicMeanStrip occupies 760u; continue the existing 22u strip spacing.
  const pillY = state.stripY ?? round2(782 * unit);
  const pillRx = round2(pillH / 2);
  const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const n = summary.lengths.length;
  const expectedP10 = n ? percentile(summary.lengths, 0.1) : null;
  const expectedP50 = n ? percentile(summary.lengths, 0.5) : null;
  const expectedP90 = n ? percentile(summary.lengths, 0.9) : null;
  const spread = n ? expectedP90 - expectedP10 : 0;
  const expectedK = spread > 0 ? Math.max(-1, Math.min(1, (expectedP90 + expectedP10 - 2 * expectedP50) / spread)) : null;
  const scale = n ? summary.lengths[n - 1] : 0;
  const valuesReconcile = summary.reconciles
    && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && n === summary.validLines
    && summary.lengths.every((value, index) => Number.isFinite(value) && value > 0 && (!index || summary.lengths[index - 1] <= value))
    && (n < 2 ? summary.kelly === null && Boolean(summary.undefinedReason)
      : close(summary.p10Km, expectedP10, scale) && close(summary.p50Km, expectedP50, scale)
        && close(summary.p90Km, expectedP90, scale)
        && (spread === 0 ? summary.kelly === null && summary.undefinedReason === 'P90 等于 P10'
          : Number.isFinite(summary.kelly) && close(summary.kelly, expectedK, 1) && Math.abs(summary.kelly) <= 1));
  const geometryReconciles = Number.isFinite(pillY)
    && pillW === round2(textUnits(label) * fontSize + 16 * unit)
    && pillH === round2(fontSize + 8 * unit) && pillRx === round2(pillH / 2)
    && textX === round2(width / 2) && textY === round2(pillY + pillH / 2 + fontSize * 0.35)
    && textY >= pillY && textY <= pillY + pillH
    && Math.abs(pillX * 2 + pillW - width) <= 0.02
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const expectedLabel = fits(fullLabel) ? fullLabel : compactLabel;
  const labelReconciles = label === expectedLabel && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  if (!valuesReconcile || !geometryReconciles || !labelReconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles: true };
}

export function kellySkewnessStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = kellySkewnessStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-kelly-skewness-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(safeColor)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

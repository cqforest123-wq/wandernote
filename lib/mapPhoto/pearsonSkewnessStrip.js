// 线长 Pearson 第二偏度条：S=3×(均值−中位数)/总体标准差。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const PEARSON_SKEWNESS_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_PEARSON_SKEWNESS_STRIP = 'off';

export function normalizePearsonSkewnessStrip(id) {
  return PEARSON_SKEWNESS_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_PEARSON_SKEWNESS_STRIP;
}

export function pearsonSkewnessStripSummary(state = {}) {
  return normalizePearsonSkewnessStrip(state.pearsonSkewnessStrip) === 'on' ? '显示线长 Pearson 第二偏度' : '隐藏线长 Pearson 第二偏度';
}

// 缺失值单列为未知；其余非正数、非数值或非有限值列为无效。
export function summarizePearsonSkewnessLengths(input) {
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
  const reconciles = validLines + unknownLines + invalidLines === values.length;
  if (!reconciles || validLines < 2) {
    return { lengths, validLines, unknownLines, invalidLines, totalLines: values.length, meanKm: null, medianKm: null, sigmaKm: null, pearson: null, undefinedReason: !reconciles ? '计数不一致' : '有效线长不足', reconciles };
  }

  // 所有计算先缩放到最大线长，减少平方和溢出的风险。
  const maxKm = lengths[validLines - 1];
  const scaled = lengths.map((value) => value / maxKm);
  const meanScaled = scaled.reduce((sum, value) => sum + value, 0) / validLines;
  const middle = validLines >> 1;
  const medianScaled = validLines % 2 ? scaled[middle] : (scaled[middle - 1] + scaled[middle]) / 2;
  const varianceScaled = scaled.reduce((sum, value) => sum + (value - meanScaled) ** 2, 0) / validLines;
  const sigmaScaled = Math.sqrt(varianceScaled);
  const meanKm = meanScaled * maxKm;
  const medianKm = medianScaled * maxKm;
  const sigmaKm = sigmaScaled * maxKm;
  if (!(sigmaScaled > 0) || !Number.isFinite(sigmaScaled)) {
    return { lengths, validLines, unknownLines, invalidLines, totalLines: values.length, meanKm, medianKm, sigmaKm: 0, pearson: null, undefinedReason: '总体标准差为 0', reconciles };
  }
  const raw = 3 * (meanScaled - medianScaled) / sigmaScaled;
  // Pearson 第二偏度满足 |S|≤3；只吸收浮点舍入产生的极小越界。
  const roundoff = Number.EPSILON * 64;
  if (!Number.isFinite(raw) || Math.abs(raw) > 3 + roundoff) {
    return { lengths, validLines, unknownLines, invalidLines, totalLines: values.length, meanKm, medianKm, sigmaKm, pearson: null, undefinedReason: '结果超出理论范围', reconciles: false };
  }
  const pearson = Math.max(-3, Math.min(3, raw));
  return { lengths, validLines, unknownLines, invalidLines, totalLines: values.length, meanKm, medianKm, sigmaKm, pearson, undefinedReason: null, reconciles };
}

function format(value) { return Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}` : ''; }
function labelFor(summary, compact = false) {
  const counts = compact
    ? ` · ${summary.validLines}测/${summary.unknownLines}未知/${summary.invalidLines}无效`
    : ` · 可测 ${summary.validLines} 条 · 未知 ${summary.unknownLines} 条 · 无效 ${summary.invalidLines} 条`;
  return Number.isFinite(summary.pearson)
    ? `线长 Pearson 第二偏度 S=${format(summary.pearson)}${counts}`
    : `线长 Pearson 第二偏度 无数据（${summary.undefinedReason}）${counts}`;
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { let units = 0; for (const c of label) units += c === ' ' ? 0.3 : (c.codePointAt(0) > 0x2e7f ? 1 : 0.55); return units; }
function validBbox(bbox) { return Array.isArray(bbox) && bbox.length === 4 && bbox.every((v) => Number.isFinite(Number(v))) && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1]) && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90 && Number(bbox[2]) - Number(bbox[0]) <= 180; }

function measure(polylines, bbox, width, height, offsetY) {
  const values = [];
  let skippedPoints = 0;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    values.push(Number.isFinite(measured.total) && measured.total > 0 ? measured.total : 0);
  }
  const summary = summarizePearsonSkewnessLengths(values);
  return { ...summary, skippedPoints, reconciles: summary.reconciles && summary.totalLines === values.length };
}

export function pearsonSkewnessStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizePearsonSkewnessStrip(state?.pearsonSkewnessStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const summary = measure(polylines, bbox, width, height, offsetY);
  const unit = width / 360; const fontSize = round2(Math.max(8, 10 * unit));
  const fullLabel = labelFor(summary); const compactLabel = labelFor(summary, true);
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(fullLabel) ? fullLabel : compactLabel;
  const pillW = round2(textUnits(label) * fontSize + 16 * unit); const pillH = round2(fontSize + 8 * unit);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(672 * unit); const pillRx = round2(pillH / 2);
  const textX = round2(width / 2); const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const valuesReconcile = summary.reconciles && summary.validLines + summary.unknownLines + summary.invalidLines === summary.totalLines
    && summary.lengths.every((v, i) => Number.isFinite(v) && v > 0 && (!i || summary.lengths[i - 1] <= v))
    && (Number.isFinite(summary.pearson) ? Math.abs(summary.pearson) <= 3 && summary.sigmaKm > 0
      : summary.pearson === null && Boolean(summary.undefinedReason));
  const geometryReconciles = pillW === round2(textUnits(label) * fontSize + 16 * unit) && pillH === round2(fontSize + 8 * unit)
    && Number.isFinite(pillY) && pillRx === round2(pillH / 2) && textX === round2(width / 2)
    && textY >= pillY && textY <= pillY + pillH && Math.abs(pillX * 2 + pillW - width) <= 0.02
    && pillX >= 0 && pillX + pillW <= width && pillY >= 0 && pillY + pillH <= height;
  const reconciles = valuesReconcile && geometryReconciles && label.includes(String(summary.validLines))
    && label.includes(String(summary.unknownLines)) && label.includes(String(summary.invalidLines));
  if (!reconciles) return null;
  return { ...summary, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}

export function pearsonSkewnessStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = pearsonSkewnessStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-pearson-skewness-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(safeColor)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safeColor}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

// 线长四分位均值（IQM）：排序后两端各修剪 floor(n/4) 条，再取平均。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const INTERQUARTILE_MEAN_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_INTERQUARTILE_MEAN_STRIP = 'off';

export function normalizeInterquartileMeanStrip(id) {
  return INTERQUARTILE_MEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_INTERQUARTILE_MEAN_STRIP;
}
export function interquartileMeanStripSummary(state = {}) {
  return normalizeInterquartileMeanStrip(state.interquartileMeanStrip) === 'on' ? '显示线长四分位均值（IQM）' : '隐藏线长四分位均值（IQM）';
}

function validBbox(b) {
  return Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(Number(v)))
    && Number(b[2]) > Number(b[0]) && Number(b[3]) > Number(b[1])
    && Math.abs(Number(b[1])) < 90 && Math.abs(Number(b[3])) < 90 && Number(b[2]) - Number(b[0]) <= 180;
}
function close(a, b, scale) {
  return a === b || (Number.isFinite(a) && Number.isFinite(b)
    && Math.abs(a - b) <= Math.max(Number.MIN_VALUE, Math.abs(scale) * Number.EPSILON * 16));
}
function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value > 0 && value < 0.01) return value.toExponential(2);
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}
function textUnits(label) { return [...label].reduce((n, c) => n + (c === ' ' ? 0.3 : (c.codePointAt(0) > 0x2e7f ? 1 : 0.55)), 0); }
function labelFor(s, compact = false) {
  if (compact) {
    if (s.iqmKm === null) return `IQM无数据（${s.validLines < 4 ? '样本不足' : '无有效结果'}）·有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}`;
    return `线长IQM≈${format(s.iqmKm)}km · 修剪${s.trimmedEachSide}×2 · 有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}`;
  }
  const counts = ` · 有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}`;
  if (s.iqmKm === null) return `线长 IQM 无数据（${s.reason}）${counts}`;
  return `线长 IQM≈${format(s.iqmKm)}km/条（修剪${s.trimmedEachSide}×2）${counts}`;
}

// 逐条测量；缺少点串计未知，存在但不可测或长度非正计无效，三类与总数对账。
export function measureInterquartileMeanStrip(lines, bbox, width, height, offsetY = 0) {
  const all = Array.isArray(lines) ? lines : [];
  const lengths = [];
  let unknownLines = 0; let invalidLines = 0; let skippedPoints = 0;
  for (const line of all) {
    if (line?.points === null || line?.points === undefined || line.points === '') { unknownLines += 1; continue; }
    if (typeof line.points !== 'string') { invalidLines += 1; continue; }
    if (!line.points.trim()) { unknownLines += 1; continue; }
    const result = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += result.skippedPoints;
    if (Number.isFinite(result.total) && result.total > 0) lengths.push(result.total);
    else invalidLines += 1;
  }
  lengths.sort((a, b) => a - b);
  const validLines = lengths.length; const totalLines = all.length;
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  const trimmedEachSide = Math.floor(validLines / 4);
  const retainedLengths = lengths.slice(trimmedEachSide, validLines - trimmedEachSide);
  if (!reconciles || validLines < 4) return { lengths, validLines, unknownLines, invalidLines, totalLines, skippedPoints, trimmedEachSide, retainedLines: 0, iqmKm: null, reason: !reconciles ? '计数不一致' : '有效样本少于4条，按定义不修剪时不报告 IQM', reconciles };
  // 归一化后增量求平均，避免直接求和溢出；再还原实际单位。
  const scale = retainedLengths[retainedLengths.length - 1];
  const normalizedMean = retainedLengths.reduce((mean, value, index) => mean + (value / scale - mean) / (index + 1), 0);
  const iqmKm = scale * normalizedMean;
  return { lengths, validLines, unknownLines, invalidLines, totalLines, skippedPoints, trimmedEachSide,
    retainedLines: retainedLengths.length, scale, scaledMean: normalizedMean,
    iqmKm: Number.isFinite(iqmKm) && iqmKm > 0 ? iqmKm : null,
    reason: Number.isFinite(iqmKm) && iqmKm > 0 ? null : '平均结果非有限正数', reconciles };
}

export function interquartileMeanStripLayout(state = {}, lines, bbox, widthValue, heightValue, offsetY = 0) {
  if (normalizeInterquartileMeanStrip(state?.interquartileMeanStrip) !== 'on') return null;
  const width = Number(widthValue); const height = Number(heightValue);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const s = measureInterquartileMeanStrip(lines, bbox, width, height, offsetY);
  const u = width / 360; const fontSize = Math.round(Math.max(8, 10 * u) * 100) / 100;
  const fits = (candidate) => textUnits(candidate) * fontSize + 16 * u <= width - 16 * u;
  const label = fits(labelFor(s)) ? labelFor(s) : labelFor(s, true);
  const pillW = Math.round((textUnits(label) * fontSize + 16 * u) * 100) / 100;
  const pillH = Math.round((fontSize + 8 * u) * 100) / 100; const pillX = Math.round(((width - pillW) / 2) * 100) / 100;
  const pillY = state.stripY ?? Math.round(738 * u * 100) / 100; const pillRx = Math.round(pillH / 2 * 100) / 100;
  const textX = Math.round(width / 2 * 100) / 100; const textY = Math.round((pillY + pillH / 2 + fontSize * 0.35) * 100) / 100;
  const n = s.validLines; const each = Math.floor(n / 4); const retained = s.lengths.slice(each, n - each);
  let expected = null;
  if (n >= 4 && retained.length) { const scale = retained[retained.length - 1]; expected = scale * retained.reduce((m, v, i) => m + (v / scale - m) / (i + 1), 0); }
  const valueOk = n < 4 ? s.iqmKm === null && Boolean(s.reason) && s.retainedLines === 0
    : s.retainedLines === retained.length && close(s.iqmKm, expected, s.scale) && s.iqmKm > 0;
  const geometryOk = pillW <= width - 16 * u && pillX >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  const reconciles = s.reconciles && valueOk && geometryOk && s.lengths.every((v, i) => v > 0 && Number.isFinite(v) && (!i || s.lengths[i - 1] <= v))
    && label.includes(`有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}`);
  if (!reconciles) return null;
  return { ...s, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function interquartileMeanStripSvg(state, lines, bbox, width, height, color, offsetY = 0) {
  const layout = interquartileMeanStripLayout(state, lines, bbox, width, height, offsetY);
  if (!layout) return '';
  const safe = /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#FFFFFF';
  return `<g class="map-photo-interquartile-mean-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${lengthPillBg(safe)}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safe}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

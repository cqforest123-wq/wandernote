// 线长 Heronian 平均：H=(算术平均+几何平均+sqrt(算术平均×几何平均))/3。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const HERONIAN_MEAN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' },
];
export const DEFAULT_HERONIAN_MEAN_STRIP = 'off';
export function normalizeHeronianMeanStrip(id) {
  return HERONIAN_MEAN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_HERONIAN_MEAN_STRIP;
}
export function heronianMeanStripSummary(state = {}) {
  return normalizeHeronianMeanStrip(state.heronianMeanStrip) === 'on' ? '显示线长 Heronian 平均' : '隐藏线长 Heronian 平均';
}

export function summarizeHeronianMeanLengths(input) {
  const values = Array.isArray(input) ? input : [];
  const lengths = [];
  let unknownLines = 0; let invalidLines = 0; let nonPositiveLines = 0;
  for (const value of values) {
    if (value === null || value === undefined) unknownLines += 1;
    else if (typeof value !== 'number' || !Number.isFinite(value)) invalidLines += 1;
    else if (value <= 0) { invalidLines += 1; nonPositiveLines += 1; }
    else lengths.push(value);
  }
  const validLines = lengths.length; const totalLines = values.length;
  const reconciles = validLines + unknownLines + invalidLines === totalLines;
  const base = { lengths, validLines, unknownLines, invalidLines, nonPositiveLines, totalLines,
    arithmeticMeanKm: null, geometricMeanKm: null, heronianMeanKm: null };
  if (!reconciles || validLines === 0) return { ...base, undefinedReason: !reconciles ? '计数不一致' : '没有有效正线长', reconciles };
  let scale = 0;
  for (const value of lengths) if (value > scale) scale = value;
  let sum = 0; let logSum = 0;
  for (const value of lengths) { sum += value / scale; logSum += Math.log(value) - Math.log(scale); }
  const arithmetic = sum / validLines;
  const geometric = Math.exp(logSum / validLines);
  const heronian = (arithmetic + geometric + Math.sqrt(arithmetic * geometric)) / 3;
  const arithmeticMeanKm = arithmetic * scale; const geometricMeanKm = geometric * scale; const heronianMeanKm = heronian * scale;
  if (![arithmeticMeanKm, geometricMeanKm, heronianMeanKm].every(Number.isFinite)) {
    return { ...base, undefinedReason: '结果超出数值范围', reconciles };
  }
  return { ...base, arithmeticMeanKm, geometricMeanKm, heronianMeanKm, undefinedReason: null, reconciles };
}

function format(value) {
  if (!Number.isFinite(value)) return '无数据';
  if (value === 0) return '0';
  if (Math.abs(value) < 0.001) return value.toExponential(2);
  return value >= 100 ? String(Math.round(value)) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}
function labelFor(s, compact = false) {
  const counts = compact ? ` · ${s.validLines}/${s.unknownLines}/${s.invalidLines}/${s.nonPositiveLines}测/未知/无效/非正`
    : ` · 可测 ${s.validLines} 条 · 未知 ${s.unknownLines} 条 · 无效 ${s.invalidLines} 条（非正 ${s.nonPositiveLines} 条）`;
  return Number.isFinite(s.heronianMeanKm)
    ? `${compact ? 'Heronian H' : '线长 Heronian 平均 H'}≈${format(s.heronianMeanKm)} km${counts}`
    : `${compact ? 'Heronian 无数据' : '线长 Heronian 平均 无数据'}（${s.undefinedReason}）${counts}`;
}
const round2 = (x) => Math.round(x * 100) / 100;
function textUnits(label) { let n = 0; for (const c of label) n += c === ' ' ? 0.3 : (c.codePointAt(0) > 0x2e7f ? 1 : 0.55); return n; }
function validBbox(b) { return Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1] && Math.abs(b[1]) < 90 && Math.abs(b[3]) < 90 && b[2] - b[0] <= 180; }
function measure(lines, bbox, width, height, offsetY) {
  const values = []; let unknownLines = 0; let invalidLines = 0; let skippedPoints = 0;
  for (const line of Array.isArray(lines) ? lines : []) {
    if (!line || line.points == null) { unknownLines += 1; continue; }
    const measured = measureLineLengths([line], bbox, width, height, offsetY); skippedPoints += measured.skippedPoints;
    if (Number.isFinite(measured.total) && measured.total > 0) values.push(measured.total); else invalidLines += 1;
  }
  return { ...summarizeHeronianMeanLengths([...values, ...Array(unknownLines).fill(null), ...Array(invalidLines).fill(0)]), skippedPoints };
}
export function heronianMeanStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeHeronianMeanStrip(state?.heronianMeanStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const s = measure(polylines, bbox, width, height, offsetY); const unit = width / 360;
  const fontSize = round2(Math.max(8, 10 * unit)); const full = labelFor(s); const compact = labelFor(s, true);
  const fits = (x) => textUnits(x) * fontSize + 16 * unit <= width - 16 * unit;
  const label = fits(full) ? full : compact; const pillW = round2(textUnits(label) * fontSize + 16 * unit);
  const pillH = round2(fontSize + 8 * unit); const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(804 * unit); const pillRx = round2(pillH / 2); const textX = round2(width / 2);
  const textY = round2(pillY + pillH / 2 + fontSize * 0.35);
  const reconciles = s.reconciles && s.validLines + s.unknownLines + s.invalidLines === s.totalLines
    && s.lengths.length === s.validLines && s.lengths.every((x) => Number.isFinite(x) && x > 0)
    && (s.validLines ? Number.isFinite(s.heronianMeanKm) && s.heronianMeanKm >= s.geometricMeanKm && s.heronianMeanKm <= s.arithmeticMeanKm
      : s.heronianMeanKm === null && Boolean(s.undefinedReason))
    && pillW <= width - 16 * unit && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height
    && textY >= pillY && textY <= pillY + pillH && label.includes(String(s.unknownLines)) && label.includes(String(s.invalidLines));
  if (!reconciles) return null;
  return { ...s, label, fontSize, pillX, pillY, pillW, pillH, pillRx, textX, textY, bgOpacity: 0.72, labelOpacity: 1, reconciles };
}
export function heronianMeanStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const l = heronianMeanStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY); if (!l) return '';
  const color = /^#[0-9a-f]{3,8}$/i.test(String(textColor || '')) ? textColor : '#FFFFFF';
  return `<g class="map-photo-heronian-mean-strip"><rect x="${l.pillX}" y="${l.pillY}" width="${l.pillW}" height="${l.pillH}" rx="${l.pillRx}" fill="${lengthPillBg(color)}" fill-opacity="${l.bgOpacity}"/><text x="${l.textX}" y="${l.textY}" fill="${color}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" text-anchor="middle">${l.label}</text></g>`;
}

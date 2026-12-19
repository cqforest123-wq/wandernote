// Hodges–Lehmann pseudo-median of visible simplified line lengths.
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const HODGES_LEHMANN_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_HODGES_LEHMANN_STRIP = 'off';
export const MAX_HODGES_LEHMANN_PAIRS = 250000;
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];

export function normalizeHodgesLehmannStrip(id) {
  return HODGES_LEHMANN_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_HODGES_LEHMANN_STRIP;
}

export function hodgesLehmannStripSummary(state = {}) {
  return normalizeHodgesLehmannStrip(state.hodgesLehmannStrip) === 'on' ? '显示线长 Hodges–Lehmann 伪中位数' : '隐藏线长 Hodges–Lehmann 伪中位数';
}

function validPoints(line) {
  if (typeof line?.points !== 'string') return 0;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  return line.points.trim().split(/\s+/).filter(Boolean).filter((pair) => {
    const parts = pair.split(',');
    return parts.length === 2 && parts.every((part) => numeric.test(part) && Number.isFinite(Number(part)));
  }).length;
}

function median(sorted) {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : sorted[mid - 1] / 2 + sorted[mid] / 2;
}
function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  return value < 1e-6 ? value.toExponential(1) : value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
export function hodgesLehmannStripLabel(s = {}) {
  const count = ` · 有效${s.validLines ?? 0} 未知${s.unknownLines ?? 0} 无效${s.invalidLines ?? 0}/非正${s.nonpositiveLines ?? 0}`;
  const pairs = ` · 配对${s.pairCount ?? 0}${s.truncated ? `截断≤${s.maxPairs}` : ''}`;
  if (!Number.isFinite(s.pseudoMedianKm)) return `HL无数据${s.reason ? `（${s.reason}）` : ''}${count}${pairs}`;
  return `HL≈${format(s.pseudoMedianKm)}km/条${count}${pairs}`;
}
function validBbox(b) {
  return Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(Number(v)))
    && Number(b[2]) > Number(b[0]) && Number(b[3]) > Number(b[1])
    && Math.abs(Number(b[1])) < 90 && Math.abs(Number(b[3])) < 90 && Number(b[2]) - Number(b[0]) <= 180;
}
export function measureHodgesLehmannStrip(lines, bbox, width, height, offsetY = 0) {
  const all = Array.isArray(lines) ? lines : [];
  const lengths = [];
  let unknownLines = 0; let invalidLines = 0; let nonpositiveLines = 0; let skippedPoints = 0;
  for (const line of all) {
    if (typeof line?.points !== 'string' || !line.points.trim()) { unknownLines += 1; continue; }
    const pointCount = validPoints(line);
    skippedPoints += line.points.trim().split(/\s+/).filter(Boolean).length - pointCount;
    if (pointCount < 2) { invalidLines += 1; continue; }
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const km = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (!(Number.isFinite(km) && km > 0)) { nonpositiveLines += 1; invalidLines += 1; continue; }
    lengths.push(km);
  }
  const validLines = lengths.length;
  const base = { lengths, validLines, unknownLines, invalidLines, nonpositiveLines, skippedPoints, totalLines: all.length,
    reconciles: validLines + unknownLines + invalidLines === all.length };
  if (!validLines) return { ...base, pseudoMedianKm: null, pairCount: 0, totalPairs: 0, truncated: false, maxPairs: MAX_HODGES_LEHMANN_PAIRS, reason: '无正长度有效线' };
  const totalPairs = validLines * (validLines + 1) / 2;
  const pairCount = Math.min(totalPairs, MAX_HODGES_LEHMANN_PAIRS);
  const scale = lengths.reduce((maximum, value) => Math.max(maximum, value), 0);
  const scaled = lengths.map((value) => value / scale);
  const averages = [];
  outer: for (let i = 0; i < scaled.length; i += 1) {
    for (let j = i; j < scaled.length; j += 1) {
      averages.push(scaled[i] / 2 + scaled[j] / 2);
      if (averages.length >= pairCount) break outer;
    }
  }
  averages.sort((a, b) => a - b);
  const scaledPseudoMedian = median(averages);
  const pseudoMedianKm = scale * scaledPseudoMedian;
  return { ...base, pseudoMedianKm: Number.isFinite(pseudoMedianKm) && pseudoMedianKm > 0 ? pseudoMedianKm : null,
    pairCount, totalPairs, truncated: pairCount < totalPairs, maxPairs: MAX_HODGES_LEHMANN_PAIRS,
    scale, scaledPseudoMedian, reason: null };
}
function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) { return [...label].reduce((n, c) => n + (c === ' ' ? .3 : (c.codePointAt(0) > 0x2e7f ? 1 : .55)), 0); }
export function hodgesLehmannStripLayout(state = {}, lines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeHodgesLehmannStrip(state?.hodgesLehmannStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const s = measureHodgesLehmannStrip(lines, bbox, width, height, offsetY);
  const label = hodgesLehmannStripLabel(s); const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u)); const pillW = round2(textUnits(label) * fontSize + 16 * u);
  const pillH = round2(fontSize + 8 * u); const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(716 * u);
  const inside = pillW <= width - 16 * u && pillX >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  const valueValid = s.validLines === 0
    ? s.pseudoMedianKm === null && Boolean(s.reason)
    : Number.isFinite(s.pseudoMedianKm) && s.pseudoMedianKm > 0
      && s.pairCount === Math.min(s.totalPairs, s.maxPairs)
      && Math.abs(s.pseudoMedianKm / s.scale - s.scaledPseudoMedian) <= 1e-12;
  const reconciles = s.reconciles && valueValid && label.includes(`有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}/非正${s.nonpositiveLines}`);
  if (!inside || !reconciles) return null;
  return { ...s, label, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * .35), bgOpacity: .55, labelOpacity: 1, reconciles };
}
export function hodgesLehmannStripSvg(state, lines, bbox, width, height, color, offsetY = 0) {
  const layout = hodgesLehmannStripLayout(state, lines, bbox, width, height, offsetY);
  if (!layout) return '';
  const safe = /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#FFFFFF';
  const bg = lengthPillBg(safe);
  return `<g class="map-photo-hodges-lehmann-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safe}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

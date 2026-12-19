// 线长 Atkinson 不均等指数（epsilon=1），按当前可见简化折线估算。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const ATKINSON_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_ATKINSON_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];

export function normalizeAtkinsonStrip(id) {
  return ATKINSON_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_ATKINSON_STRIP;
}

export function atkinsonStripSummary(state = {}) {
  return normalizeAtkinsonStrip(state.atkinsonStrip) === 'on' ? '显示线长 Atkinson' : '隐藏线长 Atkinson';
}

function validPoints(line) {
  if (typeof line?.points !== 'string') return 0;
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  return line.points.trim().split(/\s+/).filter(Boolean).filter((pair) => {
    const parts = pair.split(',');
    return parts.length === 2 && parts.every((part) => numeric.test(part) && Number.isFinite(Number(part)));
  }).length;
}

function format(value) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  return value < 1e-6 ? value.toExponential(1) : value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

export function atkinsonStripLabel(s = {}) {
  const counts = ` · 有效${s.validLines ?? 0} 未知${s.unknownLines ?? 0} 无效${s.invalidLines ?? 0}/非正${s.nonpositiveLines ?? 0}`;
  if (!Number.isFinite(s.atkinson)) return `线长 Atkinson 无数据${s.reason ? `（${s.reason}）` : ''}${counts}`;
  return `线长 Atkinson=${format(s.atkinson)}${counts}`;
}

function validBbox(b) {
  return Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(Number(v)))
    && Number(b[2]) > Number(b[0]) && Number(b[3]) > Number(b[1])
    && Math.abs(Number(b[1])) < 90 && Math.abs(Number(b[3])) < 90
    && Number(b[2]) - Number(b[0]) <= 180;
}

function measure(lines, bbox, width, height, offsetY) {
  const all = Array.isArray(lines) ? lines : [];
  const lengths = [];
  let unknownLines = 0;
  let invalidLines = 0;
  let nonpositiveLines = 0;
  let skippedPoints = 0;

  for (const line of all) {
    if (typeof line?.points !== 'string' || !line.points.trim()) {
      unknownLines += 1;
      continue;
    }
    const pointCount = validPoints(line);
    const tokens = line.points.trim().split(/\s+/).filter(Boolean);
    skippedPoints += tokens.length - pointCount;
    if (pointCount < 2) {
      invalidLines += 1;
      continue;
    }

    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    skippedPoints += measured.skippedPoints;
    const km = KINDS.reduce((sum, kind) => sum + measured[kind], 0);
    if (!(Number.isFinite(km) && km > 0)) {
      nonpositiveLines += 1;
      invalidLines += 1;
      continue;
    }
    lengths.push(km);
  }

  const validLines = lengths.length;
  const base = {
    lengths, validLines, unknownLines, invalidLines, nonpositiveLines, skippedPoints,
    totalLines: all.length,
    reconciles: validLines + unknownLines + invalidLines === all.length,
  };
  if (validLines < 2) {
    return { ...base, atkinson: null, reason: validLines === 0 ? '无正长度有效线' : '有效样本少于 2 条' };
  }

  const scale = Math.max(...lengths);
  const scaled = lengths.map((value) => value / scale);
  const arithmeticMean = scaled.reduce((sum, value) => sum + value, 0) / validLines;
  const logScale = Math.log(scale);
  const geometricMean = Math.exp(lengths.reduce((sum, value) => sum + (Math.log(value) - logScale), 0) / validLines);
  let atkinson = 1 - geometricMean / arithmeticMean;
  if (atkinson < 0 && atkinson >= -1e-12) atkinson = 0;
  if (atkinson >= 1 && atkinson <= 1 + 1e-12) atkinson = 1 - 1e-12;
  return { ...base, atkinson, arithmeticMean, geometricMean, scaled, scale, reason: null };
}

function round2(value) { return Math.round(value * 100) / 100; }
function textUnits(label) {
  return [...label].reduce((n, c) => n + (c === ' ' ? .3 : (c.codePointAt(0) > 0x2e7f ? 1 : .55)), 0);
}

export function atkinsonStripLayout(state = {}, lines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeAtkinsonStrip(state?.atkinsonStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;

  const s = measure(lines, bbox, width, height, offsetY);
  const label = atkinsonStripLabel(s);
  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  const pillW = round2(textUnits(label) * fontSize + 16 * u);
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(694 * u);
  const inside = pillW <= width - 16 * u && pillX >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  const valueValid = s.validLines < 2
    ? s.atkinson === null && Boolean(s.reason)
    : Number.isFinite(s.atkinson) && s.atkinson >= 0 && s.atkinson < 1
      && Math.abs(s.atkinson - (1 - s.geometricMean / s.arithmeticMean)) <= 1e-12;
  const reconciles = s.reconciles && valueValid
    && label.includes(`有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}/非正${s.nonpositiveLines}`);
  if (!inside || !reconciles) return null;

  return {
    ...s, label, fontSize, pillX, pillY, pillW, pillH,
    pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * .35),
    bgOpacity: .55, labelOpacity: 1, reconciles,
  };
}

export function atkinsonStripSvg(state, lines, bbox, width, height, color, offsetY = 0) {
  const layout = atkinsonStripLayout(state, lines, bbox, width, height, offsetY);
  if (!layout) return '';
  const safe = /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#FFFFFF';
  const bg = lengthPillBg(safe);
  return `<g class="map-photo-atkinson-strip"><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${bg}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${safe}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" text-anchor="middle">${layout.label}</text></g>`;
}

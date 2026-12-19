// 线长 Theil T 不均等指数：按当前可见简化折线估算，只作图面构成参照。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const THEIL_STRIP_OPTIONS = [{ id: 'off', labelCn: '隐藏' }, { id: 'on', labelCn: '显示' }];
export const DEFAULT_THEIL_STRIP = 'off';
const KINDS = ['major', 'minor', 'coast', 'contour', 'other'];
export function normalizeTheilStrip(id) { return THEIL_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_THEIL_STRIP; }
export function theilStripSummary(state = {}) { return normalizeTheilStrip(state.theilStrip) === 'on' ? '显示线长 Theil T' : '隐藏线长 Theil T'; }
const validPoints = (line) => typeof line?.points === 'string' ? line.points.trim().split(/\s+/).filter(Boolean).filter((pair) => {
  const parts = pair.split(','); return parts.length === 2 && parts.every((part) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(part) && Number.isFinite(Number(part)));
}).length : 0;
function format(value) { if (!Number.isFinite(value)) return ''; if (value === 0) return '0'; return value < 1e-6 ? value.toExponential(1) : value.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); }
export function theilStripLabel(s = {}) {
  const counts = ` · 有效${s.validLines ?? 0} 未知${s.unknownLines ?? 0} 无效${s.invalidLines ?? 0}/非正${s.nonpositiveLines ?? 0}`;
  if (!Number.isFinite(s.theilT)) return `线长 Theil T 无数据${s.reason ? `（${s.reason}）` : ''}${counts}`;
  return `线长 Theil T=${format(s.theilT)}${counts}`;
}
function validBbox(b) { return Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(Number(v))) && Number(b[2]) > Number(b[0]) && Number(b[3]) > Number(b[1]) && Math.abs(Number(b[1])) < 90 && Math.abs(Number(b[3])) < 90 && Number(b[2]) - Number(b[0]) <= 180; }
function measure(lines, bbox, width, height, offsetY) {
  const all = Array.isArray(lines) ? lines : []; const lengths = []; let unknownLines = 0; let invalidLines = 0; let nonpositiveLines = 0; let skippedPoints = 0;
  for (const line of all) {
    if (typeof line?.points !== 'string' || !line.points.trim()) { unknownLines += 1; continue; }
    const pointCount = validPoints(line); const tokens = line.points.trim().split(/\s+/).filter(Boolean);
    skippedPoints += tokens.length - pointCount;
    if (pointCount < 2) { invalidLines += 1; continue; }
    const m = measureLineLengths([line], bbox, width, height, offsetY); skippedPoints += m.skippedPoints;
    const km = KINDS.reduce((sum, kind) => sum + m[kind], 0);
    if (!(Number.isFinite(km) && km > 0)) { nonpositiveLines += 1; invalidLines += 1; continue; }
    lengths.push(km);
  }
  const validLines = lengths.length; const base = { lengths, validLines, unknownLines, invalidLines, nonpositiveLines, skippedPoints, totalLines: all.length,
    reconciles: validLines + unknownLines + invalidLines === all.length };
  if (validLines < 2) return { ...base, theilT: null, reason: validLines === 0 ? '无正长度有效线' : '有效样本少于 2 条' };
  const scale = Math.max(...lengths); const scaled = lengths.map((v) => v / scale); const mean = scaled.reduce((a, b) => a + b, 0) / validLines;
  const theilT = scaled.reduce((sum, v) => { const p = v / (mean * validLines); return sum + p * Math.log(v / mean); }, 0);
  return { ...base, theilT: theilT < 0 && theilT > -1e-12 ? 0 : theilT, scaledMean: mean, scale, reason: null };
}
function round2(v) { return Math.round(v * 100) / 100; }
function textUnits(label) { return [...label].reduce((n, c) => n + (c === ' ' ? .3 : (c.codePointAt(0) > 0x2e7f ? 1 : .55)), 0); }
export function theilStripLayout(state = {}, lines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeTheilStrip(state?.theilStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140 || !validBbox(bbox)) return null;
  const s = measure(lines, bbox, width, height, offsetY); const label = theilStripLabel(s); const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u)); const pillW = round2(textUnits(label) * fontSize + 16 * u); const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2); const pillY = state.stripY ?? round2(430 * u);
  const inside = pillW <= width - 16 * u && pillX >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  const reconciles = s.reconciles && (s.validLines < 2 ? s.theilT === null && Boolean(s.reason) : Number.isFinite(s.theilT) && s.theilT >= 0 && label.includes(`Theil T=${format(s.theilT)}`))
    && label.includes(`有效${s.validLines} 未知${s.unknownLines} 无效${s.invalidLines}/非正${s.nonpositiveLines}`);
  if (!inside || !reconciles) return null;
  return { ...s, label, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2), textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * .35), bgOpacity: .55, labelOpacity: 1, reconciles };
}
export function theilStripSvg(state, lines, bbox, width, height, color, offsetY = 0) {
  const l = theilStripLayout(state, lines, bbox, width, height, offsetY); if (!l) return '';
  const safe = /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : '#FFFFFF'; const bg = lengthPillBg(safe);
  return `<g class="map-photo-theil-strip"><rect x="${l.pillX}" y="${l.pillY}" width="${l.pillW}" height="${l.pillH}" rx="${l.pillRx}" fill="${bg}" fill-opacity="${l.bgOpacity}"/><text x="${l.textX}" y="${l.textY}" fill="${safe}" fill-opacity="${l.labelOpacity}" font-size="${l.fontSize}" text-anchor="middle">${l.label}</text></g>`;
}

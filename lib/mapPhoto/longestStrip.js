// 最长线条条：复用 lengthStrip 的实际折线反投影与 haversine 测量口径。
// 几何简化会低估弯曲，图幅外/被裁剪部分不计，样式隐藏的线不进统计；
// 只作图面构成参照，不是道路里程实测。预览、PNG、PDF、独立 SVG 共用几何。
import { measureLineLengths, lengthPillBg } from './lengthStrip';

export const LONGEST_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_LONGEST_STRIP = 'off';
const KIND_LABELS = { major: '主干道', minor: '次干道', coast: '海岸线', contour: '等高线', other: '其他' };
export function normalizeLongestStrip(id) {
  return LONGEST_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_LONGEST_STRIP;
}
export function longestStripSummary(state = {}) {
  return normalizeLongestStrip(state.longestStrip) === 'on' ? '显示最长线条' : '隐藏最长线条';
}
export function measureLongestLine(polylines, bbox, width, height, offsetY = 0) {
  let best = null;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    const measured = measureLineLengths([line], bbox, width, height, offsetY);
    const kind = Object.keys(KIND_LABELS).find((key) => measured[key] > 0);
    if (!kind || !(measured[kind] > 0)) continue;
    // 严格大于确保并列时保留输入中先出现的一条。
    if (!best || measured[kind] > best.lengthKm) best = { lengthKm: measured[kind], kind, line };
  }
  return best;
}
function formatKm(km) {
  if (km >= 100) return String(Math.round(km));
  if (km >= 10) return km.toFixed(1);
  return km.toFixed(2);
}
export function longestStripLabel(best) {
  return best ? `最长线条 ≈ ${formatKm(best.lengthKm)} km · ${KIND_LABELS[best.kind]}` : '';
}
function round2(value) { return Math.round(value * 100) / 100; }
export function longestStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeLongestStrip(state?.longestStrip) !== 'on') return null;
  const width = Number(mapWidth); const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140) return null;
  const best = measureLongestLine(polylines, bbox, width, height, offsetY);
  if (!best) return null;
  const label = longestStripLabel(best); const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (pillW > width - 16 * u) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  // 接在线条总长条下方；与图幅范围条的底部居中位置分离。
  const pillY = state.stripY ?? round2(74 * u);
  const reconciles = best.lengthKm > 0
    && best.lengthKm <= measureLineLengths(polylines, bbox, width, height, offsetY).total + 1e-9
    && label.includes(formatKm(best.lengthKm)) && label.includes(KIND_LABELS[best.kind])
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return { label, best, fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles };
}
export function longestStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = longestStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF'; const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

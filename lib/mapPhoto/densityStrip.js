// 线条密度 = 当前实际绘制的简化折线反投影近似总长 / bbox 球面近似面积。
// 几何简化会低估弯曲，图幅外/裁剪部分不计，样式隐藏的线不进统计；
// 真实地面不是矩形且墨卡托随纬度拉伸，因此只作图面疏密参照，不是真实路网密度。
// 默认隐藏；预览、PNG、PDF、独立 SVG 共用同一折线、bbox 与几何，HTML/PDF 内嵌 SVG 一次。
import { measureLineLengths, lengthPillBg } from './lengthStrip';
import { extentKm } from './extentStrip';

export const DENSITY_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];
export const DEFAULT_DENSITY_STRIP = 'off';

export function normalizeDensityStrip(id) {
  return DENSITY_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_DENSITY_STRIP;
}

export function densityStripSummary(state = {}) {
  return normalizeDensityStrip(state.densityStrip) === 'on' ? '显示线条密度' : '隐藏线条密度';
}

function formatDensity(value) {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(3);
  if (value < 1e-12) return value.toExponential(1);
  const decimals = Math.min(12, Math.max(4, 2 - Math.floor(Math.log10(value))));
  return value.toFixed(decimals);
}

export function densityStripLabel(density) {
  const formatted = formatDensity(density);
  return formatted ? `线条密度 ≈ ${formatted} km/km²` : '';
}

function round2(value) { return Math.round(value * 100) / 100; }

export function densityLabelFits(label, width, fontSize, u) {
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  return pillW <= width - 16 * u;
}

export function densityStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeDensityStrip(state?.densityStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140) return null;
  const extent = extentKm(bbox);
  if (!extent || !Number.isFinite(extent.areaKm2) || !(extent.areaKm2 > 0)) return null;
  const measured = measureLineLengths(polylines, bbox, width, height, offsetY);
  if (!(measured.total > 0)) return null;
  const density = measured.total / extent.areaKm2;
  const label = densityStripLabel(density);
  if (!label) return null;
  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) units += ch === ' ' ? 0.3 : (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55);
  const pillW = round2(units * fontSize + 16 * u);
  if (!densityLabelFits(label, width, fontSize, u)) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(96 * u);
  const reconciles = Math.abs(density * extent.areaKm2 - measured.total) <= Math.max(1e-9, measured.total * 1e-12)
    && label.includes(formatDensity(density))
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillX + pillW <= width && pillY + pillH <= height;
  if (!reconciles) return null;
  return {
    label, density, totalKm: measured.total, areaKm2: extent.areaKm2,
    fontSize, pillX, pillY, pillW, pillH, pillRx: round2(pillH / 2),
    textX: round2(width / 2), textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles,
  };
}

export function densityStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = densityStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

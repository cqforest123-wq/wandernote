// 线条总长条：按当前实际绘制的简化折线反投影估算，不是道路里程实测。
// 几何简化会低估弯曲，图幅外/被裁剪部分不计，样式隐藏的线（如次干道关、
// 非 topo 的等高线）不进统计；只作图面构成参照。预览、PNG、PDF、独立 SVG
// 共用同一份折线、bbox 与几何，HTML/PDF 只内嵌该 SVG 一次。
export const LENGTH_STRIP_OPTIONS = [
  { id: 'off', labelCn: '隐藏' },
  { id: 'on', labelCn: '显示' },
];

export const DEFAULT_LENGTH_STRIP = 'off';

const KIND_LABELS = [
  ['major', '主干道'], ['minor', '次干道'], ['coast', '海岸线'],
  ['contour', '等高线'], ['other', '其他'],
];
const EARTH_RADIUS_KM = 6371;

export function normalizeLengthStrip(id) {
  return LENGTH_STRIP_OPTIONS.some((option) => option.id === id) ? id : DEFAULT_LENGTH_STRIP;
}

export function lengthStripSummary(state = {}) {
  return normalizeLengthStrip(state.lengthStrip) === 'on' ? '显示线条总长' : '隐藏线条总长';
}

function validBbox(bbox) {
  return Array.isArray(bbox) && bbox.length === 4
    && bbox.every((value) => Number.isFinite(Number(value)))
    && Number(bbox[2]) > Number(bbox[0]) && Number(bbox[3]) > Number(bbox[1])
    && Math.abs(Number(bbox[1])) < 90 && Math.abs(Number(bbox[3])) < 90
    && Number(bbox[2]) - Number(bbox[0]) <= 180;
}

function mercatorY(latitude) {
  const radians = (latitude * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + radians / 2));
}

// Inverse of the Web Mercator y interpolation used by projection.js.
function pixelToLngLat(x, y, bbox, width, height) {
  const [west, south, east, north] = bbox.map(Number);
  const lng = west + (x / width) * (east - west);
  const northY = mercatorY(north);
  const southY = mercatorY(south);
  const projectedY = northY + (y / height) * (southY - northY);
  const lat = (2 * Math.atan(Math.exp(projectedY)) - Math.PI / 2) * (180 / Math.PI);
  return { lat, lng };
}

// Haversine great-circle distance on a sphere, R=6371 km.
function haversineKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

function parsePoints(points) {
  if (typeof points !== 'string') return [];
  return points.trim().split(/\s+/).filter(Boolean).map((pair) => {
    const parts = pair.split(',');
    if (parts.length !== 2) return null;
    const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
    if (!numeric.test(parts[0]) || !numeric.test(parts[1])) return null;
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  });
}

export function measureLineLengths(polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  const lengths = { total: 0, major: 0, minor: 0, coast: 0, contour: 0, other: 0 };
  const lines = Array.isArray(polylines) ? polylines : [];
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  // 折线点带相机平移 mapOffsetY，反投影前先扣掉，否则纬度整体偏移。
  const shiftY = Number.isFinite(Number(offsetY)) ? Number(offsetY) : 0;
  let skippedPoints = 0;
  if (!validBbox(bbox) || !(width > 0) || !(height > 0)) {
    return { ...lengths, skippedPoints: 0, validLines: 0 };
  }
  for (const line of lines) {
    const parsed = parsePoints(line?.points);
    skippedPoints += parsed.filter((point) => point === null).length;
    const validPointCount = parsed.filter(Boolean).length;
    if (validPointCount < 2) continue;
    const kind = ['major', 'minor', 'coast', 'contour'].includes(line?.kind) ? line.kind : 'other';
    let lineLength = 0;
    for (let i = 1; i < parsed.length; i += 1) {
      // Keep invalid vertices as gaps: never invent a segment across one.
      if (!parsed[i - 1] || !parsed[i]) continue;
      const previous = pixelToLngLat(parsed[i - 1].x, parsed[i - 1].y - shiftY, bbox, width, height);
      const current = pixelToLngLat(parsed[i].x, parsed[i].y - shiftY, bbox, width, height);
      lineLength += haversineKm(previous, current);
    }
    lengths[kind] += lineLength;
  }
  lengths.total = KIND_LABELS.reduce((sum, [kind]) => sum + lengths[kind], 0);
  const validLines = lines.filter((line) => parsePoints(line?.points).filter(Boolean).length >= 2).length;
  return { ...lengths, skippedPoints, validLines };
}

function formatKm(km) {
  if (!Number.isFinite(km) || km <= 0) return '';
  if (km >= 100) return String(Math.round(km));
  if (km >= 10) return km.toFixed(1);
  return km.toFixed(2);
}

export function lengthStripLabel(summary) {
  if (!summary || !(summary.total > 0)) return '';
  const parts = [`线长 ≈ ${formatKm(summary.total)} km`];
  for (const [kind, name] of KIND_LABELS) {
    if (summary[kind] > 0) parts.push(`${name} ${formatKm(summary[kind])}`);
  }
  return parts.join(' · ');
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

// 顶部居中第三行。分项独立四舍五入后与总长可能相差 1，属于显示口径。
export function lengthStripLayout(state = {}, polylines, bbox, mapWidth, mapHeight, offsetY = 0) {
  if (normalizeLengthStrip(state?.lengthStrip) !== 'on') return null;
  const width = Number(mapWidth);
  const height = Number(mapHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 300 || height < 140) return null;
  if (!validBbox(bbox)) return null;
  const summary = measureLineLengths(polylines, bbox, width, height, offsetY);
  if (!(summary.total > 0)) return null;
  const label = lengthStripLabel(summary);
  const u = width / 360;
  const fontSize = round2(Math.max(8, 10 * u));
  let units = 0;
  for (const ch of label) {
    if (ch === ' ') units += 0.3;
    else if (ch.codePointAt(0) > 0x2e7f) units += 1;
    else units += 0.55;
  }
  const pillW = round2(units * fontSize + 16 * u);
  if (pillW > width - 16 * u) return null;
  const pillH = round2(fontSize + 8 * u);
  const pillX = round2((width - pillW) / 2);
  const pillY = state.stripY ?? round2(52 * u);
  const classTotal = KIND_LABELS.reduce((sum, [kind]) => sum + summary[kind], 0);
  const labelsReconcile = label.includes(`线长 ≈ ${formatKm(summary.total)} km`)
    && KIND_LABELS.every(([kind, name]) => summary[kind] > 0
      ? label.includes(`${name} ${formatKm(summary[kind])}`) : !label.includes(`${name} `));
  const reconciles = Math.abs(summary.total - classTotal) < 1e-9
    && Math.abs(pillX * 2 + pillW - width) < 0.02
    && pillX >= 0 && pillY >= 0 && pillY + pillH <= height
    && labelsReconcile && summary.validLines > 0;
  return {
    label, summary, skippedPoints: summary.skippedPoints, fontSize, pillX, pillY, pillW, pillH,
    pillRx: round2(pillH / 2), textX: round2(width / 2),
    textY: round2(pillY + pillH / 2 + fontSize * 0.35),
    bgOpacity: 0.45, labelOpacity: 0.95, reconciles,
  };
}

export function lengthPillBg(textColor) {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(textColor || '').trim());
  if (!match) return '#000000';
  const value = parseInt(match[1], 16);
  const luminance = (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255;
  return luminance > 0.5 ? '#000000' : '#FFFFFF';
}

export function lengthStripSvg(state, polylines, bbox, mapWidth, mapHeight, textColor, offsetY = 0) {
  const layout = lengthStripLayout(state, polylines, bbox, mapWidth, mapHeight, offsetY);
  if (!layout) return '';
  const color = textColor || '#FFFFFF';
  const background = lengthPillBg(color);
  return `<g><rect x="${layout.pillX}" y="${layout.pillY}" width="${layout.pillW}" height="${layout.pillH}" rx="${layout.pillRx}" fill="${background}" fill-opacity="${layout.bgOpacity}"/><text x="${layout.textX}" y="${layout.textY}" fill="${color}" fill-opacity="${layout.labelOpacity}" font-size="${layout.fontSize}" font-family="sans-serif" text-anchor="middle">${layout.label}</text></g>`;
}

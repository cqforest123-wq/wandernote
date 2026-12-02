// Local export for Map Photo, using only dependencies already in the app:
// expo-print (HTML -> PDF file, on-device) and expo-file-system (write files).
// High-resolution PNG export lives in screens/MapPhoto/MapPhotoScreen.js
// (doExportPng): react-native-view-shot captureRef on the preview at 4K
// (pixelRatio = 4K target width / preview width), with 2K then 3x
// fallback if the 4K capture fails (see MapPhotoScreen.js).
// saved to Photos + the local export dir. The PDF/SVG/HTML exports below
// are the local, no-network fallback, same layout and style.
//
// Styles: buildMapSvg / buildExportHtml take state.style (a MAP_PHOTO_STYLES
// entry or id). Preview and export use the same style object.
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { MAP_PHOTO_ATTRIBUTION } from './presets';
import { getStyle } from './styles';
import { filterPolylines, lineColorFor, lineOpacityFor, lineWidthFor } from './render';

const EXPORT_DIR = 'wandernote-map-photo/';

function exportDir() {
  if (!FileSystem.documentDirectory) throw new Error('Local documents unavailable');
  return `${FileSystem.documentDirectory}${EXPORT_DIR}`;
}

export function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Build the standalone SVG for the map area only (lines + labels + pin).
// state: { preset, style, polylines, mapWidth, mapHeight, pinPx, cityEn, subtitle,
//   locationName, scaleKm, scalePx, mapHeightPct }
export function buildMapSvg(state) {
  const { preset, polylines, mapWidth, mapHeight, pinPx } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const bg = style.background || preset.skyColor;
  const shown = filterPolylines(polylines, style);
  const lines = shown
    .map((l) => {
      const w = lineWidthFor(style, l.kind);
      const o = lineOpacityFor(style, l.kind);
      const c = lineColorFor(style, l.kind);
      return `<polyline points="${l.points}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join('\n');
  const waters = (preset.waters || [])
    .map((w) => `<text x="${(w.relX * mapWidth).toFixed(0)}" y="${(w.relY * mapHeight).toFixed(0)}" fill="${textColor}" fill-opacity="0.75" font-size="13" font-style="italic" font-family="Georgia, serif" text-anchor="middle">${escapeXml(w.label)}</text>`)
    .join('\n');
  const peak = preset.peak
    ? `<text x="${(preset.peak.relX * mapWidth).toFixed(0)}" y="${(preset.peak.relY * mapHeight).toFixed(0)}" fill="${textColor}" font-size="13" font-family="Georgia, serif" text-anchor="middle">${escapeXml(preset.peak.label)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${mapWidth}" height="${mapHeight}" viewBox="0 0 ${mapWidth} ${mapHeight}">
<rect width="100%" height="100%" fill="${bg}" fill-opacity="${style.background ? 1 : 0.92}"/>
${lines}
${waters}
${peak}
<circle cx="${pinPx.x.toFixed(1)}" cy="${pinPx.y.toFixed(1)}" r="7" fill="#FF2D2D" stroke="#FFFFFF" stroke-width="2"/>
<text x="${(pinPx.x + 14).toFixed(1)}" y="${(pinPx.y + 5).toFixed(1)}" fill="${textColor}" font-size="14" font-family="Georgia, serif">${escapeXml(state.locationName)}</text>
<text x="16" y="${mapHeight - 14}" fill="${textColor}" fill-opacity="0.7" font-size="10" font-family="sans-serif">${escapeXml(MAP_PHOTO_ATTRIBUTION)}</text>
</svg>`;
}

// Full-page HTML: photo at the bottom, map SVG on top, same layout as the
// in-app preview. Used for the PDF export (expo-print renders this HTML).
export function buildExportHtml(state) {
  const { photoDataUri, totalWidth, totalHeight, mapHeightPx } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const mapSvg = buildMapSvg(state);
  const photoH = totalHeight - mapHeightPx;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0} body{width:${totalWidth}px;height:${totalHeight}px;position:relative;overflow:hidden;font-family:Georgia,serif}
  .photo{position:absolute;left:0;bottom:0;width:${totalWidth}px;height:${photoH + 40}px;object-fit:cover}
  .map{position:absolute;left:0;top:0;width:${totalWidth}px;height:${mapHeightPx + 40}px}
  .title{position:absolute;left:24px;top:28px;color:${textColor};letter-spacing:8px;font-size:34px}
  .sub{position:absolute;left:26px;top:72px;color:${textColor};letter-spacing:5px;font-size:14px;opacity:.9}
  </style></head><body>
  ${photoDataUri ? `<img class="photo" src="${photoDataUri}"/>` : `<div class="photo" style="background:#888"></div>`}
  <div class="map">${mapSvg}</div>
  <div class="title">${escapeXml(state.cityEn)}</div>
  <div class="sub">${escapeXml(state.subtitle)}</div>
  </body></html>`;
}

export async function exportPdf(state) {
  const html = buildExportHtml(state);
  const { uri } = await Print.printToFileAsync({ html, width: state.totalWidth, height: state.totalHeight });
  return uri;
}

export async function saveTextFile(name, content) {
  const dir = exportDir();
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const uri = `${dir}${name}`;
  await FileSystem.writeAsStringAsync(uri, content);
  return uri;
}

export async function exportSvgAndHtml(state) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const svgUri = await saveTextFile(`map-photo-${stamp}.svg`, buildMapSvg(state));
  const htmlUri = await saveTextFile(`map-photo-${stamp}.html`, buildExportHtml(state));
  return { svgUri, htmlUri };
}

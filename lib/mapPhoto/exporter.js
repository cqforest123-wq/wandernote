// Local export for Map Photo, using only dependencies already in the app:
// expo-print (HTML -> PDF file, on-device) and expo-file-system (write files).
// High-resolution PNG export lives in screens/MapPhoto/MapPhotoScreen.js
// (doExportPng): react-native-view-shot captureRef on the preview at 4K
// (pixelRatio = 4K target width / preview width), with 2K then 3x
// fallback if the 4K capture fails (see MapPhotoScreen.js).
// saved to Photos + the local export dir. The PDF/SVG/HTML exports below
// are the local, no-network fallback, same layout and style.
//
// Magazine title (v11, P3): when state.titleStyle === 'magazine', the title
// block (Georgia serif caps city + italic subtitle + pin coords + thin rule)
// and the thin frame around the map are drawn into the standalone SVG
// (buildMapSvg) and into the PDF/HTML page (buildExportHtml, as an HTML
// overlay positioned over the map div, so the frame encloses the map area
// including the fade strip, exactly like the in-app preview). Classic title
// keeps the old behaviour (HTML overlay only, SVG has no title).
// Geometry mirrors the preview styles in MapPhotoScreen.js
// (cityEnMag 24px / letterSpacing 4, citySubMag 11px italic,
// cityCoordMag 10px / letterSpacing 2, ruleMag 120x1, frame inset 8px).
// Frame: preview and export now use the same frame - the style textColor
// at 0.7 opacity (preview: borderColor textColor + opacity 0.7 on the View;
// SVG: stroke textColor, stroke-opacity 0.7; HTML: border textColor,
// opacity .7). The preview used to be a fixed white border, invisible on
// the light styles (minimal black-white, retro paper) and different from
// export; the PNG (view-shot of the preview) now matches PDF/SVG/HTML.
//
// Data poster (P0-2): when state.titleStyle === 'data', the same
// magazine-style plumbing draws a minimalist poster instead - small city
// + subtitle + data line (distance / climb / date, user input via
// posterData) top-left + the same thin frame. Geometry mirrors the
// preview (city 20px, sub 11px, data 11px; baselines 34 / 50 / 66).
//
// Styles: buildMapSvg / buildExportHtml take state.style (a MAP_PHOTO_STYLES
// entry or id). Preview and export use the same style object.
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { MAP_PHOTO_ATTRIBUTION } from './presets';
import { getStyle } from './styles';
import { legendRowWidths } from './grade';
import { filterPolylines, lineColorFor, lineOpacityFor, lineWidthFor, nudgeLabelBelowTitle, pinLabelLayout, posterDataLine, textShadowColorFor, titleZoneFor } from './render';
import { conversionLine } from './convert';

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

// Magazine title block + thin map frame as an SVG fragment, or '' when the
// classic title is selected. state: { titleStyle, titlePos, pinCoords,
// cityEn, subtitle, mapWidth, mapHeight }. Vertical rhythm mirrors the
// preview: block top 14px, city 24px, sub 11px (+3px gap), coord 10px
// (+3px gap), rule 120x1 (+6px gap). Baselines: 38 / 52 / 65, rule at y=72.
export function magazineTitleSvg(state) {
  if (state.titleStyle !== 'magazine') return '';
  const { mapWidth, mapHeight } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const center = state.titlePos === 'center';
  const x = center ? (mapWidth / 2).toFixed(1) : (mapWidth - 16).toFixed(1);
  const anchor = center ? 'middle' : 'end';
  const ruleX1 = center ? (mapWidth / 2 - 60).toFixed(1) : (mapWidth - 16 - 120).toFixed(1);
  const ruleX2 = center ? (mapWidth / 2 + 60).toFixed(1) : (mapWidth - 16).toFixed(1);
  const coord = state.pinCoords
    ? `<text x="${x}" y="65" fill="${textColor}" fill-opacity="0.9" font-size="10" letter-spacing="2" font-family="Georgia, serif" text-anchor="${anchor}" stroke="${textShadowColorFor(style)}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.pinCoords)}</text>`
    : '';
  // Subtitle stroke (v13): same fix as the preview subtitle shadow - the
  // italic subtitle sat directly on dense white road networks and the
  // lines cut through the letters (Paris / Tokyo). paint-order="stroke"
  // draws the halo behind the glyphs. Colour follows the style text
  // (dark halo for light text, light halo for dark text).
  const subShadow = textShadowColorFor(style);
  return `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>
<text x="${x}" y="38" fill="${textColor}" font-size="24" letter-spacing="4" font-weight="600" font-family="Georgia, serif" text-anchor="${anchor}" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.cityEn)}</text>
<text x="${x}" y="52" fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="Georgia, serif" text-anchor="${anchor}" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.subtitle)}</text>
${coord}
<line x1="${ruleX1}" y1="72" x2="${ruleX2}" y2="72" stroke="${textColor}" stroke-opacity="0.8" stroke-width="1"/>`;
}

// Minimalist data poster block + thin map frame as an SVG fragment, or ''
// when the data template is not selected. state: { titleStyle, cityEn,
// subtitle, posterData, mapWidth, mapHeight }. Vertical rhythm mirrors the
// preview: block top 14px, city 20px, sub 11px (+4px gap), data 11px
// (+4px gap), conversion 11px (+4px gap) when shown. Baselines: 34 / 50 /
// 66 / 81. Empty data fields are dropped by
// posterDataLine, so the data line is omitted when the user filled in
// nothing - the frame + title still draw.
export function dataTitleSvg(state) {
  if (state.titleStyle !== 'data') return '';
  const { mapWidth, mapHeight } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const dataLine = posterDataLine(state.posterData);
  const conv = conversionLine(state.posterData, state.conversionChoice);
  const subShadow = textShadowColorFor(style);
  const data = dataLine
    ? `<text x="16" y="66" fill="${textColor}" fill-opacity="0.9" font-size="11" letter-spacing="2" font-family="Georgia, serif" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(dataLine)}</text>`
    : '';
  const convText = conv
    ? `<text x="16" y="81" fill="${textColor}" fill-opacity="0.85" font-size="11" letter-spacing="1" font-family="Georgia, serif" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(conv)}</text>`
    : '';
  return `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>
<text x="16" y="34" fill="${textColor}" font-size="20" letter-spacing="3" font-weight="600" font-family="Georgia, serif" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.cityEn)}</text>
<text x="16" y="50" fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="Georgia, serif" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.subtitle)}</text>
${data}
${convText}`;
}

// Build the standalone SVG for the map area only (lines + labels + pin).
// state: { preset, style, polylines, mapWidth, mapHeight, pinPx, cityEn, subtitle,
//   locationName, scaleKm, scalePx, mapHeightPct, titleStyle, titlePos, pinCoords }
// opts.includeMagazine (default true): buildExportHtml passes false for the
// magazine case because it draws the same block as an HTML overlay instead
// (so the frame encloses the map div including the fade strip); the
// standalone SVG file keeps the magazine block drawn here.
export function buildMapSvg(state, opts = {}) {
  const { preset, polylines, mapWidth, mapHeight, pinPx } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const bg = style.background || preset.skyColor;
  const shown = filterPolylines(polylines, style);
  // Title zone for the label nudge (v13): same geometry as the preview,
  // so map labels (peak / waters) never sit under the title block in the
  // standalone SVG either. The standalone SVG draws no title itself, but
  // it is embedded in the HTML export under the same overlay.
  const titleZone = titleZoneFor({ titleStyle: state.titleStyle, titlePos: state.titlePos, cityEn: state.cityEn, subtitle: state.subtitle, posterData: state.posterData, conversion: conversionLine(state.posterData, state.conversionChoice), mapWidth });
  const lines = shown
    .map((l) => {
      const w = lineWidthFor(style, l.kind, l.index);
      const o = lineOpacityFor(style, l.kind, l.index);
      const c = lineColorFor(style, l.kind);
      return `<polyline points="${l.points}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join('\n');
  // P1 坡度着色层（与预览同一份屏幕坐标彩色折线）：只在开关打开时由
  // state.slope 传进来；与预览一样盖在原线稿之上、略粗 0.6px，平原
  // 弱化时半透明。开关关着时 state.slope 为 null，导出与原来一样。
  const slopeLines = (state.slope?.lines || [])
    .map((l) => {
      const w = lineWidthFor(style, l.kind, false) + 0.6;
      const o = state.slope.muted ? 0.5 : 0.95;
      return `<polyline points="${l.points}" fill="none" stroke="${l.color}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join('\n');
  // P1 坡度图例：右下角，与署名同一行（左）、左右分开。平原弱化时
  // 只写一行字（slopeLegendLine），不画色块；与预览的条上图例同义，
  // 只是 standalone SVG 没有渐隐条，改放在图内右下角。
  const slopeLegendSvg = (() => {
    const items = state.slope?.legend?.items || [];
    if (!items.length) return '';
    const y = mapHeight - 14;
    if (state.slope.muted) {
      return `<text x="${mapWidth - 10}" y="${y}" fill="${textColor}" fill-opacity="0.85" font-size="10" font-family="Georgia, serif" text-anchor="end">${escapeXml(state.slope.line || '')}</text>`;
    }
    const { total, widths } = legendRowWidths(items, 10);
    let x = mapWidth - 10 - total;
    const parts = [];
    items.forEach((it, i) => {
      parts.push(`<rect x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" width="8" height="8" fill="${it.color}"/>`);
      parts.push(`<text x="${(x + 11).toFixed(1)}" y="${y}" fill="${textColor}" fill-opacity="0.85" font-size="10" font-family="Georgia, serif">${escapeXml(it.label)}</text>`);
      x += widths[i] + 10;
    });
    return parts.join('\n');
  })();
  // Boxes of the peak / water labels (after their nudge), in map px —
  // pinLabelLayout must not put the pin label on top of them (P0-2).
  // Same geometry as the texts below (13px, halfCharWidth 3.8).
  const labelBoxes = [];
  // Camera shift (P2): preview shifts the whole map layer down so the
  // pin clears the title; peak/water labels shift with it here too.
  const mapOffsetY = state.mapOffsetY || 0;
  const waters = (preset.waters || [])
    .map((w) => {
      const pos = nudgeLabelBelowTitle(w.relX * mapWidth, w.relY * mapHeight + mapOffsetY, w.label, titleZone, 3.8);
      const hw = w.label.length * 3.8;
      labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 13, y1: pos.y + 3 });
      return `<text x="${pos.x.toFixed(0)}" y="${pos.y.toFixed(0)}" fill="${textColor}" fill-opacity="0.75" font-size="13" font-style="italic" font-family="Georgia, serif" text-anchor="middle">${escapeXml(w.label)}</text>`;
    })
    .join('\n');
  const peak = preset.peak
    ? (() => {
      const pos = nudgeLabelBelowTitle(preset.peak.relX * mapWidth, preset.peak.relY * mapHeight + mapOffsetY, preset.peak.label, titleZone, 3.8);
      const hw = preset.peak.label.length * 3.8;
      labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 13, y1: pos.y + 3 });
      return `<text x="${pos.x.toFixed(0)}" y="${pos.y.toFixed(0)}" fill="${textColor}" font-size="13" font-family="Georgia, serif" text-anchor="middle">${escapeXml(preset.peak.label)}</text>`;
    })()
    : '';
  // Poster title block in the standalone SVG (P0-2): magazine or data
  // template, whichever is selected; classic has no block in the SVG.
  const titleBlock = opts.includeMagazine === false ? '' : state.titleStyle === 'magazine' ? magazineTitleSvg(state) : state.titleStyle === 'data' ? dataTitleSvg(state) : '';
  // Pin label (v13, same pinLabelLayout as the preview; SVG base size 14):
  // single line left/right when it fits, two lines above the pin when not.
  const pinLabel = pinLabelLayout(pinPx, state.locationName, mapWidth, titleZone, 14, mapHeight, labelBoxes);
  const pinLabelSvg = pinLabel.lines
    .map((l) => `<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" fill="${textColor}" font-size="${l.fontSize}" font-family="Georgia, serif" text-anchor="${l.anchor}">${escapeXml(l.text)}</text>`)
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${mapWidth}" height="${mapHeight}" viewBox="0 0 ${mapWidth} ${mapHeight}">
<rect width="100%" height="100%" fill="${bg}" fill-opacity="${style.background ? 1 : 0.92}"/>
${lines}
${slopeLines}
${waters}
${peak}
<circle cx="${pinPx.x.toFixed(1)}" cy="${pinPx.y.toFixed(1)}" r="7" fill="#FF2D2D" stroke="#FFFFFF" stroke-width="2"/>
${pinLabelSvg}
<text x="16" y="${mapHeight - 14}" fill="${textColor}" fill-opacity="0.7" font-size="10" font-family="sans-serif">${escapeXml(MAP_PHOTO_ATTRIBUTION)}</text>
${slopeLegendSvg}
${titleBlock}
</svg>`;
}

// Full-page HTML: photo at the bottom, map SVG on top, same layout as the
// in-app preview. Used for the PDF export (expo-print renders this HTML).
export function buildExportHtml(state) {
  const { photoDataUri, totalWidth, totalHeight, mapHeightPx } = state;
  const style = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  const textColor = style.textColor || '#FFFFFF';
  const magazine = state.titleStyle === 'magazine';
  const dataPoster = state.titleStyle === 'data';
  // Magazine / data poster: the SVG is drawn without its own title block;
  // the block is an HTML overlay so the frame can enclose the whole map
  // div (mapHeightPx+40, same as the preview mapArea). Classic: SVG has
  // no title, HTML overlay draws the classic title as before.
  const mapSvg = buildMapSvg(state, { includeMagazine: !(magazine || dataPoster) });
  const photoH = totalHeight - mapHeightPx;
  const coordHtml = state.pinCoords ? `<div class="magCoord">${escapeXml(state.pinCoords)}</div>` : '';
  const dataLine = posterDataLine(state.posterData);
  const dataLineHtml = dataLine ? `<div class="dataLine">${escapeXml(dataLine)}</div>` : '';
  const conv = conversionLine(state.posterData, state.conversionChoice);
  const convHtml = conv ? `<div class="convLine">${escapeXml(conv)}</div>` : '';
  const titleHtml = magazine
    ? `<div class="magFrame"></div>
  <div class="${state.titlePos === 'center' ? 'magTitleCenter' : 'magTitleRight'}">
    <div class="magCity">${escapeXml(state.cityEn)}</div>
    <div class="magSub">${escapeXml(state.subtitle)}</div>
    ${coordHtml}
    <div class="magRule"></div>
  </div>`
    : dataPoster
      ? `<div class="magFrame"></div>
  <div class="dataTitle">
    <div class="dataCity">${escapeXml(state.cityEn)}</div>
    <div class="dataSub">${escapeXml(state.subtitle)}</div>
    ${dataLineHtml}
    ${convHtml}
  </div>`
      : `<div class="title">${escapeXml(state.cityEn)}</div>
  <div class="sub">${escapeXml(state.subtitle)}</div>`;
  // Classic title geometry (v13): the HTML overlay used to be much bigger
  // than the preview title (34px / top 28 vs preview 26px / top 14), so
  // labels nudged clear of the preview title could still sit under the
  // PDF title. Now it matches the preview, and the label nudge zone
  // (titleZoneFor, y1 66) covers it. Subtitles get the same halo as the
  // preview (text-shadow), so dense white roads stop cutting through
  // the letters in Paris / Tokyo.
  const subShadow = textShadowColorFor(style);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0} body{width:${totalWidth}px;height:${totalHeight}px;position:relative;overflow:hidden;font-family:Georgia,serif}
  .photo{position:absolute;left:0;bottom:0;width:${totalWidth}px;height:${photoH + 40}px;object-fit:cover}
  .map{position:absolute;left:0;top:0;width:${totalWidth}px;height:${mapHeightPx + 40}px}
  .title{position:absolute;left:16px;top:14px;color:${textColor};letter-spacing:6px;font-size:26px;font-weight:600;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .sub{position:absolute;left:16px;top:50px;color:${textColor};letter-spacing:4px;font-size:11px;opacity:.9;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magFrame{position:absolute;left:8px;top:8px;width:${totalWidth - 16}px;height:${mapHeightPx + 40 - 16}px;border:1px solid ${textColor};opacity:.7}
  .magTitleRight{position:absolute;right:16px;top:14px;text-align:right;color:${textColor}}
  .magTitleCenter{position:absolute;left:0;right:0;top:12px;text-align:center;color:${textColor}}
  .magCity{font-size:24px;letter-spacing:4px;font-weight:600}
  .magSub{font-size:11px;font-style:italic;margin-top:3px;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magCoord{font-size:10px;letter-spacing:2px;margin-top:3px;opacity:.9}
  .magRule{width:120px;height:1px;background:${textColor};margin:6px 0 0 auto;opacity:.8}
  .magTitleCenter .magRule{margin:6px auto 0}
  .dataTitle{position:absolute;left:16px;top:14px;color:${textColor}}
  .dataCity{font-size:20px;letter-spacing:3px;font-weight:600;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataSub{font-size:11px;font-style:italic;margin-top:4px;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataLine{font-size:11px;letter-spacing:2px;margin-top:4px;opacity:.9;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .convLine{font-size:11px;letter-spacing:1px;margin-top:4px;opacity:.85;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  </style></head><body>
  ${photoDataUri ? `<img class="photo" src="${photoDataUri}"/>` : `<div class="photo" style="background:#888"></div>`}
  <div class="map">${mapSvg}</div>
  ${titleHtml}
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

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
// including the fade strip, exactly like the in-app preview). Classic
// title joined 2026-12-13 with four variants (standard / right / center /
// coord); before that its standalone SVG had no title at all.
// Title font/weight (2026-12-14): state.titleFont / state.titleWeight
// resolve via titleFont.js (default Georgia semibold = old rendering);
// preview, SVG and HTML/PDF all read the same resolved face, PNG is a
// view-shot of the preview. Map labels (waters/peak/pin) keep Georgia.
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
// entry or id) plus state.colorTheme (colorTheme.js palette, 2026-12-14).
// Preview and export resolve the same themed style object; the theme
// only recolours, title layout/font are separate axes.
// Custom annotations (2026-12-14): state.annotations are relative
// positions resolved through annotationLayout (annotations.js), the
// same layout the preview draws, so SVG/HTML/PDF match the PNG.
// Route track (2026-12-14): state.route (hand-drawn relative points
// or imported WGS-84 geo points) resolved through routeLayout
// (route.js) with state.bbox, same layout as the preview.
// Graticule (2026-12-15): state.graticule resolved through graticule.js;
// drawn inside the map SVG right over the linework, so HTML/PDF (which
// embeds this SVG) carries it exactly once - no separate overlay.
// Range rings (2026-12-15): state.rangeRings resolved through
// rangeRings.js, centred on state.pinPx; same embedded-SVG route as
// the graticule, so HTML/PDF carries the rings exactly once.
// Compass rose (2026-12-15): state.compass resolved through
// compass.js; same embedded-SVG route, drawn last so it stays
// readable over linework and title.
// Frame / margin (2026-12-14): state.frameStyle resolved through
// frame.js frameGeometry - SVG wraps the map canvas, HTML/PDF wraps
// the whole composition, same bands/lines as the preview overlay.
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { MAP_PHOTO_ATTRIBUTION } from './presets';
import { legendRowWidths } from './grade';
import { dataCells, dataGridMetrics, dataHero, filterPolylines, lineColorFor, lineOpacityFor, lineWidthFor, normalizeClassicVariant, normalizeDataVariant, normalizeMagVariant, nudgeLabelBelowTitle, pinLabelLayout, posterDataLine, posterDataLines, wrapTextLines, textShadowColorFor, titleGlyphBoxes, titleLabelZones, titleZoneFor, stampCityFontSize, verticalTitleMetrics } from './render';
import { conversionLine } from './convert';
import { resolveTitleFont } from './titleFont';
import { resolveThemedStyle } from './colorTheme';
import { ANNOTATION_DOT_COLOR, annotationLayout } from './annotations';
import { routeLayout } from './route';
import { frameHtml, frameSvg } from './frame';
import { watermarkHtml, watermarkSvg } from './watermark';
import { scaleBarHtml, scaleBarSvg } from './scaleBar';
import { graticuleSvg } from './graticule';
import { rangeRingsSvg } from './rangeRings';
import { compassSvg } from './compass';
import { crosshairSvg } from './crosshair';
import { cornerCoordsSvg } from './cornerCoords';
import { layoutStripStack, overflowSvg } from './stripStack';
import { extentStripSvg } from './extentStrip';
import { pinStripSvg } from './pinStrip';
import { legendStripSvg } from './legendStrip';
import { lengthPillBg, lengthStripSvg } from './lengthStrip';
import { longestStripSvg } from './longestStrip';
import { densityStripSvg } from './densityStrip';
import { averageStripSvg } from './averageStrip';
import { medianStripSvg } from './medianStrip';
import { quartileStripSvg } from './quartileStrip';
import { stddevStripSvg } from './stddevStrip';
import { rangeStripSvg } from './rangeStrip';
import { p90StripSvg } from './p90Strip';
import { p10StripSvg } from './p10Strip';
import { iqrStripSvg } from './iqrStrip';
import { madStripSvg } from './madStrip';
import { trimmedMeanStripSvg } from './trimmedMeanStrip';
import { shortestStripSvg } from './shortestStrip';
import { geometricMeanStripSvg } from './geometricMeanStrip';
import { harmonicMeanStripSvg } from './harmonicMeanStrip';
import { rmsStripSvg } from './rmsStrip';
import { giniStripSvg } from './giniStrip';
import { theilStripSvg } from './theilStrip';
import { atkinsonStripSvg } from './atkinsonStrip';
import { hodgesLehmannStripSvg } from './hodgesLehmannStrip';
import { cvStripSvg } from './cvStrip';
import { skewnessStripSvg } from './skewnessStrip';
import { kurtosisStripSvg } from './kurtosisStrip';
import { trimeanStripSvg } from './trimeanStrip';
import { winsorizedMeanStripSvg } from './winsorizedMeanStrip';
import { contraharmonicMeanStripSvg } from './contraharmonicMeanStrip';
import { midhingeStripSvg } from './midhingeStrip';
import { quartileDispersionStripSvg } from './quartileDispersionStrip';
import { bowleySkewnessStripSvg } from './bowleySkewnessStrip';
import { midrangeStripSvg } from './midrangeStrip';
import { meanAbsoluteDeviationStripSvg } from './meanAbsoluteDeviationStrip';
import { pearsonSkewnessStripSvg } from './pearsonSkewnessStrip';
import { interquartileMeanStripSvg } from './interquartileMeanStrip';
import { cubicMeanStripSvg } from './cubicMeanStrip';
import { kellySkewnessStripSvg } from './kellySkewnessStrip';
import { heronianMeanStripSvg } from './heronianMeanStrip';
import { decileRatioStripSvg } from './decileRatioStrip';
import { herfindahlStripSvg } from './herfindahlStrip';
import { weightedMedianStripSvg } from './weightedMedianStrip';
import { entropyStripSvg } from './entropyStrip';
import { hooverStripSvg } from './hooverStrip';
import { palmaStripSvg } from './palmaStrip';
import { bonferroniStripSvg } from './bonferroniStrip';
import { meanLogDeviationStripSvg } from './meanLogDeviationStrip';
import { lSkewnessStripSvg } from './lSkewnessStrip';
import { lKurtosisStripSvg } from './lKurtosisStrip';
import { lCvStripSvg } from './lCvStrip';
import { mcLooneStripSvg } from './mcLooneStrip';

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
  const tf = resolveTitleFont(state);
  const { mapWidth, mapHeight } = state;
  const style = resolveThemedStyle(state);
  const textColor = style.textColor || '#FFFFFF';
  const subShadow = textShadowColorFor(style);
  const frame = `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>`;
  const halo = `stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round"`;
  const variant = normalizeMagVariant(state.magVariant);
  // 极简小字: same block, city 15px, baselines 29/42/54, rule 72 wide at y=60.
  if (variant === 'minimal') {
    const center = state.titlePos === 'center';
    const x = center ? (mapWidth / 2).toFixed(1) : (mapWidth - 16).toFixed(1);
    const anchor = center ? 'middle' : 'end';
    const ruleX1 = center ? (mapWidth / 2 - 36).toFixed(1) : (mapWidth - 16 - 72).toFixed(1);
    const ruleX2 = center ? (mapWidth / 2 + 36).toFixed(1) : (mapWidth - 16).toFixed(1);
    const coord = state.pinCoords
      ? `<text x="${x}" y="54" fill="${textColor}" fill-opacity="0.9" font-size="9" letter-spacing="1.5" font-family="${tf.cssFamily}" text-anchor="${anchor}" ${halo}>${escapeXml(state.pinCoords)}</text>`
      : '';
    return `${frame}
<text x="${x}" y="29" fill="${textColor}" font-size="15" letter-spacing="3" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" text-anchor="${anchor}" ${halo}>${escapeXml(state.cityEn)}</text>
<text x="${x}" y="42" fill="${textColor}" fill-opacity="0.95" font-size="10" font-style="italic" font-family="${tf.cssFamily}" text-anchor="${anchor}" ${halo}>${escapeXml(state.subtitle)}</text>
${coord}
<line x1="${ruleX1}" y1="60" x2="${ruleX2}" y2="60" stroke="${textColor}" stroke-opacity="0.8" stroke-width="1"/>`;
  }
  // 竖排: city letters stacked down the right edge (x centre mapWidth-26,
  // first baseline 14+fontSize, then lineHeight steps - same metrics as
  // preview/HTML via verticalTitleMetrics); subtitle + coords top-left.
  if (variant === 'vertical') {
    const m = verticalTitleMetrics(state.cityEn);
    const cx = (mapWidth - 26).toFixed(1);
    const letters = m.letters
      .map((ch, i) => `<text x="${cx}" y="${(14 + m.fontSize + i * m.lineHeight).toFixed(1)}" fill="${textColor}" font-size="${m.fontSize}" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" text-anchor="middle" ${halo}>${escapeXml(ch)}</text>`)
      .join('\n');
    const coord = state.pinCoords
      ? `<text x="16" y="38" fill="${textColor}" fill-opacity="0.9" font-size="9" letter-spacing="1.5" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.pinCoords)}</text>`
      : '';
    return `${frame}
${letters}
<text x="16" y="25" fill="${textColor}" fill-opacity="0.95" font-size="10" font-style="italic" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.subtitle)}</text>
${coord}`;
  }
  // 日期印章: double-ring stamp, centre (58,58), r 44/38, rotated -8deg.
  // Date: posterData.date, else state.stampDate (caller passes today).
  if (variant === 'stamp') {
    const date = String(state.posterData?.date || state.stampDate || '').trim();
    const coord = state.pinCoords
      ? `<text x="58" y="74" fill="${textColor}" fill-opacity="0.9" font-size="6" letter-spacing="0" font-family="${tf.cssFamily}" text-anchor="middle">${escapeXml(state.pinCoords)}</text>`
      : '';
    return `${frame}
<g transform="rotate(-8 58 58)" opacity="0.9">
<circle cx="58" cy="58" r="44" fill="none" stroke="${textColor}" stroke-width="1.5"/>
<circle cx="58" cy="58" r="38" fill="none" stroke="${textColor}" stroke-width="0.75"/>
<text x="58" y="48" fill="${textColor}" font-size="${stampCityFontSize(state.cityEn)}" letter-spacing="1" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" text-anchor="middle">${escapeXml(state.cityEn)}</text>
<line x1="34" y1="54" x2="82" y2="54" stroke="${textColor}" stroke-width="0.75"/>
<text x="58" y="66" fill="${textColor}" font-size="10" letter-spacing="1" font-family="${tf.cssFamily}" text-anchor="middle">${escapeXml(date)}</text>
${coord}
</g>`;
  }
  const center = state.titlePos === 'center';
  const x = center ? (mapWidth / 2).toFixed(1) : (mapWidth - 16).toFixed(1);
  const anchor = center ? 'middle' : 'end';
  const ruleX1 = center ? (mapWidth / 2 - 60).toFixed(1) : (mapWidth - 16 - 120).toFixed(1);
  const ruleX2 = center ? (mapWidth / 2 + 60).toFixed(1) : (mapWidth - 16).toFixed(1);
  const coord = state.pinCoords
    ? `<text x="${x}" y="65" fill="${textColor}" fill-opacity="0.9" font-size="10" letter-spacing="2" font-family="${tf.cssFamily}" text-anchor="${anchor}" stroke="${textShadowColorFor(style)}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.pinCoords)}</text>`
    : '';
  // Subtitle stroke (v13): same fix as the preview subtitle shadow - the
  // italic subtitle sat directly on dense white road networks and the
  // lines cut through the letters (Paris / Tokyo). paint-order="stroke"
  // draws the halo behind the glyphs. Colour follows the style text
  // (dark halo for light text, light halo for dark text).
  return `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>
<text x="${x}" y="38" fill="${textColor}" font-size="24" letter-spacing="4" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" text-anchor="${anchor}" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.cityEn)}</text>
<text x="${x}" y="52" fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="${tf.cssFamily}" text-anchor="${anchor}" stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${escapeXml(state.subtitle)}</text>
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
  const tf = resolveTitleFont(state);
  const { mapWidth, mapHeight } = state;
  const style = resolveThemedStyle(state);
  const textColor = style.textColor || '#FFFFFF';
  const dataLine = posterDataLine(state.posterData);
  const conv = conversionLine(state.posterData, state.conversionChoice);
  const subShadow = textShadowColorFor(style);
  const halo = `stroke="${subShadow}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round"`;
  const frame = `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>`;
  const variant = normalizeDataVariant(state.dataVariant);
  // 数据格: labelled cells from y=56, 3 per row (dataGridMetrics).
  if (variant === 'grid') {
    const cells = dataCells(state.posterData);
    const g = dataGridMetrics(cells, mapWidth);
    const cellSvg = cells.map((c, i) => {
      const cx = 16 + (i % 3) * g.cellW;
      const cy = g.top + Math.floor(i / 3) * g.rowH;
      return `<text x="${cx}" y="${cy + 9}" fill="${textColor}" fill-opacity="0.75" font-size="8" letter-spacing="2" font-family="${tf.cssFamily}" ${halo}>${escapeXml(c.label)}</text>
<text x="${cx}" y="${cy + 27}" fill="${textColor}" font-size="14" letter-spacing="1" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(c.value)}</text>`;
    }).join('\n');
    const convText = ''; // grid: no conversion line (see render.js)
    return `${frame}
<text x="16" y="34" fill="${textColor}" font-size="20" letter-spacing="3" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.cityEn)}</text>
<text x="16" y="50" fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.subtitle)}</text>
${cellSvg}
${convText}`;
  }
  // 大数字: hero metric at 34px (baseline 88), rest + conversion below.
  if (variant === 'big') {
    const { hero, restLine } = dataHero(state.posterData);
    let y = 99;
    const rest = hero && restLine
      ? wrapTextLines(restLine, 40).map((rl) => {
          const t = `<text x="16" y="${y}" fill="${textColor}" fill-opacity="0.9" font-size="11" letter-spacing="1" font-family="${tf.cssFamily}" ${halo}>${escapeXml(rl)}</text>`;
          y += 15;
          return t;
        }).join('\n')
      : '';
    const convText = hero && conv
      ? `<text x="16" y="${y}" fill="${textColor}" fill-opacity="0.85" font-size="11" letter-spacing="1" font-family="${tf.cssFamily}" ${halo}>${escapeXml(conv)}</text>`
      : '';
    const heroSvg = hero
      ? `<text x="16" y="84" fill="${textColor}" font-size="30" letter-spacing="1" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(hero.value)}</text>
<text x="16" y="62" fill="${textColor}" fill-opacity="0.75" font-size="8" letter-spacing="2" font-family="${tf.cssFamily}" ${halo}>${escapeXml(hero.label)}</text>`
      : '';
    return `${frame}
<text x="16" y="34" fill="${textColor}" font-size="20" letter-spacing="3" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.cityEn)}</text>
<text x="16" y="50" fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.subtitle)}</text>
${heroSvg}
${rest}
${convText}`;
  }
  // 标准 / 右上: same block, right variant anchored to the right edge.
  const right = variant === 'right';
  const x = right ? mapWidth - 16 : 16;
  const anchor = right ? ' text-anchor="end"' : '';
  let dy = 66;
  const data = posterDataLines(state.posterData).map((dl) => {
    const t = `<text x="${x}" y="${dy}"${anchor} fill="${textColor}" fill-opacity="0.9" font-size="11" letter-spacing="2" font-family="${tf.cssFamily}" ${halo}>${escapeXml(dl)}</text>`;
    dy += 15;
    return t;
  }).join('\n');
  const convText = conv
    ? `<text x="${x}" y="${dy}"${anchor} fill="${textColor}" fill-opacity="0.85" font-size="11" letter-spacing="1" font-family="${tf.cssFamily}" ${halo}>${escapeXml(conv)}</text>`
    : '';
  return `${frame}
<text x="${x}" y="34"${anchor} fill="${textColor}" font-size="20" letter-spacing="3" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.cityEn)}</text>
<text x="${x}" y="50"${anchor} fill="${textColor}" fill-opacity="0.95" font-size="11" font-style="italic" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.subtitle)}</text>
${data}
${convText}`;
}

// Classic title block as an SVG fragment, or '' when another template is
// selected (2026-12-13). The classic title used to be missing from the
// standalone SVG entirely - preview/PNG/HTML had it, SVG did not; now all
// four exports carry it. Geometry mirrors the preview: block top 14,
// city 26px letterSpacing 6 (baseline 40), subtitle 11px letterSpacing 4
// (baseline 60); coord variant adds coords 10px letterSpacing 2 (baseline
// 74) + rule 120 wide at y 82. Frame on every variant except standard,
// which keeps its original frameless look.
export function classicTitleSvg(state) {
  if (state.titleStyle === 'magazine' || state.titleStyle === 'data') return '';
  const tf = resolveTitleFont(state);
  const { mapWidth, mapHeight } = state;
  const style = resolveThemedStyle(state);
  const textColor = style.textColor || '#FFFFFF';
  const halo = `stroke="${textShadowColorFor(style)}" stroke-opacity="0.55" stroke-width="3" paint-order="stroke" stroke-linejoin="round"`;
  const variant = normalizeClassicVariant(state.classicVariant);
  const frame = variant === 'classic'
    ? ''
    : `<rect x="8" y="8" width="${mapWidth - 16}" height="${mapHeight - 16}" fill="none" stroke="${textColor}" stroke-opacity="0.7" stroke-width="1"/>\n`;
  const right = variant === 'right';
  const center = variant === 'center';
  const x = center ? (mapWidth / 2).toFixed(1) : right ? (mapWidth - 16).toFixed(1) : '16';
  const anchor = center ? ' text-anchor="middle"' : right ? ' text-anchor="end"' : '';
  const coord = variant === 'coord' && state.pinCoords
    ? `\n<text x="16" y="74" fill="${textColor}" fill-opacity="0.9" font-size="10" letter-spacing="2" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.pinCoords)}</text>\n<line x1="16" y1="82" x2="136" y2="82" stroke="${textColor}" stroke-opacity="0.8" stroke-width="1"/>`
    : variant === 'coord'
      ? `\n<line x1="16" y1="82" x2="136" y2="82" stroke="${textColor}" stroke-opacity="0.8" stroke-width="1"/>`
      : '';
  return `${frame}<text x="${x}" y="40"${anchor} fill="${textColor}" font-size="26" letter-spacing="6" font-weight="${tf.weightValue}" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.cityEn)}</text>
<text x="${x}" y="60"${anchor} fill="${textColor}" fill-opacity="0.9" font-size="11" letter-spacing="4" font-family="${tf.cssFamily}" ${halo}>${escapeXml(state.subtitle)}</text>${coord}`;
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
  const style = resolveThemedStyle(state);
  const textColor = style.textColor || '#FFFFFF';
  const stripStack = layoutStripStack(state, mapWidth, mapHeight, {
    extentStrip: (state) => extentStripSvg(state, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor),
    pinStrip: (state) => pinStripSvg(state, state.pinLatLng, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor),
    legendStrip: (state) => legendStripSvg(state, state.polylines, mapWidth, mapHeight, textColor),
    lengthStrip: (state) => lengthStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    longestStrip: (state) => longestStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    densityStrip: (state) => densityStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    averageStrip: (state) => averageStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    medianStrip: (state) => medianStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    quartileStrip: (state) => quartileStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    stddevStrip: (state) => stddevStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    rangeStrip: (state) => rangeStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    p90Strip: (state) => p90StripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    p10Strip: (state) => p10StripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    iqrStrip: (state) => iqrStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    madStrip: (state) => madStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    trimmedMeanStrip: (state) => trimmedMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    shortestStrip: (state) => shortestStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    geometricMeanStrip: (state) => geometricMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    harmonicMeanStrip: (state) => harmonicMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    rmsStrip: (state) => rmsStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    giniStrip: (state) => giniStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    theilStrip: (state) => theilStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    atkinsonStrip: (state) => atkinsonStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    hodgesLehmannStrip: (state) => hodgesLehmannStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    cvStrip: (state) => cvStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    skewnessStrip: (state) => skewnessStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    kurtosisStrip: (state) => kurtosisStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    trimeanStrip: (state) => trimeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    winsorizedMeanStrip: (state) => winsorizedMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    contraharmonicMeanStrip: (state) => contraharmonicMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    midhingeStrip: (state) => midhingeStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    quartileDispersionStrip: (state) => quartileDispersionStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    bowleySkewnessStrip: (state) => bowleySkewnessStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    midrangeStrip: (state) => midrangeStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    meanAbsoluteDeviationStrip: (state) => meanAbsoluteDeviationStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    pearsonSkewnessStrip: (state) => pearsonSkewnessStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    interquartileMeanStrip: (state) => interquartileMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    cubicMeanStrip: (state) => cubicMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    kellySkewnessStrip: (state) => kellySkewnessStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    heronianMeanStrip: (state) => heronianMeanStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    decileRatioStrip: (state) => decileRatioStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    herfindahlStrip: (state) => herfindahlStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    weightedMedianStrip: (state) => weightedMedianStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    entropyStrip: (state) => entropyStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    hooverStrip: (state) => hooverStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    palmaStrip: (state) => palmaStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    bonferroniStrip: (state) => bonferroniStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    meanLogDeviationStrip: (state) => meanLogDeviationStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    lSkewnessStrip: (state) => lSkewnessStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    lKurtosisStrip: (state) => lKurtosisStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    lCvStrip: (state) => lCvStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
    mcLooneStrip: (state) => mcLooneStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0),
  }, (grid) => overflowSvg(grid, textColor, lengthPillBg(textColor)));
  const bg = style.background || preset.skyColor;
  const shown = filterPolylines(polylines, style);
  // Title zone for the label nudge (v13): same geometry as the preview,
  // so map labels (peak / waters) never sit under the title block in the
  // standalone SVG either. The standalone SVG draws no title itself, but
  // it is embedded in the HTML export under the same overlay.
  const titleZone = titleZoneFor({ titleStyle: state.titleStyle, titlePos: state.titlePos, magVariant: state.magVariant, dataVariant: state.dataVariant, classicVariant: state.classicVariant, cityEn: state.cityEn, subtitle: state.subtitle, posterData: state.posterData, conversion: conversionLine(state.posterData, state.conversionChoice), mapWidth, titleFont: state.titleFont });
  const labelZones = titleLabelZones({ titleStyle: state.titleStyle, titlePos: state.titlePos, magVariant: state.magVariant, dataVariant: state.dataVariant, classicVariant: state.classicVariant, cityEn: state.cityEn, subtitle: state.subtitle, posterData: state.posterData, conversion: conversionLine(state.posterData, state.conversionChoice), mapWidth, titleFont: state.titleFont });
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
      const pos = nudgeLabelBelowTitle(w.relX * mapWidth, w.relY * mapHeight + mapOffsetY, w.label, labelZones, 3.8);
      const hw = w.label.length * 3.8;
      labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 13, y1: pos.y + 3 });
      return `<text x="${pos.x.toFixed(0)}" y="${pos.y.toFixed(0)}" fill="${textColor}" fill-opacity="0.75" font-size="13" font-style="italic" font-family="Georgia, serif" text-anchor="middle">${escapeXml(w.label)}</text>`;
    })
    .join('\n');
  const peak = preset.peak
    ? (() => {
      const pos = nudgeLabelBelowTitle(preset.peak.relX * mapWidth, preset.peak.relY * mapHeight + mapOffsetY, preset.peak.label, labelZones, 3.8);
      const hw = preset.peak.label.length * 3.8;
      labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 13, y1: pos.y + 3 });
      return `<text x="${pos.x.toFixed(0)}" y="${pos.y.toFixed(0)}" fill="${textColor}" font-size="13" font-family="Georgia, serif" text-anchor="middle">${escapeXml(preset.peak.label)}</text>`;
    })()
    : '';
  // Poster title block in the standalone SVG (P0-2): whichever template
  // is selected. Classic joined 2026-12-13 (it was missing from the SVG
  // while preview/PNG/HTML all had it).
  const titleBlock = opts.includeMagazine === false ? '' : state.titleStyle === 'magazine' ? magazineTitleSvg(state) : state.titleStyle === 'data' ? dataTitleSvg(state) : classicTitleSvg(state);
  // Pin label (v13, same pinLabelLayout as the preview; SVG base size 14):
  // single line left/right when it fits, two lines above the pin when not.
  // Glyph boxes join the avoid list, same as preview (vertical variant
  // subtitle/coords sit outside its right-edge nudge zone).
  const glyphBoxes = titleGlyphBoxes({ titleStyle: state.titleStyle, titlePos: state.titlePos, magVariant: state.magVariant, dataVariant: state.dataVariant, classicVariant: state.classicVariant, cityEn: state.cityEn, subtitle: state.subtitle, posterData: state.posterData, conversion: conversionLine(state.posterData, state.conversionChoice), mapWidth, titleFont: state.titleFont });
  const pinLabel = pinLabelLayout(pinPx, state.locationName, mapWidth, titleZone, 14, mapHeight, [...labelBoxes, ...glyphBoxes]);
  const pinLabelSvg = pinLabel.lines
    .map((l) => `<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" fill="${textColor}" font-size="${l.fontSize}" font-family="Georgia, serif" text-anchor="${l.anchor}">${escapeXml(l.text)}</text>`)
    .join('\n');
  // Route track: polyline + start/end dots, same routeLayout and
  // camera shift as the preview; drawn under pin and annotations.
  const route = routeLayout(state.route, { mapWidth, mapHeight, mapOffsetY, bbox: state.bbox || preset.data?.properties?.bbox });
  const routeSvg = route
    ? `<polyline points="${route.pointsStr}" fill="none" stroke="${route.color}" stroke-width="${route.width}" stroke-opacity="0.95" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${route.start.x.toFixed(1)}" cy="${route.start.y.toFixed(1)}" r="4" fill="#00C853" stroke="#FFFFFF" stroke-width="1.5"/><circle cx="${route.end.x.toFixed(1)}" cy="${route.end.y.toFixed(1)}" r="4" fill="${route.color}" stroke="#FFFFFF" stroke-width="1.5"/>`
    : '';
  // Custom annotations: amber dot + title, same annotationLayout and
  // camera shift as the preview; titles are user text, always escaped.
  const annotationsSvg = annotationLayout(state.annotations, { mapWidth, mapHeight, mapOffsetY })
    .map((a) => `<circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="5" fill="${ANNOTATION_DOT_COLOR}" stroke="#FFFFFF" stroke-width="1.5"/><text x="${a.labelX.toFixed(1)}" y="${a.labelY.toFixed(1)}" fill="${textColor}" font-size="12" font-weight="bold" font-family="Georgia, serif" text-anchor="${a.anchor}">${escapeXml(a.title)}</text>`)
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${mapWidth}" height="${mapHeight}" viewBox="0 0 ${mapWidth} ${mapHeight}">
<rect width="100%" height="100%" fill="${bg}" fill-opacity="${style.background ? 1 : 0.92}"/>
${lines}
${graticuleSvg(state, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, mapOffsetY, textColor)}
${rangeRingsSvg(state, state.bbox || preset.data?.properties?.bbox, preset.center?.lat, pinPx, mapWidth, mapHeight, textColor)}
${slopeLines}
${waters}
${peak}
${routeSvg}
<circle cx="${pinPx.x.toFixed(1)}" cy="${pinPx.y.toFixed(1)}" r="7" fill="#FF2D2D" stroke="#FFFFFF" stroke-width="2"/>
${pinLabelSvg}
${annotationsSvg}
<text x="16" y="${mapHeight - 14}" fill="${textColor}" fill-opacity="0.7" font-size="10" font-family="sans-serif">${escapeXml(MAP_PHOTO_ATTRIBUTION)}</text>
${slopeLegendSvg}
${titleBlock}
${frameSvg(state, mapWidth, mapHeight)}
${opts.includeWatermark === false ? '' : watermarkSvg(state, mapWidth, mapHeight)}
${opts.includeScaleBar === false ? '' : scaleBarSvg(state, state.bbox || preset.data?.properties?.bbox, preset.center?.lat, mapWidth, mapHeight, textColor)}
${crosshairSvg(state, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor)}
${cornerCoordsSvg(state, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor)}
${compassSvg(state, mapWidth, mapHeight, textColor)}
${stripStack.rows.map(({ value }) => value).join('\n')}
</svg>`;
}

// Full-page HTML: photo at the bottom, map SVG on top, same layout as the
// in-app preview. Used for the PDF export (expo-print renders this HTML).
export function buildExportHtml(state) {
  const { photoDataUri, totalWidth, totalHeight, mapHeightPx } = state;
  const tf = resolveTitleFont(state);
  const style = resolveThemedStyle(state);
  const textColor = style.textColor || '#FFFFFF';
  const magazine = state.titleStyle === 'magazine';
  const dataPoster = state.titleStyle === 'data';
  // The SVG is drawn without its own title block; the block is an HTML
  // overlay so the frame can enclose the whole map div (mapHeightPx+40,
  // same as the preview mapArea). Classic included since 2026-12-13: its
  // standalone SVG now carries the title too, so the HTML path must not
  // draw it twice.
  const mapSvg = buildMapSvg(state, { includeMagazine: false, includeWatermark: false, includeScaleBar: false });
  const photoH = totalHeight - mapHeightPx;
  const coordHtml = state.pinCoords ? `<div class="magCoord">${escapeXml(state.pinCoords)}</div>` : '';
  const dataLine = posterDataLine(state.posterData);
  const dataLineHtml = posterDataLines(state.posterData).map((dl) => `<div class="dataLine">${escapeXml(dl)}</div>`).join('');
  const conv = conversionLine(state.posterData, state.conversionChoice);
  const convHtml = conv ? `<div class="convLine">${escapeXml(conv)}</div>` : '';
  // Magazine variants (2026-12-13): HTML overlay geometry mirrors the
  // preview and magazineTitleSvg (see render.js MAGAZINE_VARIANTS).
  const magVariant = normalizeMagVariant(state.magVariant);
  const stampDate = String(state.posterData?.date || state.stampDate || '').trim();
  const vert = verticalTitleMetrics(state.cityEn);
  const magazineHtml = magVariant === 'minimal'
    ? `<div class="magFrame"></div>
  <div class="${state.titlePos === 'center' ? 'magTitleCenter' : 'magTitleRight'}">
    <div class="magCityMin">${escapeXml(state.cityEn)}</div>
    <div class="magSubMin">${escapeXml(state.subtitle)}</div>
    ${state.pinCoords ? `<div class="magCoordMin">${escapeXml(state.pinCoords)}</div>` : ''}
    <div class="magRuleMin"></div>
  </div>`
    : magVariant === 'vertical'
      ? `<div class="magFrame"></div>
  <div class="magVert" style="font-size:${vert.fontSize}px;line-height:${vert.lineHeight}px">${vert.letters.map((ch) => escapeXml(ch)).join('<br/>')}</div>
  <div class="magVertSub">${escapeXml(state.subtitle)}</div>
  ${state.pinCoords ? `<div class="magVertCoord">${escapeXml(state.pinCoords)}</div>` : ''}`
      : magVariant === 'stamp'
        ? `<div class="magFrame"></div>
  <div class="magStamp"><div class="magStampInner">
    <div class="magStampCity" style="font-size:${stampCityFontSize(state.cityEn)}px">${escapeXml(state.cityEn)}</div>
    <div class="magStampRule"></div>
    <div class="magStampDate">${escapeXml(stampDate)}</div>
    ${state.pinCoords ? `<div class="magStampCoord">${escapeXml(state.pinCoords)}</div>` : ''}
  </div></div>`
        : `<div class="magFrame"></div>
  <div class="${state.titlePos === 'center' ? 'magTitleCenter' : 'magTitleRight'}">
    <div class="magCity">${escapeXml(state.cityEn)}</div>
    <div class="magSub">${escapeXml(state.subtitle)}</div>
    ${coordHtml}
    <div class="magRule"></div>
  </div>`;
  // Data variants (2026-12-13): HTML overlay mirrors preview + SVG.
  const dataVariant = normalizeDataVariant(state.dataVariant);
  const dataCellsList = dataCells(state.posterData);
  const dataGrid = dataGridMetrics(dataCellsList, state.totalWidth);
  const dataHeroInfo = dataHero(state.posterData);
  const dataHtml = dataVariant === 'grid'
    ? `<div class="magFrame"></div>
  <div class="dataTitle">
    <div class="dataCity">${escapeXml(state.cityEn)}</div>
    <div class="dataSub">${escapeXml(state.subtitle)}</div>
    <div class="dataGrid" style="width:${dataGrid.width}px">${dataCellsList.map((c) => `<div class="dataCell" style="width:${dataGrid.cellW}px"><div class="dataCellLabel">${escapeXml(c.label)}</div><div class="dataCellValue">${escapeXml(c.value)}</div></div>`).join('')}</div>
  </div>`
    : dataVariant === 'big'
      ? `<div class="magFrame"></div>
  <div class="dataTitle">
    <div class="dataCity">${escapeXml(state.cityEn)}</div>
    <div class="dataSub">${escapeXml(state.subtitle)}</div>
    ${dataHeroInfo.hero ? `<div class="dataHeroLabel">${escapeXml(dataHeroInfo.hero.label)}</div><div class="dataHero">${escapeXml(dataHeroInfo.hero.value)}</div>` : ''}
    ${wrapTextLines(dataHeroInfo.restLine, 40).map((rl) => `<div class="dataLine">${escapeXml(rl)}</div>`).join('')}
    ${dataHeroInfo.hero ? convHtml : ''}
  </div>`
      : `<div class="magFrame"></div>
  <div class="${dataVariant === 'right' ? 'dataTitleRight' : 'dataTitle'}">
    <div class="dataCity">${escapeXml(state.cityEn)}</div>
    <div class="dataSub">${escapeXml(state.subtitle)}</div>
    ${dataLineHtml}
    ${convHtml}
  </div>`;
  // Classic variants (2026-12-13): HTML overlay mirrors preview + SVG.
  // Standard keeps the original frameless block; right/center/coord add
  // the thin frame, coord adds coords + rule.
  const classicVariant = normalizeClassicVariant(state.classicVariant);
  const classicHtml = classicVariant === 'right'
    ? `<div class="magFrame"></div>
  <div class="titleRight"><div class="titleIn">${escapeXml(state.cityEn)}</div><div class="subIn">${escapeXml(state.subtitle)}</div></div>`
    : classicVariant === 'center'
      ? `<div class="magFrame"></div>
  <div class="titleCenter"><div class="titleIn">${escapeXml(state.cityEn)}</div><div class="subIn">${escapeXml(state.subtitle)}</div></div>`
      : classicVariant === 'coord'
        ? `<div class="magFrame"></div>
  <div class="title">${escapeXml(state.cityEn)}</div>
  <div class="sub">${escapeXml(state.subtitle)}</div>
  ${state.pinCoords ? `<div class="classicCoord">${escapeXml(state.pinCoords)}</div>` : ''}
  <div class="classicRule"></div>`
        : `<div class="title">${escapeXml(state.cityEn)}</div>
  <div class="sub">${escapeXml(state.subtitle)}</div>`;
  const titleHtml = magazine
    ? magazineHtml
    : dataPoster
      ? dataHtml
      : classicHtml;
  // Classic title geometry (v13): the HTML overlay used to be much bigger
  // than the preview title (34px / top 28 vs preview 26px / top 14), so
  // labels nudged clear of the preview title could still sit under the
  // PDF title. Now it matches the preview, and the label nudge zone
  // (titleZoneFor, y1 66) covers it. Subtitles get the same halo as the
  // preview (text-shadow), so dense white roads stop cutting through
  // the letters in Paris / Tokyo.
  const subShadow = textShadowColorFor(style);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0} body{width:${totalWidth}px;height:${totalHeight}px;position:relative;overflow:hidden;font-family:${tf.cssFamily}}
  .photo{position:absolute;left:0;bottom:0;width:${totalWidth}px;height:${photoH + 40}px;object-fit:cover}
  .map{position:absolute;left:0;top:0;width:${totalWidth}px;height:${mapHeightPx + 40}px}
  .title{position:absolute;left:16px;top:14px;color:${textColor};letter-spacing:6px;font-size:26px;font-weight:${tf.weightValue};text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .sub{position:absolute;left:16px;top:50px;color:${textColor};letter-spacing:4px;font-size:11px;opacity:.9;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .titleRight{position:absolute;right:16px;top:14px;text-align:right;color:${textColor}}
  .titleCenter{position:absolute;left:0;right:0;top:14px;text-align:center;color:${textColor}}
  .titleIn{letter-spacing:6px;font-size:26px;font-weight:${tf.weightValue};text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .subIn{letter-spacing:4px;font-size:11px;opacity:.9;margin-top:4px;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .classicCoord{position:absolute;left:16px;top:64px;color:${textColor};letter-spacing:2px;font-size:10px;opacity:.9;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .classicRule{position:absolute;left:16px;top:82px;width:120px;height:1px;background:${textColor};opacity:.8}
  .magFrame{position:absolute;left:8px;top:8px;width:${totalWidth - 16}px;height:${mapHeightPx + 40 - 16}px;border:1px solid ${textColor};opacity:.7}
  .magTitleRight{position:absolute;right:16px;top:14px;text-align:right;color:${textColor}}
  .magTitleCenter{position:absolute;left:0;right:0;top:12px;text-align:center;color:${textColor}}
  .magCity{font-size:24px;letter-spacing:4px;font-weight:${tf.weightValue}}
  .magSub{font-size:11px;font-style:italic;margin-top:3px;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magCoord{font-size:10px;letter-spacing:2px;margin-top:3px;opacity:.9}
  .magRule{width:120px;height:1px;background:${textColor};margin:6px 0 0 auto;opacity:.8}
  .magTitleCenter .magRule{margin:6px auto 0}
  .magCityMin{font-size:15px;letter-spacing:3px;font-weight:${tf.weightValue};text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magSubMin{font-size:10px;font-style:italic;margin-top:3px;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magCoordMin{font-size:9px;letter-spacing:1.5px;margin-top:2px;opacity:.9}
  .magRuleMin{width:72px;height:1px;background:${textColor};margin:5px 0 0 auto;opacity:.8}
  .magTitleCenter .magRuleMin{margin:5px auto 0}
  .magVert{position:absolute;right:14px;top:14px;width:24px;text-align:center;color:${textColor};font-weight:${tf.weightValue};text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magVertSub{position:absolute;left:16px;top:14px;color:${textColor};font-size:10px;font-style:italic;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .magVertCoord{position:absolute;left:16px;top:29px;color:${textColor};font-size:9px;letter-spacing:1.5px;opacity:.9}
  .magStamp{position:absolute;left:14px;top:14px;width:88px;height:88px;border:1.5px solid ${textColor};border-radius:50%;opacity:.9;transform:rotate(-8deg);color:${textColor};text-align:center;box-sizing:border-box}
  .magStampInner{position:absolute;left:5px;top:5px;right:5px;bottom:5px;border:.75px solid ${textColor};border-radius:50%;padding-top:16px;box-sizing:border-box}
  .magStampCity{font-size:11px;letter-spacing:1px;font-weight:${tf.weightValue};white-space:nowrap}
  .magStampRule{width:48px;height:.75px;background:${textColor};margin:5px auto}
  .magStampDate{font-size:10px;letter-spacing:1px}
  .magStampCoord{font-size:6px;letter-spacing:0;opacity:.9;margin-top:2px;white-space:nowrap}
  .dataTitle{position:absolute;left:16px;top:14px;color:${textColor}}
  .dataCity{font-size:20px;letter-spacing:3px;font-weight:${tf.weightValue};text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataSub{font-size:11px;font-style:italic;margin-top:4px;opacity:.95;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataLine{font-size:11px;letter-spacing:2px;margin-top:4px;opacity:.9;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .convLine{font-size:11px;letter-spacing:1px;margin-top:4px;opacity:.85;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataTitleRight{position:absolute;right:16px;top:14px;color:${textColor};text-align:right}
  .dataGrid{display:flex;flex-wrap:wrap;margin-top:4px}
  .dataCell{height:28px;box-sizing:border-box}
  .dataCellLabel{font-size:8px;letter-spacing:2px;opacity:.75;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataCellValue{font-size:14px;letter-spacing:1px;font-weight:${tf.weightValue};margin-top:2px;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataHeroLabel{font-size:8px;letter-spacing:2px;opacity:.75;margin-top:4px;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  .dataHero{font-size:30px;letter-spacing:1px;font-weight:${tf.weightValue};line-height:34px;text-shadow:0 1px 3px ${subShadow}, 0 0 2px ${subShadow}}
  </style></head><body>
  ${photoDataUri ? `<img class="photo" src="${photoDataUri}"/>` : `<div class="photo" style="background:#888"></div>`}
  <div class="map">${mapSvg}</div>
  ${titleHtml}
  ${frameHtml(state, totalWidth, totalHeight)}
  ${watermarkHtml(state, totalWidth, totalHeight)}
  ${scaleBarHtml(state, state.bbox || state.preset?.data?.properties?.bbox, state.preset?.center?.lat, totalWidth, mapHeightPx + 40, textColor)}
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

// Turn bundled / downloaded GeoJSON LineStrings into SVG polyline point strings.
// Pure local math, no network. Kinds: coast (widest), major, minor (thinnest),
// contour (real elevation lines from Copernicus WorldDEM-30 via gdal_contour;
// only drawn when the active style has contour: true, i.e. topo).
import { project } from './projection';
import { getStyle } from './styles';
import { titleWidthFactor } from './titleFont';

export function linesToPolylines(geojson, width, height, offsetY = 0) {
  const bbox = geojson?.properties?.bbox;
  if (!bbox || !Array.isArray(geojson?.features)) return [];
  const out = [];
  for (const f of geojson.features) {
    if (f?.geometry?.type !== 'LineString') continue;
    const coords = f.geometry.coordinates || [];
    if (coords.length < 2) continue;
    const pts = coords
      .map(([lng, lat]) => project(lng, lat, bbox, width, height))
      .map((p) => ({ x: p.x, y: p.y + offsetY }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) continue;
    // Drop consecutive duplicates after rounding to 0.5px (keeps SVG small).
    const clean = [pts[0]];
    for (const p of pts.slice(1)) {
      const last = clean[clean.length - 1];
      if (Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) continue;
      clean.push(p);
    }
    if (clean.length < 2) continue;
    out.push({
      kind: f.properties?.kind || 'minor',
      name: f.properties?.name || '',
      index: f.properties?.index === true,
      points: clean.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    });
  }
  return out;
}

// Style-aware rendering. `style` is a MAP_PHOTO_STYLES entry (or its id).
// Kept separate from linesToPolylines so preview and export share them.
export function resolveStyle(style) {
  return typeof style === 'string' ? getStyle(style) : style || getStyle('grid');
}

export function filterPolylines(polylines, style) {
  const s = resolveStyle(style);
  return polylines.filter((l) => {
    // Real contours only in styles that opt in (topo); other styles never draw them.
    if (l.kind === 'contour' && !s.contour) return false;
    if (!s.showMinor && l.kind === 'minor') return false;
    return true;
  });
}

export function lineColorFor(style, kind) {
  const s = resolveStyle(style);
  return s.lineColors?.[kind] || s.lineColors?.minor || '#FFFFFF';
}

export function lineWidthFor(style, kind, index) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.widths?.coast ?? 1.2;
  if (kind === 'major') return s.widths?.major ?? 0.9;
  if (kind === 'contour') return index ? (s.widths?.contourIndex ?? 0.9) : (s.widths?.contour ?? 0.5);
  return s.widths?.minor ?? 0.6;
}

export function lineOpacityFor(style, kind, index) {
  const s = resolveStyle(style);
  if (kind === 'coast') return s.opacities?.coast ?? 0.95;
  if (kind === 'major') return s.opacities?.major ?? 0.85;
  if (kind === 'contour') return index ? (s.opacities?.contourIndex ?? 0.8) : (s.opacities?.contour ?? 0.55);
  return s.opacities?.minor ?? 0.6;
}

// Backwards-compatible helpers (default grid style, white lines).
export function lineStrokeWidth(kind, night) {
  if (kind === 'coast') return night ? 1.4 : 1.2;
  if (kind === 'major') return night ? 1.0 : 0.9;
  return night ? 0.7 : 0.6;
}

export function lineOpacity(kind) {
  if (kind === 'coast') return 0.95;
  if (kind === 'major') return 0.85;
  return 0.6;
}

// Schematic contour rings (topo style only). These are NOT real elevation
// data: OSM has no contours. They are the fallback for presets that do not
// yet have real contour data (P4 builds real contours from Copernicus
// WorldDEM-30 with gdal_contour on the build machine; when a preset has
// kind:"contour" features, the screen draws those instead and hides these
// rings). The rings are deterministic wobbly closed curves seeded by the
// preset id, so preview and export always match. They are labelled on
// screen and in the README as schematic, never as measured elevation.
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

export function contourRings(width, height, seedStr) {
  if (!width || !height) return [];
  const seed = hashSeed(String(seedStr || 'map'));
  const rnd = (n) => { const x = Math.sin(seed + n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const rings = [];
  for (let c = 0; c < 3; c++) {
    const cx = width * (0.2 + rnd(c * 3) * 0.6);
    const cy = height * (0.25 + rnd(c * 3 + 1) * 0.5);
    const base = Math.min(width, height) * (0.1 + rnd(c * 3 + 2) * 0.08);
    const phase = rnd(c * 7) * Math.PI * 2;
    for (let k = 1; k <= 4; k++) {
      const r = base * k * 0.55;
      const pts = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = 1 + 0.22 * Math.sin(3 * a + phase + k) + 0.12 * Math.sin(5 * a + phase * 2);
        pts.push(`${(cx + Math.cos(a) * r * wob).toFixed(1)},${(cy + Math.sin(a) * r * wob * 0.8).toFixed(1)}`);
      }
      rings.push(pts.join(' '));
    }
  }
  return rings;
}

// ---------------------------------------------------------------------------
// Layout helpers (v13, 2026-12-07): keep map labels out of the title block,
// keep the pin label inside the right edge, and keep subtitles readable on
// dense road networks. Preview (MapPhotoScreen.js) and export (exporter.js)
// share these so PNG / PDF / SVG / HTML all lay out the same way.
// ---------------------------------------------------------------------------

// Poster data line (P0-2, minimalist data template). Fields are user
// input - presets carry no distance / elevation / date - so empty fields
// are dropped and a half-filled line still reads cleanly. A trailing unit
// typed by the user ("12.5 KM", "850M") is normalised, never doubled.
export function posterDataLine({ distance, climb, altitude, date, weather, calories } = {}) {
  const parts = [];
  const d = String(distance ?? '').trim().replace(/\s*(km|公里)\s*$/i, '');
  if (d) parts.push(`${d} KM`);
  const c = String(climb ?? '').trim().replace(/\s*(m|米)\s*$/i, '');
  if (c) parts.push(`爬升 ${c} M`);
  const a = String(altitude ?? '').trim().replace(/\s*(m|米)\s*$/i, '');
  if (a) parts.push(`海拔 ${a} M`);
  const dt = String(date ?? '').trim();
  if (dt) parts.push(dt);
  const w = String(weather ?? '').trim();
  if (w) parts.push(w);
  const cal = String(calories ?? '').trim().replace(/\s*(kcal|大卡)\s*$/i, '');
  if (cal) parts.push(`消耗 ${cal} KCAL`);
  return parts.join(' · ');
}

// Data line wrapped into display lines (2026-12-13): with six fields
// filled the single line overflows the map width (preview wrapped it
// silently, SVG would run off the edge). Greedy-wrap the parts at
// ~36 chars so preview / SVG / HTML break at the same place.
export function wrapTextLines(text, maxChars = 36) {
  const parts = String(text || '').split(' · ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (const part of parts) {
    const next = cur ? `${cur} · ${part}` : part;
    if (cur && next.length > maxChars) { lines.push(cur); cur = part; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function posterDataLines(posterData = {}, maxChars = 36) {
  return wrapTextLines(posterDataLine(posterData), maxChars);
}

// Data title variants (2026-12-13): the minimalist data template gains
// three switchable variants beside the standard left-top block, mirroring
// the magazine variants. All fields are user input only - altitude and
// weather included; empty fields are dropped everywhere, nothing is
// invented or defaulted (no fake weather, no preset elevation).
// - grid 数据格: filled fields as labelled cells (max 3 per row).
// - big 大数字: first filled metric (distance > climb > altitude >
//   calories > date > weather) set large, the rest on one small line.
// - right 右上: standard block mirrored to the top-right.
// Unknown / missing variant = 'classic', so old state renders as before.
export const DATA_VARIANTS = [
  { id: 'classic', label: '标准' },
  { id: 'grid', label: '数据格' },
  { id: 'big', label: '大数字' },
  { id: 'right', label: '右上' },
];

export function normalizeDataVariant(v) {
  return DATA_VARIANTS.some((m) => m.id === v) ? v : 'classic';
}

// Filled data fields as labelled cells, in display order. Values carry
// their unit; a unit typed by the user is normalised, never doubled.
export function dataCells(posterData = {}) {
  const cells = [];
  const push = (key, label, raw, unitRe, unit) => {
    const v = String(raw ?? '').trim().replace(unitRe, '');
    if (v) cells.push({ key, label, value: unit ? `${v} ${unit}` : v });
  };
  push('distance', '里程', posterData.distance, /\s*(km|公里)\s*$/i, 'KM');
  push('climb', '爬升', posterData.climb, /\s*(m|米)\s*$/i, 'M');
  push('altitude', '海拔', posterData.altitude, /\s*(m|米)\s*$/i, 'M');
  push('calories', '消耗', posterData.calories, /\s*(kcal|大卡)\s*$/i, 'KCAL');
  push('date', '日期', posterData.date, /$^/, '');
  push('weather', '天气', posterData.weather, /$^/, '');
  return cells;
}

// Grid variant metrics: cells start at y=54 (below city/sub), 3 per row,
// row height 28 - compact so two rows + pin label still fit the shortest
// 4:3 map (166px); the conversion line is not shown in grid (cells are
// already dense), same in preview / SVG / HTML.
export function dataGridMetrics(cells, mapWidth) {
  const n = (cells || []).length;
  const cols = Math.max(1, Math.min(n, 3));
  const rows = n ? Math.ceil(n / 3) : 0;
  const cellW = Math.min(124, Math.floor(((mapWidth || 402) - 32) / cols));
  return { cols, rows, cellW, width: cols * cellW, top: 54, rowH: 28, height: rows * 28 };
}

// Big-number variant: hero cell + remaining cells as one small line
// (label + value, same wording as the cells).
export function dataHero(posterData = {}) {
  const cells = dataCells(posterData);
  if (!cells.length) return { hero: null, restLine: '' };
  const hero = cells[0];
  const restLine = cells.slice(1).map((c) => `${c.label} ${c.value}`).join(' · ');
  return { hero, restLine };
}

// Magazine title variants (2026-12-13): the magazine template gains
// three switchable variants beside the standard block. All geometry
// below is shared by preview (MapPhotoScreen.js), SVG and HTML/PDF
// (exporter.js); PNG is a view-shot of the preview, so it matches by
// construction. Unknown / missing variant = 'classic' (the original
// block), so old state renders exactly as before.
// - minimal 极简小字: same right/center block, city 15px, rule 72.
// - vertical 竖排: city letters stacked down the right edge (spaces
//   dropped), subtitle + coords small at top-left. Line height adapts
//   to name length so the column never exceeds ~117px (short 4:3 maps
//   are 166px tall; the pin camera shift must still be able to clear
//   the column bottom).
// - stamp 日期印章: double-ring circular stamp top-left (diameter 88,
//   centre 58,58, rotated -8deg) with city / date / coords inside.
//   Date comes from posterData.date, else the caller passes today.
export const MAGAZINE_VARIANTS = [
  { id: 'classic', label: '标准' },
  { id: 'minimal', label: '极简小字' },
  { id: 'vertical', label: '竖排' },
  { id: 'stamp', label: '日期印章' },
];

export function normalizeMagVariant(v) {
  return MAGAZINE_VARIANTS.some((m) => m.id === v) ? v : 'classic';
}

// Classic title variants (2026-12-13): the classic template was the last
// one without variants, a frame, a coords line, or a title in the
// standalone SVG (preview/PNG/HTML had it, SVG did not). It now mirrors
// the magazine/data pattern. Typography stays classic (city 26px
// letterSpacing 6, subtitle 11px letterSpacing 4, top 14, left 16):
// - classic 标准: the original block, unchanged, still frameless.
// - right 右上: standard block mirrored to the top-right, with frame.
// - center 居中: standard block centred at the top, with frame.
// - coord 坐标横线: standard block + pin coords + thin rule, with frame
//   (coords baseline 74, rule y 82 - same rhythm as magazine, classic
//   type sizes). Coords come from the pin, nothing is invented.
// Unknown / missing variant = 'classic', so old state renders as before.
export const CLASSIC_VARIANTS = [
  { id: 'classic', label: '标准' },
  { id: 'right', label: '右上' },
  { id: 'center', label: '居中' },
  { id: 'coord', label: '坐标横线' },
];

export function normalizeClassicVariant(v) {
  return CLASSIC_VARIANTS.some((m) => m.id === v) ? v : 'classic';
}

// Vertical variant metrics: letters (spaces dropped), line height and
// font size. Column top is 14; height = letters * lineHeight <= 117.
export function verticalTitleMetrics(cityEn) {
  const letters = String(cityEn || '').replace(/\s+/g, '').split('');
  const n = Math.max(letters.length, 1);
  // Names up to 12 letters keep the original sizing; longer names
  // (e.g. BURGLENGENFELD, 14; SCHILLINGSFUERST, 16;
  // WINDISCHESCHENBACH, 18) shrink further so the column (<=112px)
  // still fits the shortest (4:3) map instead of overflowing it.
  // (The old <=14 branch floored lineHeight at 9, so a 14-letter
  // name made a 126px column and overflowed.)
  const lineHeight = n <= 12
    ? Math.max(9, Math.min(16, Math.floor(110 / n)))
    : Math.max(5, Math.floor(112 / n));
  return { letters, lineHeight, fontSize: lineHeight - 2, height: n * lineHeight };
}

// Stamp variant city font size: long names shrink so the single line
// fits the 88px disc (inner chord ~76px). Shared by preview/SVG/HTML.
export function stampCityFontSize(cityEn) {
  const n = String(cityEn || '').length;
  if (n > 11) return 8;
  if (n > 8) return 9;
  if (n > 6) return 10;
  return 11;
}

// Title block zone, in map px (top is always 0). Width is estimated from
// the city name: classic 26px Georgia + 6 letterSpacing (~22px/char),
// magazine 24px Georgia + 4 letterSpacing (~19px/char). Height covers
// city + subtitle (+ coords + rule for magazine).
// Classic (preview): top 14, city ~31px, sub at ~49-63 -> y1 66.
// Magazine (preview + SVG): top 14, city ~29, sub, coord, rule -> y1 86.
// Magazine minimal: city 15px (~12px/char), baselines 29/42/54, rule 60 -> y1 66.
// Magazine vertical: right-edge column zone; subtitle/coords top-left
// are a second label-nudge zone (titleLabelZones), not the pin zone -
 // a full-width pin zone broke the pin-label drop rows on 4:3.
// Magazine stamp: circle top-left -> zone x 0..110, y1 108.
// Data (P0-2, preview + SVG): top 14, city 20px, sub 11px, data 11px -> y1 76; P1-2 adds one conversion line (+15) -> y1 91.
export function titleZoneFor({ titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, conversion, mapWidth, titleFont }) {
  const name = String(cityEn || '');
  // Wider title faces (Courier/Avenir) widen the zone so labels still
  // nudge clear; Georgia factor is 1, old geometry unchanged.
  const wf = titleWidthFactor(titleFont);
  if (titleStyle === 'magazine') {
    const variant = normalizeMagVariant(magVariant);
    if (variant === 'minimal') {
      const w = (name.length * 12 * wf) + 32;
      if (titlePos === 'center') {
        return { x0: mapWidth / 2 - w / 2, x1: mapWidth / 2 + w / 2, y1: 66 };
      }
      return { x0: mapWidth - w, x1: mapWidth, y1: 66 };
    }
    if (variant === 'vertical') {
      const m = verticalTitleMetrics(name);
      return { x0: mapWidth - 48, x1: mapWidth, y1: 14 + m.height + 6 };
    }
    if (variant === 'stamp') {
      return { x0: 0, x1: 110, y1: 108 };
    }
    const w = (name.length * 19 * wf) + 32;
    if (titlePos === 'center') {
      return { x0: mapWidth / 2 - w / 2, x1: mapWidth / 2 + w / 2, y1: 86 };
    }
    return { x0: mapWidth - w, x1: mapWidth, y1: 86 };
  }
  if (titleStyle === 'data') {
    const dataLine = posterDataLine(posterData);
    const conv = String(conversion || '');
    const variant = normalizeDataVariant(dataVariant);
    if (variant === 'grid') {
      const g = dataGridMetrics(dataCells(posterData), mapWidth);
      const w = Math.max((name.length * 17 * wf), (String(subtitle || '').length * 9 * wf), g.width, conv.length * 8) + 32;
      const y1 = g.rows ? g.top + g.height + 2 : 56;
      return { x0: 0, x1: Math.min(w, mapWidth), y1 };
    }
    if (variant === 'big') {
      const { hero, restLine } = dataHero(posterData);
      if (!hero) return { x0: 0, x1: Math.max((name.length * 17 * wf), (String(subtitle || '').length * 9 * wf)) + 32, y1: 56 };
      const restLines = wrapTextLines(restLine, 40).length;
      const w = Math.max((name.length * 17 * wf), hero.value.length * 18, ...wrapTextLines(restLine, 40).map((l) => l.length * 8.5), conv.length * 8) + 32;
      let y1 = 88 + restLines * 15;
      if (conv) y1 += 15;
      return { x0: 0, x1: Math.min(w, mapWidth), y1 };
    }
    const lines = posterDataLines(posterData);
    const w = Math.max((name.length * 17 * wf), (String(subtitle || '').length * 9 * wf), ...lines.map((l) => l.length * 9), conv.length * 8) + 32;
    const y1 = 61 + Math.max(lines.length, 1) * 15 + (conv ? 15 : 0);
    if (variant === 'right') return { x0: Math.max(0, mapWidth - w), x1: mapWidth, y1 };
    return { x0: 0, x1: Math.min(w, mapWidth), y1 };
  }
  // Classic variants: standard keeps the original zone exactly; the new
  // variants size to the wider of city / subtitle so labels nudge clear.
  const variant = normalizeClassicVariant(classicVariant);
  if (variant === 'classic') {
    const w = 16 + (name.length * 22 * wf) + 16;
    return { x0: 0, x1: w, y1: 66 };
  }
  const w = Math.max((name.length * 22 * wf), (String(subtitle || '').length * 9.5 * wf), variant === 'coord' ? 126 : 0) + 32;
  if (variant === 'right') return { x0: Math.max(0, mapWidth - w), x1: mapWidth, y1: 66 };
  if (variant === 'center') return { x0: mapWidth / 2 - w / 2, x1: mapWidth / 2 + w / 2, y1: 66 };
  return { x0: 0, x1: Math.min(w, mapWidth), y1: 88 };
}

// Zones map labels (peak / water) must nudge below: the title zone,
// plus for the vertical variant the subtitle/coords block top-left
// (simulator screenshot: Wutong Mountain over the subtitle). The pin
// label still uses the single title zone + glyph avoid boxes.
export function titleLabelZones(args) {
  const zones = [titleZoneFor(args)];
  if (args.titleStyle === 'magazine' && normalizeMagVariant(args.magVariant) === 'vertical') {
    zones.push({ x0: 0, x1: 190, y1: 44 });
  }
  return zones;
}

// Actual glyph boxes of the title lines (preview geometry), in map px.
// The coarse titleZone above is for nudging map labels; these tighter
// boxes decide whether the red pin itself would sit on title text.
// Widths are the same per-char estimates titleZoneFor uses.
export function titleGlyphBoxes({ titleStyle, titlePos, magVariant, dataVariant, classicVariant, cityEn, subtitle, posterData, conversion, mapWidth, titleFont }) {
  const wf = titleWidthFactor(titleFont);
  const boxes = [];
  const line = (x0, x1, y0, y1, what) => boxes.push({ x0, x1, y0, y1, what });
  const name = String(cityEn || '');
  const sub = String(subtitle || '');
  if (titleStyle === 'magazine' && normalizeMagVariant(magVariant) === 'minimal') {
    const cityW = (name.length * 12 * wf);
    const subW = (sub.length * 6 * wf);
    const coordW = 104;
    if (titlePos === 'center') {
      line(mapWidth / 2 - cityW / 2, mapWidth / 2 + cityW / 2, 14, 30, 'city');
      line(mapWidth / 2 - subW / 2, mapWidth / 2 + subW / 2, 33, 43, 'sub');
      line(mapWidth / 2 - coordW / 2, mapWidth / 2 + coordW / 2, 46, 55, 'coord');
      line(mapWidth / 2 - 36, mapWidth / 2 + 36, 59, 61, 'rule');
    } else {
      line(mapWidth - 16 - cityW, mapWidth - 16, 14, 30, 'city');
      line(mapWidth - 16 - subW, mapWidth - 16, 33, 43, 'sub');
      line(mapWidth - 16 - coordW, mapWidth - 16, 46, 55, 'coord');
      line(mapWidth - 88, mapWidth - 16, 59, 61, 'rule');
    }
  } else if (titleStyle === 'magazine' && normalizeMagVariant(magVariant) === 'vertical') {
    const m = verticalTitleMetrics(name);
    // Stacked city column on the right edge + small sub/coord top-left.
    line(mapWidth - 38, mapWidth - 14, 14, 14 + m.height, 'city');
    line(16, 16 + (sub.length * 6 * wf), 14, 25, 'sub');
    line(16, 16 + 104, 28, 38, 'coord');
  } else if (titleStyle === 'magazine' && normalizeMagVariant(magVariant) === 'stamp') {
    // Whole stamp disc (rotation ignored: bounding box is the safe side).
    line(14, 102, 14, 102, 'stamp');
  } else if (titleStyle === 'magazine') {
    const cityW = (name.length * 19 * wf);
    const subW = (sub.length * 6.5 * wf);
    const coordW = 126;
    if (titlePos === 'center') {
      line(mapWidth / 2 - cityW / 2, mapWidth / 2 + cityW / 2, 12, 38, 'city');
      line(mapWidth / 2 - subW / 2, mapWidth / 2 + subW / 2, 41, 52, 'sub');
      line(mapWidth / 2 - coordW / 2, mapWidth / 2 + coordW / 2, 55, 65, 'coord');
      line(mapWidth / 2 - 60, mapWidth / 2 + 60, 71, 73, 'rule');
    } else {
      line(mapWidth - 16 - cityW, mapWidth - 16, 14, 38, 'city');
      line(mapWidth - 16 - subW, mapWidth - 16, 41, 52, 'sub');
      line(mapWidth - 16 - coordW, mapWidth - 16, 55, 65, 'coord');
      line(mapWidth - 136, mapWidth - 16, 71, 73, 'rule');
    }
  } else if (titleStyle === 'data' && normalizeDataVariant(dataVariant) === 'grid') {
    line(16, 16 + (name.length * 17 * wf), 14, 34, 'city');
    line(16, 16 + (sub.length * 6.5 * wf), 39, 50, 'sub');
    const cells = dataCells(posterData);
    const g = dataGridMetrics(cells, mapWidth);
    cells.forEach((c, i) => {
      const cx = 16 + (i % 3) * g.cellW;
      const cy = g.top + Math.floor(i / 3) * g.rowH;
      line(cx, cx + g.cellW - 8, cy, cy + 26, `cell-${c.key}`);
    });
  } else if (titleStyle === 'data' && normalizeDataVariant(dataVariant) === 'big') {
    line(16, 16 + (name.length * 17 * wf), 14, 34, 'city');
    line(16, 16 + (sub.length * 6.5 * wf), 39, 50, 'sub');
    const { hero, restLine } = dataHero(posterData);
    if (hero) {
      line(16, 16 + hero.value.length * 18, 56, 86, 'hero');
      let y = 88;
      for (const rl of wrapTextLines(restLine, 40)) { line(16, 16 + rl.length * 8.5, y, y + 11, 'data'); y += 15; }
      const conv = String(conversion || '');
      if (conv) line(16, 16 + conv.length * 8, y, y + 11, 'conversion');
    }
  } else if (titleStyle === 'data' && normalizeDataVariant(dataVariant) === 'right') {
    const conv = String(conversion || '');
    line(mapWidth - 16 - (name.length * 17 * wf), mapWidth - 16, 14, 34, 'city');
    line(mapWidth - 16 - (sub.length * 6.5 * wf), mapWidth - 16, 39, 50, 'sub');
    let y = 55;
    for (const dl of posterDataLines(posterData)) { line(mapWidth - 16 - dl.length * 8.5, mapWidth - 16, y, y + 11, 'data'); y += 15; }
    if (conv) line(mapWidth - 16 - conv.length * 8, mapWidth - 16, y, y + 11, 'conversion');
  } else if (titleStyle === 'data') {
    line(16, 16 + (name.length * 17 * wf), 14, 34, 'city');
    line(16, 16 + (sub.length * 6.5 * wf), 39, 50, 'sub');
    let y = 55;
    for (const dl of posterDataLines(posterData)) { line(16, 16 + dl.length * 8.5, y, y + 11, 'data'); y += 15; }
    const conv = String(conversion || '');
    if (conv) line(16, 16 + conv.length * 8, y, y + 11, 'conversion');
  } else if (normalizeClassicVariant(classicVariant) === 'right') {
    line(mapWidth - 16 - (name.length * 22 * wf), mapWidth - 16, 14, 40, 'city');
    line(mapWidth - 16 - (sub.length * 9.5 * wf), mapWidth - 16, 49, 60, 'sub');
  } else if (normalizeClassicVariant(classicVariant) === 'center') {
    line(mapWidth / 2 - (name.length * 11 * wf), mapWidth / 2 + (name.length * 11 * wf), 14, 40, 'city');
    line(mapWidth / 2 - (sub.length * 4.75 * wf), mapWidth / 2 + (sub.length * 4.75 * wf), 49, 60, 'sub');
  } else if (normalizeClassicVariant(classicVariant) === 'coord') {
    line(16, 16 + (name.length * 22 * wf), 14, 40, 'city');
    line(16, 16 + (sub.length * 9.5 * wf), 49, 60, 'sub');
    line(16, 16 + 126, 64, 76, 'coord');
    line(16, 16 + 120, 80, 84, 'rule');
  } else {
    line(16, 16 + (name.length * 22 * wf), 14, 40, 'city');
    line(16, 16 + (sub.length * 9.5 * wf), 49, 60, 'sub');
  }
  return boxes;
}

// Vertical camera shift for the whole map layer (P2, 2026-12-12): many
// default pins sit in the upper half of the bbox, so on short maps
// (4:3 / 1:1) the red pin landed on the title text (the known
// "pin covers the date tail" case). Instead of moving the pin (it is
// geographic truth) or shrinking the title, shift the rendered map
// down just enough that the pin circle clears every title glyph box.
// Capped so the pin stays inside the map; 0 when already clear.
export function mapOffsetYForPin(pinPx, glyphBoxes, mapHeight) {
  const cap = Math.max(0, mapHeight - 24 - pinPx.y);
  let dy = 0;
  // Iterate: shifting clear of one title line can land the pin on the
  // next line down (city -> coord -> rule), so re-check at the new y.
  for (let i = 0; i < 8; i += 1) {
    const pinBox = { x0: pinPx.x - 9, x1: pinPx.x + 9, y0: pinPx.y + dy - 9, y1: pinPx.y + dy + 9 };
    let next = dy;
    for (const g of glyphBoxes || []) {
      const overlaps = pinBox.x0 < g.x1 && pinBox.x1 > g.x0 && pinBox.y0 < g.y1 && pinBox.y1 > g.y0;
      if (overlaps) next = Math.max(next, g.y1 + 12 - pinPx.y);
    }
    if (next === dy) break;
    dy = next;
  }
  return Math.min(dy, cap);
}

// Translate an SVG points string vertically (schematic contour rings).
export function translatePoints(points, dy) {
  if (!dy) return points;
  return String(points)
    .split(' ')
    .map((pair) => {
      const [x, y] = pair.split(',');
      return `${x},${(parseFloat(y) + dy).toFixed(1)}`;
    })
    .join(' ');
}

// If a map label (peak / water, textAnchor middle, baseline y) would fall
// inside the title zone, move its baseline to just below the zone.
// halfCharWidth: ~3.5px/char at 12px (preview), ~3.8px/char at 13px (SVG).
// Returns { x, y } (x unchanged). Labels outside the zone are untouched,
// so this is a no-op for the large majority of presets.
export function nudgeLabelBelowTitle(x, y, label, zone, halfCharWidth = 3.5) {
  if (!zone) return { x, y };
  const halfW = String(label || '').length * halfCharWidth;
  const top = y - 10;
  const bottom = y + 3;
  for (const z of Array.isArray(zone) ? zone : [zone]) {
    if (x + halfW > z.x0 && x - halfW < z.x1 && top < z.y1 && bottom > 0) {
      return { x, y: z.y1 + 14 };
    }
  }
  return { x, y };
}

// Shadow / stroke colour for subtitle text, so white subtitles stay readable
// on dense white road networks and dark subtitles on light styles stay
// readable on dark roads. Light text -> dark shadow, dark text -> light one.
export function textShadowColorFor(style) {
  const s = typeof style === 'string' ? getStyle(style) : style || getStyle('grid');
  const hex = String(s.textColor || '#FFFFFF').replace('#', '');
  if (hex.length !== 6) return 'rgba(0,0,0,0.65)';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 128 ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.65)';
}

// Pin label layout (v13, extended P0-2): keep the location name fully
// inside the map.
// - Fits on the right at base size -> one line, start anchor at pin.x+13.
// - Else fits on the left at base size -> one line, end anchor at pin.x-13.
//   (One-liners are base size only: shrinking one was tried and changed
//   the v13-verified two-line rendering for Shenzhen, so it stays out.)
// - Else (very long names, e.g. Shenzhen Astronomical Observatory, 33 chars):
//   split into two lines at the space nearest the middle, stacked above the
//   pin (or below it if above would hit the title zone), on the side where
//   the longer line fits, shrinking 13->11->10px (14->12->11 in SVG export)
//   until it fits. Candidates are tried in order and the first one whose
//   boxes clear the title zone AND the other map labels wins.
// - If every above/below-pin candidate lands under the title block
//   (magazine title + a top-corner pin, e.g. Shenzhen), the label drops to
//   the row below the title zone (P0-2): the row just under the zone
//   (zone.y1 + 14) is where nudged peak / water labels land, so the pin
//   label goes one full row further down (zone.y1 + 44 / +59), clear of
//   them too. Baselines are clamped to the map height.
// - If even that fails, above the pin, right side, smallest size is used
//   as best effort (never silently truncate).
// Char width estimate: ~0.54em/char for bold Georgia (measured ~6.9px/char
// at 13px in the simulator). Returns { lines: [{ x, y, anchor, fontSize, text }] }.
// avoidBoxes (optional): other map labels already placed, as
// { x0, x1, y0, y1 } in map px (peak / water labels after their nudge);
// candidates overlapping one are rejected, same as a title-zone hit.
export function pinLabelLayout(pinPx, locationName, mapWidth, titleZone, baseFontSize = 13, mapHeight = Infinity, avoidBoxes = []) {
  const name = String(locationName || '');
  const cw = (len, fs) => len * fs * 0.54;
  const rightRoom = mapWidth - 8 - (pinPx.x + 13);
  const leftRoom = pinPx.x - 13 - 8;
  const boxOf = (l) => {
    const w = l.text.length * l.fontSize * 0.54;
    const x0 = l.anchor === 'end' ? l.x - w : l.x;
    return { x0, x1: x0 + w, y0: l.y - l.fontSize, y1: l.y + 3 };
  };
  const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  // True when any line sits under the title block or on another map label.
  const hitsAny = (lines) => lines.some((l) => {
    const b = boxOf(l);
    if (titleZone && overlaps(b, { x0: titleZone.x0, x1: titleZone.x1, y0: 0, y1: titleZone.y1 })) return true;
    return (avoidBoxes || []).some((ab) => overlaps(b, ab));
  });
  // Single line at base size: right side first, then left. It must clear
  // the title zone + other labels too (a pin near the title could
  // otherwise put its one-liner under the title block).
  const fullW = cw(name.length, baseFontSize);
  for (const sideRight of [true, false]) {
    const room = sideRight ? rightRoom : leftRoom;
    if (fullW > room) continue;
    const line = sideRight
      ? { x: pinPx.x + 13, y: pinPx.y + 5, anchor: 'start', fontSize: baseFontSize, text: name }
      : { x: pinPx.x - 13, y: pinPx.y + 5, anchor: 'end', fontSize: baseFontSize, text: name };
    if (!hitsAny([line])) return { lines: [line] };
  }
  const words = name.split(' ');
  let split = 1;
  if (words.length > 1) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ').length;
      const b = words.slice(i).join(' ').length;
      const d = Math.abs(a - b);
      if (d < best) { best = d; split = i; }
    }
  }
  const line1 = words.slice(0, split).join(' ');
  const line2 = words.slice(split).join(' ') || '';
  const longLen = Math.max(line1.length, line2.length);
  const sizes = [baseFontSize, baseFontSize - 2, baseFontSize - 3];
  // Candidate order: above the pin at every size first, then below it —
  // a slightly smaller label above the pin beats a full-size one below it,
  // which would land on the row the nudged peak/water labels move to.
  for (const [dy1, dy2] of [[-14, 1], [20, 35]]) {
    for (const fs of sizes) {
      if (cw(longLen, fs) > Math.max(rightRoom, leftRoom)) continue;
      for (const sideRight of [true, false]) {
        const room = sideRight ? rightRoom : leftRoom;
        if (cw(longLen, fs) > room) continue;
        const x = sideRight ? pinPx.x + 13 : pinPx.x - 13;
        const anchor = sideRight ? 'start' : 'end';
        const lines = [
          { x, y: pinPx.y + dy1, anchor, fontSize: fs, text: line1 },
          { x, y: pinPx.y + dy2, anchor, fontSize: fs, text: line2 },
        ];
        if (!hitsAny(lines)) return { lines };
      }
    }
  }
  // P0-2: every above/below-pin candidate lands under the title block.
  // Drop the label to a row below the title zone (see header). P2:
  // try several rows - the first drop row can itself be blocked by a
  // nudged peak/water label (Cape Town), which used to fall through
  // to the best-effort label under the title.
  if (titleZone) {
    for (const drop of [59, 89, 119, 149]) {
      const y2 = Math.min(titleZone.y1 + drop, (mapHeight || Infinity) - 4);
      const y1 = y2 - 15;
      if (y1 <= titleZone.y1) continue;
      for (const fs of sizes) {
        if (cw(longLen, fs) > mapWidth - 32) continue;
        // Pin-anchored first, then map-edge anchored: a centred pin with
        // peak/water labels below can block every pin-anchored drop row
        // (Cape Town 4:3), while the map edge row is clear.
        const spots = [
          { x: pinPx.x + 13, anchor: 'start', room: rightRoom },
          { x: pinPx.x - 13, anchor: 'end', room: leftRoom },
          { x: 16, anchor: 'start', room: mapWidth - 32 },
          { x: mapWidth - 16, anchor: 'end', room: mapWidth - 32 },
        ];
        for (const spot of spots) {
          if (cw(longLen, fs) > spot.room) continue;
          const lines = [
            { x: spot.x, y: y1, anchor: spot.anchor, fontSize: fs, text: line1 },
            { x: spot.x, y: y2, anchor: spot.anchor, fontSize: fs, text: line2 },
          ];
          if (!hitsAny(lines)) return { lines };
        }
      }
    }
  }
  // Best effort: above the pin, right side, smallest size.
  const fs = sizes[sizes.length - 1];
  return {
    lines: [
      { x: pinPx.x + 13, y: pinPx.y - 14, anchor: 'start', fontSize: fs, text: line1 },
      { x: pinPx.x + 13, y: pinPx.y + 1, anchor: 'start', fontSize: fs, text: line2 },
    ],
  };
}

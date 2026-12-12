// Slope colouring for Map Photo roads (P1, 2026-12-08).
// What this is, honestly: WanderNote has NO trail / track / GPX object.
// The backlog item ("轨迹坡度着色") assumes a trail exists and only its
// info layer is missing; in reality the only linear features in a preset
// are the OSM road linework (kind major / minor) and the P4 real contour
// lines (kind contour, with a real `elev` in metres). So the "trail" this
// layer colours is the road network itself: every major/minor road is
// graded from the real contour data, and the legend reports the length
// share of each grade class. No route is invented, no elevation is made
// up. A hiking trail, when one exists as data, is just a road here
// (e.g. Kilimanjaro's 12 tracks are minor features and grade the same way).
//
// Method (pure local math, no network, no DEM download):
// - Build a uniform-grid index of contour vertices (each vertex is a
//   known elevation sample, from Copernicus WorldDEM-30 via gdal_contour).
// - Elevation at a point: inverse-distance-weighted mean of the nearest
//   contour vertices (up to 16, weight 1/(d+25m)^2), radius expanding
//   300m -> 600m -> 1.2km -> 2.4km until >= 4 samples are found. Near the
//   coast / bbox edge there may be no contour at all within 2.4km: those
//   chunks are "unknown" and keep the style's normal line colour, and
//   are excluded from the legend shares (never guessed).
// - Each road is walked in its stored vertex order and cut into chunks of
//   >= 200m (a short tail >= 80m is kept as its own chunk; shorter tails
//   stay ungraded). Grade = (elev(end) - elev(start)) / length.
// - Classes: |grade| < 4% flat (green), >= +4% climb (red), <= -4%
//   descent (blue); |grade| >= 10% is the dark "steep" variant of the
//   same colour. Colours follow the Akiitu reference (red climb / green
//   flat / blue descent, darker = steeper).
//
// Two things the reader must know:
// 1. Climb vs descent follows the road's STORED vertex direction, which
//    in OSM is arbitrary digitising direction, not a route direction.
//    The steepness signal (|grade|, colour darkness) is real; the sign
//    is "uphill along the line as drawn". The legend therefore reads as
//    a length share, not as a route profile. The UI caption says the
//    grade is contour-estimated; it never claims a directed route.
// 2. Flat areas auto-weaken: when steep chunks (|grade| >= 10%) add up to
//    less than 1% of the graded road length, the whole layer renders as
//    one muted flat green at half opacity and the legend says no steep
//    grade was found, instead of forcing red/blue onto a plain.
//    Paris/Tokyo/Masai Mara come out of this path (steep share 0.4% /
//    0.0% / 0.0%); Cape Town / Kilimanjaro / Queenstown do not (6.7% /
//    57% / 18%). Verified on real preset data, see
//    scripts/mapPhotoGradeTests.js.
import { project } from './projection';

export const SLOPE_MIN_CHUNK_M = 200;
export const SLOPE_MIN_TAIL_M = 80;
export const SLOPE_FLAT_MAX_PCT = 4;
export const SLOPE_STEEP_MIN_PCT = 10;

// Akiitu-style: red climb / green flat / blue descent, darker = steeper.
export const SLOPE_COLORS = {
  steepClimb: '#C62828',
  climb: '#EF5350',
  flat: '#43A047',
  descent: '#1E88E5',
  steepDescent: '#1565C0',
};

export function classifyGrade(gradePct) {
  if (gradePct >= SLOPE_STEEP_MIN_PCT) return 'steepClimb';
  if (gradePct >= SLOPE_FLAT_MAX_PCT) return 'climb';
  if (gradePct <= -SLOPE_STEEP_MIN_PCT) return 'steepDescent';
  if (gradePct <= -SLOPE_FLAT_MAX_PCT) return 'descent';
  return 'flat';
}

function haversineM(a, b) {
  const R = 6371000;
  const dLa = ((b[1] - a[1]) * Math.PI) / 180;
  const dLo = ((b[0] - a[0]) * Math.PI) / 180;
  const la1 = (a[1] * Math.PI) / 180;
  const la2 = (b[1] * Math.PI) / 180;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Uniform-grid index over contour vertices. Cell ~0.002 deg (~200m).
function buildContourIndex(features) {
  const cell = 0.002;
  const grid = new Map();
  let count = 0;
  for (const f of features || []) {
    if (f?.properties?.kind !== 'contour') continue;
    const elev = f.properties?.elev;
    if (!Number.isFinite(elev)) continue;
    const coords = f?.geometry?.coordinates || [];
    for (const c of coords) {
      if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
      const key = `${Math.floor(c[0] / cell)}:${Math.floor(c[1] / cell)}`;
      let arr = grid.get(key);
      if (!arr) { arr = []; grid.set(key, arr); }
      arr.push([c[0], c[1], elev]);
      count++;
    }
  }
  return { grid, cell, count };
}

// IDW elevation at [lng, lat], or null when no contour vertex is found
// within 2.4km (coast / bbox edge / no contour data at all).
function elevationAt(index, lng, lat) {
  if (!index || index.count === 0) return null;
  const mPerDeg = 111000;
  const cellM = index.cell * mPerDeg;
  for (const radiusM of [300, 600, 1200, 2400]) {
    const rCells = Math.ceil(radiusM / cellM);
    const cx = Math.floor(lng / index.cell);
    const cy = Math.floor(lat / index.cell);
    const pts = [];
    for (let dx = -rCells; dx <= rCells; dx++) {
      for (let dy = -rCells; dy <= rCells; dy++) {
        const arr = index.grid.get(`${cx + dx}:${cy + dy}`);
        if (!arr) continue;
        for (const [x, y, e] of arr) {
          const d = Math.hypot((x - lng) * mPerDeg, (y - lat) * mPerDeg);
          if (d <= radiusM) pts.push([d, e]);
        }
      }
    }
    if (pts.length >= 4) {
      pts.sort((a, b) => a[0] - b[0]);
      let sw = 0;
      let se = 0;
      for (const [d, e] of pts.slice(0, 16)) {
        const w = 1 / (d + 25) ** 2;
        sw += w;
        se += w * e;
      }
      return se / sw;
    }
  }
  return null;
}

function emptyStats() {
  return {
    climbM: 0, flatM: 0, descentM: 0, steepClimbM: 0, steepDescentM: 0,
    gradedM: 0, unknownM: 0, shortM: 0, maxAbsGrade: 0,
  };
}

// Grade the road network of one GeoJSON (preset or downloaded region).
// Returns { hasContours, segments, stats, muted }.
// segments: [{ points: [[lng,lat],...], kind: 'major'|'minor',
//   cls, grade, lengthM }] in geo coords; unknown/short pieces are NOT
// in segments (the screen keeps drawing them in the style colour).
// muted: true when steep chunks are under 1% of graded length - the
// whole layer is then one flat green, so plains never get forced red/blue.
export function gradeRoads(geojson) {
  const features = geojson?.features || [];
  const index = buildContourIndex(features);
  const stats = emptyStats();
  const segments = [];
  if (index.count === 0) {
    return { hasContours: false, segments, stats, muted: true };
  }
  for (const f of features) {
    const kind = f?.properties?.kind;
    if (kind !== 'major' && kind !== 'minor') continue;
    const coords = (f?.geometry?.coordinates || []).filter(
      (c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]),
    );
    if (coords.length < 2) continue;
    let chunk = [coords[0]];
    let chunkLen = 0;
    const flush = () => {
      if (chunk.length < 2) return;
      const e0 = elevationAt(index, chunk[0][0], chunk[0][1]);
      const e1 = elevationAt(index, chunk[chunk.length - 1][0], chunk[chunk.length - 1][1]);
      if (e0 === null || e1 === null) {
        stats.unknownM += chunkLen;
        return;
      }
      const grade = ((e1 - e0) / chunkLen) * 100;
      const cls = classifyGrade(grade);
      stats.gradedM += chunkLen;
      stats.maxAbsGrade = Math.max(stats.maxAbsGrade, Math.abs(grade));
      if (cls === 'steepClimb') stats.steepClimbM += chunkLen;
      else if (cls === 'climb') stats.climbM += chunkLen;
      else if (cls === 'steepDescent') stats.steepDescentM += chunkLen;
      else if (cls === 'descent') stats.descentM += chunkLen;
      else stats.flatM += chunkLen;
      segments.push({ points: chunk, kind, cls, grade, lengthM: chunkLen });
    };
    for (let i = 1; i < coords.length; i++) {
      const seg = haversineM(coords[i - 1], coords[i]);
      chunk.push(coords[i]);
      chunkLen += seg;
      if (chunkLen >= SLOPE_MIN_CHUNK_M) {
        flush();
        chunk = [coords[i]];
        chunkLen = 0;
      }
    }
    if (chunkLen >= SLOPE_MIN_TAIL_M) flush();
    else stats.shortM += chunkLen;
  }
  const steepM = stats.steepClimbM + stats.steepDescentM;
  const muted = stats.gradedM <= 0 || steepM / stats.gradedM < 0.01;
  return { hasContours: true, segments, stats, muted };
}

// Screen-space polylines for the graded segments, same projection /
// dedup rules as render.js linesToPolylines. Colour is resolved here so
// preview and export share it; width/opacity stay with the render site
// (style widths, so the layer never fights the 6 styles).
export function gradeSegmentsToPolylines(graded, bbox, width, height, offsetY = 0) {
  if (!graded || !graded.hasContours || !bbox) return [];
  const out = [];
  for (const s of graded.segments) {
    const pts = s.points
      .map(([lng, lat]) => project(lng, lat, bbox, width, height))
      .map((p) => ({ x: p.x, y: p.y + offsetY }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (pts.length < 2) continue;
    const clean = [pts[0]];
    for (const p of pts.slice(1)) {
      const last = clean[clean.length - 1];
      if (Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) continue;
      clean.push(p);
    }
    if (clean.length < 2) continue;
    out.push({
      kind: s.kind,
      cls: s.cls,
      color: graded.muted ? SLOPE_COLORS.flat : SLOPE_COLORS[s.cls],
      points: clean.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    });
  }
  return out;
}

export function formatKm(m) {
  if (!Number.isFinite(m) || m <= 0) return '0 km';
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

function pctOf(part, total) {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

// Legend for the graded layer: [{ color, label }] + note.
// Normal: climb / flat / descent shares of graded road length (steep
// folded into its own colour's share). Muted (plains): a single flat
// entry plus the "no steep grade found" note - never a forced red/blue.
// Classes with a 0% share are dropped, except flat which is always shown
// when anything was graded.
export function slopeLegendItems(graded) {
  if (!graded || !graded.hasContours || !graded.stats || graded.stats.gradedM <= 0) {
    return { items: [], note: '' };
  }
  const st = graded.stats;
  if (graded.muted) {
    return {
      items: [{ color: SLOPE_COLORS.flat, label: '平缓 100%' }],
      note: '本地形平坦，陡坡（≥10%）不足全程 1%，已弱化为单色平缓，不硬凑颜色。',
    };
  }
  const climb = pctOf(st.climbM + st.steepClimbM, st.gradedM);
  const descent = pctOf(st.descentM + st.steepDescentM, st.gradedM);
  const flat = Math.max(0, 100 - climb - descent);
  const items = [];
  if (climb > 0) items.push({ color: SLOPE_COLORS.climb, label: `爬升 ${climb}%` });
  items.push({ color: SLOPE_COLORS.flat, label: `平缓 ${flat}%` });
  if (descent > 0) items.push({ color: SLOPE_COLORS.descent, label: `下降 ${descent}%` });
  return { items, note: '' };
}

// One-line legend for inside the map ("爬升 11% · 平缓 74% · 下降 15%").
export function slopeLegendLine(graded) {
  const { items, note } = slopeLegendItems(graded);
  if (!items.length) return '';
  if (note) return '本地形平坦 · 平缓 100%';
  return items.map((it) => it.label).join(' · ');
}

// Width (in px at 9-10px font) of a legend row: swatch 8 + gap 3 + text
// (~5.2px/char at 9px, ~5.8px/char at 10px) + gap 10 between items.
// Shared by the preview (MapPhotoScreen) and the SVG export so the row
// lays out the same way in both; returns { total, widths: [per item] }.
export function legendRowWidths(items, fontSize = 9) {
  const list = items || [];
  const cw = fontSize <= 9 ? 5.2 : 5.8;
  const widths = list.map((it) => 8 + 3 + it.label.length * cw);
  const total = widths.reduce((a, b) => a + b, 0) + Math.max(0, list.length - 1) * 10;
  return { total, widths };
}

export function slopeLegendWidths(graded, fontSize = 9) {
  const { items } = slopeLegendItems(graded);
  return { items, ...legendRowWidths(items, fontSize) };
}

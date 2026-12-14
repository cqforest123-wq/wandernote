// Map Photo frame / margin options (2026-12-14, serial round 22 batch 5).
// A frame is an overlay drawn on top of the finished composition: thin
// inset lines, solid margin bands around the edges, or a polaroid-style
// wide bottom band. It is deliberately separate from the neighbouring
// axes - map style (styles.js), colour theme (colorTheme.js) and title
// style/font (render.js, titleFont.js) are all untouched; the frame
// only adds bands/lines at the canvas edge.
// One geometry definition (frameGeometry) feeds every renderer: the
// preview draws bands/lines as absolute Views (PNG export is a
// view-shot of that preview), the standalone SVG uses frameSvg and the
// HTML/PDF page uses frameHtml, so all four exports match. The SVG is
// a map-only canvas, so there the same frame wraps the map area; the
// preview/PNG/HTML frame wraps the whole photo+map composition.
// Honest scope: margin bands cover the outermost strip of the image
// (they do not shrink/reflow the composition), which the editor text
// says out loud. Default 'none' draws nothing, so old state (missing /
// unknown ids) renders exactly as before.
// Geometry is defined at a 360px-wide reference and scaled by width,
// so a 4K PNG capture keeps the same proportions as the preview.
export const FRAME_OPTIONS = [
  { id: 'none', labelCn: '无边框', swatch: ['#888888'] },
  { id: 'thin-white', labelCn: '细白线', swatch: ['#FFFFFF'] },
  { id: 'thin-dark', labelCn: '细黑线', swatch: ['#111111'] },
  { id: 'double-white', labelCn: '双白线', swatch: ['#FFFFFF', '#FFFFFF'] },
  { id: 'white-margin', labelCn: '白色留白', swatch: ['#FFFFFF', '#111111'] },
  { id: 'black-margin', labelCn: '黑色留白', swatch: ['#111111', '#FFFFFF'] },
  { id: 'polaroid', labelCn: '拍立得', swatch: ['#FFFFFF'] },
];

export const DEFAULT_FRAME_ID = 'none';

export function normalizeFrame(id) {
  return FRAME_OPTIONS.some((f) => f.id === id) ? id : DEFAULT_FRAME_ID;
}

export function getFrame(id) {
  return FRAME_OPTIONS.find((f) => f.id === normalizeFrame(id)) || FRAME_OPTIONS[0];
}

export function frameSummary(state = {}) {
  return getFrame(state.frameStyle).labelCn;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// Bands (filled edge strips) + lines (stroked inset rects, x/y/w/h are
// the OUTER edge of the stroke) for a canvas of width x height.
// Invalid / degenerate sizes draw nothing instead of negative rects.
export function frameGeometry(stateOrId, width, height) {
  const id = normalizeFrame(typeof stateOrId === 'string' ? stateOrId : stateOrId?.frameStyle);
  const w = Number(width);
  const h = Number(height);
  const empty = { id, bands: [], lines: [] };
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 40 || h < 40 || id === 'none') return empty;
  const u = w / 360;
  // inset: a number (all sides) or { top, right, bottom, left }
  // (polaroid's inner edge sits above its wide bottom band).
  const line = (inset, color, opacity, strokeWidth) => {
    const ins = typeof inset === 'number'
      ? { top: inset, right: inset, bottom: inset, left: inset }
      : inset;
    const l = Math.max(0, Math.min(ins.left, w / 2 - 2));
    const r = Math.max(0, Math.min(ins.right, w / 2 - 2));
    const t = Math.max(0, Math.min(ins.top, h / 2 - 2));
    const b = Math.max(0, Math.min(ins.bottom, h / 2 - 2));
    if (w - l - r <= 0 || h - t - b <= 0) return null;
    return {
      x: round2(l), y: round2(t),
      w: round2(w - l - r), h: round2(h - t - b),
      color, opacity, strokeWidth: round2(Math.max(1, strokeWidth)),
    };
  };
  // Four non-overlapping edge bands: top/bottom span the full width,
  // left/right fill between them, so corners are never double-drawn.
  const bands = (top, right, bottom, left, color) => {
    const t = Math.min(top, h / 3);
    const b = Math.min(bottom, h / 3);
    const l = Math.min(left, w / 3);
    const r = Math.min(right, w / 3);
    return [
      { x: 0, y: 0, w: round2(w), h: round2(t), color, opacity: 1 },
      { x: 0, y: round2(h - b), w: round2(w), h: round2(b), color, opacity: 1 },
      { x: 0, y: round2(t), w: round2(l), h: round2(h - t - b), color, opacity: 1 },
      { x: round2(w - r), y: round2(t), w: round2(r), h: round2(h - t - b), color, opacity: 1 },
    ].filter((band) => band.w > 0 && band.h > 0);
  };
  switch (id) {
    case 'thin-white':
      return { id, bands: [], lines: [line(10 * u, '#FFFFFF', 0.92, 1.5 * u)].filter(Boolean) };
    case 'thin-dark':
      return { id, bands: [], lines: [line(10 * u, '#111111', 0.85, 1.5 * u)].filter(Boolean) };
    case 'double-white':
      return {
        id, bands: [],
        lines: [line(8 * u, '#FFFFFF', 0.85, 1 * u), line(14 * u, '#FFFFFF', 0.95, 2 * u)].filter(Boolean),
      };
    case 'white-margin': {
      const t = 20 * u;
      return { id, bands: bands(t, t, t, t, '#FFFFFF'), lines: [line(t, '#111111', 0.25, 1 * u)].filter(Boolean) };
    }
    case 'black-margin': {
      const t = 20 * u;
      return { id, bands: bands(t, t, t, t, '#111111'), lines: [line(t, '#FFFFFF', 0.35, 1 * u)].filter(Boolean) };
    }
    case 'polaroid': {
      const side = 16 * u;
      const bottom = 54 * u;
      return {
        id,
        bands: bands(side, side, bottom, side, '#FFFFFF'),
        lines: [line({ top: side, right: side, bottom, left: side }, '#111111', 0.12, 1 * u)].filter(Boolean),
      };
    }
    default:
      return empty;
  }
}

// SVG fragment for the standalone map SVG. Stroke is centred in SVG
// but inside the box in RN/HTML, so inset by half the stroke to keep
// the outer edge where frameGeometry put it.
export function frameSvg(stateOrId, width, height) {
  const g = frameGeometry(stateOrId, width, height);
  const bandSvg = g.bands.map((b) =>
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${b.color}" fill-opacity="${b.opacity}"/>`);
  const lineSvg = g.lines.map((l) => {
    const half = l.strokeWidth / 2;
    return `<rect x="${round2(l.x + half)}" y="${round2(l.y + half)}" width="${round2(l.w - l.strokeWidth)}" height="${round2(l.h - l.strokeWidth)}" fill="none" stroke="${l.color}" stroke-opacity="${l.opacity}" stroke-width="${l.strokeWidth}"/>`;
  });
  return [...bandSvg, ...lineSvg].join('\n');
}

// HTML overlay divs for the PDF/HTML page (absolute, over everything).
export function frameHtml(stateOrId, width, height) {
  const g = frameGeometry(stateOrId, width, height);
  const bandDivs = g.bands.map((b) =>
    `<div style="position:absolute;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;background:${b.color};opacity:${b.opacity};pointer-events:none"></div>`);
  const lineDivs = g.lines.map((l) =>
    `<div style="position:absolute;left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px;border:${l.strokeWidth}px solid ${l.color};opacity:${l.opacity};box-sizing:border-box;pointer-events:none"></div>`);
  return [...bandDivs, ...lineDivs].join('\n');
}

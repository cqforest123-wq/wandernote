// Map Photo signature watermark (2026-12-14, serial round 23 batch 5).
// A short user-typed signature (name / handle / date line) drawn in one
// corner of the finished composition, so shared exports carry who made
// them. Deliberately separate from the neighbouring axes - title block,
// frame/margin (frame.js), annotations and route are untouched; the
// watermark only adds one line of text at a corner.
// One layout definition (watermarkLayout) feeds every renderer: the
// preview draws an absolute Text (PNG export is a view-shot of that
// preview), the standalone SVG uses watermarkSvg and the HTML/PDF page
// uses watermarkHtml, so all four exports match. The SVG is a map-only
// canvas, so there the same signature sits in the map corner; the
// preview/PNG/HTML signature sits in the whole composition corner.
// Honest scope: the text is an overlay on top of the image (it does not
// shrink/reflow photo or map), it is plain visible text - not a hidden
// or anti-copy watermark - and long text shrinks to fit one line rather
// than wrapping. Empty text (the default) draws nothing, so old state
// renders exactly as before.
// Geometry is defined at a 360px-wide reference and scaled by width, so
// a 4K PNG capture keeps the same proportions as the preview.
export const MAX_WATERMARK_CHARS = 40;

export const WATERMARK_POSITIONS = [
  { id: 'bottom-right', labelCn: '右下' },
  { id: 'bottom-left', labelCn: '左下' },
  { id: 'top-right', labelCn: '右上' },
  { id: 'top-left', labelCn: '左上' },
];

export const WATERMARK_TONES = [
  { id: 'light', labelCn: '浅色字', color: '#FFFFFF', halo: 'rgba(0,0,0,0.55)' },
  { id: 'dark', labelCn: '深色字', color: '#111111', halo: 'rgba(255,255,255,0.65)' },
];

export const DEFAULT_WATERMARK_POS = 'bottom-right';
export const DEFAULT_WATERMARK_TONE = 'light';

export function normalizeWatermarkPos(id) {
  return WATERMARK_POSITIONS.some((p) => p.id === id) ? id : DEFAULT_WATERMARK_POS;
}

export function normalizeWatermarkTone(id) {
  return WATERMARK_TONES.some((t) => t.id === id) ? id : DEFAULT_WATERMARK_TONE;
}

// User text, always treated as plain text: control characters removed,
// whitespace collapsed to single spaces, capped at MAX_WATERMARK_CHARS
// code points (so a pasted paragraph cannot cover the picture).
export function normalizeWatermarkText(text) {
  const cleaned = String(text ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, MAX_WATERMARK_CHARS).join('').trimEnd();
}

export function watermarkSummary(state = {}) {
  const text = normalizeWatermarkText(state.watermarkText);
  if (!text) return '无署名';
  const pos = WATERMARK_POSITIONS.find((p) => p.id === normalizeWatermarkPos(state.watermarkPos));
  const tone = WATERMARK_TONES.find((t) => t.id === normalizeWatermarkTone(state.watermarkTone));
  return `「${text}」·${pos.labelCn}·${tone.labelCn}`;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// Rough advance width in ems, only used to shrink long signatures to
// one line: CJK/fullwidth glyphs ~1em, ASCII ~0.55em, space 0.3em,
// anything else 0.8em. It is an estimate, not a text measurement -
// renderers may differ by a few px, which the corner padding absorbs.
export function watermarkTextUnits(text) {
  let units = 0;
  for (const ch of normalizeWatermarkText(text)) {
    const cp = ch.codePointAt(0);
    if (ch === ' ') units += 0.3;
    else if (
      (cp >= 0x1100 && cp <= 0x11FF) || (cp >= 0x2E80 && cp <= 0x9FFF) ||
      (cp >= 0xA000 && cp <= 0xA4FF) || (cp >= 0xAC00 && cp <= 0xD7AF) ||
      (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0xFE30 && cp <= 0xFE6F) ||
      (cp >= 0xFF00 && cp <= 0xFF60) || cp >= 0x20000
    ) units += 1;
    else if (cp < 0x80) units += 0.55;
    else units += 0.8;
  }
  return round2(units);
}

// Layout for a canvas of width x height, or null when there is nothing
// to draw (empty text / degenerate canvas). x/y is the SVG text anchor
// point (baseline); pad/fontSize/anchor let RN and HTML place the same
// line from the same corner.
export function watermarkLayout(state = {}, width, height) {
  const text = normalizeWatermarkText(state?.watermarkText);
  const w = Number(width);
  const h = Number(height);
  if (!text || !Number.isFinite(w) || !Number.isFinite(h) || w < 80 || h < 40) return null;
  const pos = normalizeWatermarkPos(state.watermarkPos);
  const tone = WATERMARK_TONES.find((t) => t.id === normalizeWatermarkTone(state.watermarkTone));
  const u = w / 360;
  const pad = round2(12 * u);
  const letterSpacing = round2(1 * u);
  const units = watermarkTextUnits(text);
  const gaps = Math.max(0, [...text].length - 1);
  const maxWidth = w - pad * 2;
  let fontSize = 11 * u;
  let estWidth = units * fontSize + gaps * letterSpacing;
  if (estWidth > maxWidth) {
    // Solve for the font that fits including letter-spacing gaps;
    // the 7px floor can still leave fits=false on very narrow
    // canvases, which the layout reports instead of hiding.
    fontSize = Math.max(7 * u, (maxWidth - gaps * letterSpacing) / units);
    estWidth = units * fontSize + gaps * letterSpacing;
  }
  const left = pos.endsWith('left');
  const top = pos.startsWith('top');
  return {
    text,
    pos,
    tone: tone.id,
    color: tone.color,
    halo: tone.halo,
    opacity: 0.85,
    pad,
    fontSize: round2(fontSize),
    letterSpacing,
    estWidth: round2(estWidth),
    maxWidth: round2(maxWidth),
    fits: estWidth <= maxWidth + 0.01,
    anchor: left ? 'start' : 'end',
    x: round2(left ? pad : w - pad),
    y: round2(top ? pad + fontSize : h - pad),
  };
}

function escapeText(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// SVG fragment for the standalone map SVG (map-corner placement).
export function watermarkSvg(state, width, height) {
  const l = watermarkLayout(state, width, height);
  if (!l) return '';
  return `<text x="${l.x}" y="${l.y}" fill="${l.color}" fill-opacity="${l.opacity}" font-size="${l.fontSize}" letter-spacing="${l.letterSpacing}" font-family="Georgia, serif" text-anchor="${l.anchor}" stroke="${l.halo}" stroke-width="${round2(Math.max(0.5, l.fontSize / 6))}" paint-order="stroke">${escapeText(l.text)}</text>`;
}

// HTML overlay div for the PDF/HTML page (whole-composition corner).
export function watermarkHtml(state, width, height) {
  const l = watermarkLayout(state, width, height);
  if (!l) return '';
  const horiz = l.anchor === 'start' ? `left:${l.pad}px` : `right:${l.pad}px`;
  const vert = l.pos.startsWith('top') ? `top:${l.pad}px` : `bottom:${l.pad}px`;
  return `<div style="position:absolute;${horiz};${vert};color:${l.color};opacity:${l.opacity};font-size:${l.fontSize}px;letter-spacing:${l.letterSpacing}px;font-family:Georgia,serif;white-space:nowrap;text-shadow:0 1px 3px ${l.halo},0 0 2px ${l.halo};pointer-events:none">${escapeText(l.text)}</div>`;
}

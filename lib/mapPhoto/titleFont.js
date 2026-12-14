// Title font / weight options (2026-12-14 batch).
// One shared definition for preview (React Native fontFamily), the
// standalone SVG and the HTML/PDF overlay (CSS font-family stack), so
// the three exports and the PNG view-shot of the preview all set the
// title block in the same face. Only system fonts are offered - no
// bundled font files, no network - and every stack falls back to a
// serif/sans/mono generic so a standalone SVG opened elsewhere still
// renders in a close relative instead of a random default.
// Default is Georgia + semibold, exactly the pre-option rendering, so
// old state (missing / unknown ids) renders unchanged.
// widthFactor: conservative per-char width relative to Georgia, used
// by render.js title zone / glyph boxes so wider faces (Courier is
// monospace) still nudge map labels and the pin clear of the title.
// Narrower faces keep factor >= 1: a slightly wide zone is safe.
export const TITLE_FONTS = [
  { id: 'georgia', label: '经典衬线', sample: 'Georgia', rnFamily: 'Georgia', cssFamily: "Georgia, 'Times New Roman', serif", widthFactor: 1 },
  { id: 'didot', label: '时尚 Didot', sample: 'Didot', rnFamily: 'Didot', cssFamily: "Didot, 'Bodoni MT', Georgia, serif", widthFactor: 1 },
  { id: 'baskerville', label: '书卷 Baskerville', sample: 'Baskerville', rnFamily: 'Baskerville', cssFamily: "Baskerville, 'Baskerville Old Face', Georgia, serif", widthFactor: 1.02 },
  { id: 'avenir', label: '现代无衬', sample: 'Avenir', rnFamily: 'Avenir Next', cssFamily: "'Avenir Next', Avenir, 'Helvetica Neue', sans-serif", widthFactor: 1.08 },
  { id: 'courier', label: '打字机', sample: 'Courier', rnFamily: 'Courier New', cssFamily: "'Courier New', Courier, monospace", widthFactor: 1.25 },
];

export const TITLE_WEIGHTS = [
  { id: 'light', label: '细', value: '300' },
  { id: 'regular', label: '常规', value: '400' },
  { id: 'semibold', label: '半粗', value: '600' },
  { id: 'bold', label: '粗', value: '800' },
];

export const DEFAULT_TITLE_FONT_ID = 'georgia';
export const DEFAULT_TITLE_WEIGHT_ID = 'semibold';

export function normalizeTitleFont(id) {
  return TITLE_FONTS.some((f) => f.id === id) ? id : DEFAULT_TITLE_FONT_ID;
}

export function normalizeTitleWeight(id) {
  return TITLE_WEIGHTS.some((w) => w.id === id) ? id : DEFAULT_TITLE_WEIGHT_ID;
}

// Resolve state ({ titleFont, titleWeight } or the ids directly) to
// everything a renderer needs. Unknown / missing = Georgia semibold.
export function resolveTitleFont(state = {}) {
  const font = TITLE_FONTS.find((f) => f.id === normalizeTitleFont(state.titleFont)) || TITLE_FONTS[0];
  const weight = TITLE_WEIGHTS.find((w) => w.id === normalizeTitleWeight(state.titleWeight)) || TITLE_WEIGHTS[2];
  return {
    fontId: font.id,
    weightId: weight.id,
    label: font.label,
    weightLabel: weight.label,
    rnFamily: font.rnFamily,
    cssFamily: font.cssFamily,
    weightValue: weight.value,
    widthFactor: font.widthFactor,
  };
}

export function titleWidthFactor(titleFontId) {
  return resolveTitleFont({ titleFont: titleFontId }).widthFactor;
}

// Human summary for the editor status line, e.g. 经典衬线 · 半粗.
export function titleFontSummary(state = {}) {
  const tf = resolveTitleFont(state);
  return `${tf.label} · ${tf.weightLabel}`;
}

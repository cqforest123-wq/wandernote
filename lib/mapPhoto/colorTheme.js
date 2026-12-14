// Map Photo colour themes (2026-12-14, serial round 19 batch 6).
// A colour theme is ONLY a palette: background, text colour and line
// colours. It is deliberately separate from the two neighbouring axes:
//   - map style (styles.js): line widths, opacities, which kinds are
//     shown, contours on/off - a theme never touches those;
//   - title style / font (render.js, titleFont.js): title layout and
//     face - a theme never touches those either. Title TEXT colour
//     follows the theme textColor (it always followed the style), but
//     the layout, variants and font are unchanged.
// Preview and export resolve through resolveThemedStyle below, so the
// PNG (view-shot of the preview), SVG and HTML/PDF all draw the same
// palette. Default 'original' returns the style untouched, so old
// state renders exactly as before.
// Transparent styles (grid / topo, background null) stay transparent
// under every theme: the photo sky keeps showing through and only the
// line/text colours change. Solid styles take the theme background.
import { getStyle } from './styles';

export const MAP_COLOR_THEMES = [
  {
    id: 'original',
    label: 'Original',
    labelCn: '原配色',
    // null palette = keep the style's own colours.
    background: null,
    textColor: null,
    lineColors: null,
    swatch: ['#FFFFFF', '#0F4C81', '#8B5E34'],
  },
  {
    id: 'sunset',
    label: 'Sunset',
    labelCn: '暖阳',
    background: '#2B1608',
    textColor: '#FFE8D6',
    lineColors: { coast: '#FFB26B', major: '#FF8C42', minor: '#C96F4A', contour: '#E8A87C' },
    swatch: ['#2B1608', '#FF8C42', '#FFE8D6'],
  },
  {
    id: 'ocean',
    label: 'Ocean',
    labelCn: '海蓝',
    background: '#062A3A',
    textColor: '#E3F4FA',
    lineColors: { coast: '#7FD1E8', major: '#2EA6C9', minor: '#1B6E8C', contour: '#A8DFF0' },
    swatch: ['#062A3A', '#2EA6C9', '#E3F4FA'],
  },
  {
    id: 'forest',
    label: 'Forest',
    labelCn: '森绿',
    background: '#12241A',
    textColor: '#E6F2E4',
    lineColors: { coast: '#9FD8A8', major: '#4CAF7D', minor: '#2E7D5B', contour: '#C4E8C9' },
    swatch: ['#12241A', '#4CAF7D', '#E6F2E4'],
  },
  {
    id: 'rose',
    label: 'Rose',
    labelCn: '玫瑰',
    background: '#2A1220',
    textColor: '#FCE7F1',
    lineColors: { coast: '#F2A7C3', major: '#E5638F', minor: '#A94A6E', contour: '#F7C9DA' },
    swatch: ['#2A1220', '#E5638F', '#FCE7F1'],
  },
  {
    id: 'mono',
    label: 'Mono',
    labelCn: '黑白',
    background: '#FFFFFF',
    textColor: '#111111',
    lineColors: { coast: '#111111', major: '#333333', minor: '#777777', contour: '#555555' },
    swatch: ['#FFFFFF', '#333333', '#111111'],
  },
];

export const DEFAULT_MAP_COLOR_THEME_ID = 'original';

export function normalizeColorTheme(id) {
  return MAP_COLOR_THEMES.some((t) => t.id === id) ? id : DEFAULT_MAP_COLOR_THEME_ID;
}

export function getColorTheme(id) {
  return MAP_COLOR_THEMES.find((t) => t.id === normalizeColorTheme(id)) || MAP_COLOR_THEMES[0];
}

// Apply a theme palette to a style entry. Widths, opacities, showMinor
// and contour are carried over untouched; the input style is not
// mutated. 'original' (and unknown ids) return the style as-is.
export function applyColorTheme(style, themeId) {
  const base = typeof style === 'string' ? getStyle(style) : style || getStyle('grid');
  const theme = getColorTheme(themeId);
  if (!theme.lineColors) return base;
  return {
    ...base,
    // Transparent styles keep the photo sky; solid styles recolour.
    background: base.background ? theme.background : null,
    textColor: theme.textColor,
    lineColors: { ...theme.lineColors },
    colorTheme: theme.id,
  };
}

// Single entry point for preview + export: state.style may be a style
// id or an already-themed style object (the screen passes the object
// it previewed); state.colorTheme re-applies idempotently either way.
export function resolveThemedStyle(state = {}) {
  const base = typeof state.style === 'string' ? getStyle(state.style) : state.style || getStyle('grid');
  return applyColorTheme(base, state.colorTheme);
}

export function colorThemeSummary(state = {}) {
  return getColorTheme(state.colorTheme).labelCn;
}

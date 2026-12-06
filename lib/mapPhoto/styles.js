// Map Photo styles. A style is only a rendering config - line colour,
// width, opacity and which kinds are shown - applied to the SAME local
// vector data. Switching styles never re-downloads anything, and preview
// and export use the same style object, so what you see is what you get.
// background: null means "transparent, let the photo sky show through"
// (the original grid look, using the preset sky colour as a fade);
// otherwise a solid background colour for the map area.

export const MAP_PHOTO_STYLES = [
  {
    id: 'grid',
    label: 'Grid',
    labelCn: '网格线稿',
    background: null,
    textColor: '#FFFFFF',
    lineColors: { coast: '#FFFFFF', major: '#FFFFFF', minor: '#FFFFFF' },
    widths: { coast: 1.2, major: 0.9, minor: 0.6 },
    opacities: { coast: 0.95, major: 0.85, minor: 0.6 },
    showMinor: true,
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    labelCn: '蓝图',
    background: '#0F4C81',
    textColor: '#FFFFFF',
    lineColors: { coast: '#FFFFFF', major: '#FFFFFF', minor: '#FFFFFF' },
    widths: { coast: 1.6, major: 1.2, minor: 0.8 },
    opacities: { coast: 0.95, major: 0.9, minor: 0.7 },
    showMinor: true,
  },
  {
    id: 'minimal',
    label: 'Minimal',
    labelCn: '极简黑白',
    background: '#FFFFFF',
    textColor: '#111111',
    lineColors: { coast: '#111111', major: '#111111', minor: '#111111' },
    widths: { coast: 1.2, major: 1.0, minor: 0.6 },
    opacities: { coast: 1, major: 0.9, minor: 0.6 },
    showMinor: false,
  },
  {
    id: 'neon',
    label: 'Neon',
    labelCn: '夜光',
    background: '#050510',
    textColor: '#E8F6FF',
    lineColors: { coast: '#00E5FF', major: '#7C4DFF', minor: '#4D7CFE' },
    widths: { coast: 1.4, major: 1.0, minor: 0.7 },
    opacities: { coast: 0.95, major: 0.9, minor: 0.7 },
    showMinor: true,
  },
  {
    id: 'vintage',
    label: 'Vintage',
    labelCn: '复古纸质',
    background: '#F3E9D2',
    textColor: '#5A3E1B',
    lineColors: { coast: '#8B5E34', major: '#8B5E34', minor: '#8B5E34' },
    widths: { coast: 1.3, major: 1.0, minor: 0.7 },
    opacities: { coast: 0.95, major: 0.85, minor: 0.65 },
    showMinor: true,
  },
  {
    id: 'topo',
    label: 'Topo',
    labelCn: '地形等高线',
    background: null,
    textColor: '#FFFFFF',
    // Coast drawn blue (reads as river / water in the reference images);
    // minor streets extra thin so the street grid reads as fine linework.
    // Real contours (kind:"contour", P4) draw white: thin lines, index
    // contours (every 5th) thicker and more opaque.
    lineColors: { coast: '#8FC3E8', major: '#FFFFFF', minor: '#EAF4FB', contour: '#FFFFFF' },
    widths: { coast: 1.1, major: 0.8, minor: 0.45, contour: 0.5, contourIndex: 0.9 },
    opacities: { coast: 0.9, major: 0.85, minor: 0.5, contour: 0.55, contourIndex: 0.8 },
    showMinor: true,
    // contour: true draws real kind:"contour" lines when the preset has
    // them; presets without real data fall back to the schematic rings
    // (see render.js contourRings). Labelled on screen + README.
    contour: true,
  },
];

export const DEFAULT_MAP_PHOTO_STYLE_ID = 'grid';

export function getStyle(id) {
  return MAP_PHOTO_STYLES.find((s) => s.id === id) || MAP_PHOTO_STYLES[0];
}

// Map Photo colour theme tests (2026-12-14, serial round 19 batch 6).
// Run on the build machine:  node scripts/mapPhotoColorThemeTests.mjs
// Covers lib/mapPhoto/colorTheme.js (palette options, default/unknown
// fallback, transparent-style rule, style axes untouched) plus source
// guards that preview and export resolve the same themed style, so
// PNG / SVG / HTML-PDF cannot drift. Colour theme is separate from
// map style (widths/kinds/contours) and from title style/font.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-color-theme-'));
for (const name of ['styles', 'colorTheme']) {
  const src = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './styles'", "from './styles.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), src);
}
const styles = await import(path.join(tmp, 'styles.mjs'));
const {
  MAP_COLOR_THEMES, DEFAULT_MAP_COLOR_THEME_ID, normalizeColorTheme,
  getColorTheme, applyColorTheme, resolveThemedStyle, colorThemeSummary,
} = await import(path.join(tmp, 'colorTheme.mjs'));

const HEX = /^#[0-9A-Fa-f]{6}$/;

test('six themes, unique ids, original first, palettes complete', () => {
  assert.equal(MAP_COLOR_THEMES.length, 6);
  assert.equal(new Set(MAP_COLOR_THEMES.map((t) => t.id)).size, 6);
  assert.equal(MAP_COLOR_THEMES[0].id, 'original');
  assert.equal(DEFAULT_MAP_COLOR_THEME_ID, 'original');
  for (const t of MAP_COLOR_THEMES) {
    assert.ok(t.label && t.labelCn, t.id);
    assert.equal(t.swatch.length, 3, t.id);
    for (const c of t.swatch) assert.match(c, HEX, `${t.id} swatch`);
    if (t.id === 'original') {
      assert.equal(t.lineColors, null);
      continue;
    }
    assert.match(t.background, HEX, t.id);
    assert.match(t.textColor, HEX, t.id);
    for (const kind of ['coast', 'major', 'minor', 'contour']) {
      assert.match(t.lineColors[kind], HEX, `${t.id}.${kind}`);
    }
  }
});

test('missing / unknown theme falls back to original (old rendering)', () => {
  for (const id of [undefined, null, '', 'nope', 42]) {
    assert.equal(normalizeColorTheme(id), 'original');
    assert.equal(getColorTheme(id).id, 'original');
  }
  assert.equal(normalizeColorTheme('sunset'), 'sunset');
  assert.equal(colorThemeSummary({}), '原配色');
  assert.equal(colorThemeSummary({ colorTheme: 'ocean' }), '海蓝');
  // Original returns the very same style object, colours untouched.
  const grid = styles.getStyle('grid');
  assert.equal(applyColorTheme(grid, 'original'), grid);
  assert.equal(applyColorTheme(grid, 'nope'), grid);
  assert.equal(resolveThemedStyle({ style: 'blueprint' }), styles.getStyle('blueprint'));
  assert.equal(resolveThemedStyle({}).id, 'grid');
});

test('theme recolours solid styles, keeps transparent styles transparent', () => {
  const blueprint = applyColorTheme(styles.getStyle('blueprint'), 'sunset');
  assert.equal(blueprint.background, '#2B1608');
  assert.equal(blueprint.textColor, '#FFE8D6');
  assert.equal(blueprint.lineColors.major, '#FF8C42');
  assert.equal(blueprint.colorTheme, 'sunset');
  for (const id of ['grid', 'topo']) {
    const themed = applyColorTheme(styles.getStyle(id), 'ocean');
    assert.equal(themed.background, null, `${id} keeps photo sky`);
    assert.equal(themed.lineColors.coast, '#7FD1E8');
    assert.equal(themed.textColor, '#E3F4FA');
  }
});

test('theme never touches style axes or mutates the base style', () => {
  for (const st of styles.MAP_PHOTO_STYLES) {
    const before = JSON.stringify(st);
    const themed = applyColorTheme(st, 'forest');
    assert.equal(JSON.stringify(st), before, `${st.id} not mutated`);
    assert.equal(themed.id, st.id);
    assert.deepEqual(themed.widths, st.widths, st.id);
    assert.deepEqual(themed.opacities, st.opacities, st.id);
    assert.equal(themed.showMinor, st.showMinor, st.id);
    assert.equal(Boolean(themed.contour), Boolean(st.contour), st.id);
  }
});

test('resolveThemedStyle is idempotent for preview object + theme id', () => {
  const preview = applyColorTheme(styles.getStyle('neon'), 'rose');
  const exported = resolveThemedStyle({ style: preview, colorTheme: 'rose' });
  assert.deepEqual(exported.lineColors, preview.lineColors);
  assert.equal(exported.background, preview.background);
  assert.equal(exported.textColor, preview.textColor);
  // Style id + theme id resolves the same as the preview object.
  const byId = resolveThemedStyle({ style: 'neon', colorTheme: 'rose' });
  assert.deepEqual(byId.lineColors, preview.lineColors);
  assert.equal(byId.background, preview.background);
});

test('exporter resolves the themed style everywhere it drew the style', () => {
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(src.includes("from './colorTheme'"));
  assert.equal((src.match(/const style = resolveThemedStyle\(state\);/g) || []).length, 5);
  assert.ok(!src.includes("typeof state.style === 'string'"), 'no unthemed style resolution left');
});

test('preview offers theme chips with swatches, separate from title controls', () => {
  const src = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  assert.ok(src.includes("from '../../lib/mapPhoto/colorTheme'"));
  assert.ok(src.includes('MAP_COLOR_THEMES.map'));
  assert.ok(src.includes('applyColorTheme(getStyle(styleId), colorTheme)'));
  assert.ok(src.includes('colorTheme, titleStyle') || src.includes('titleFont, titleWeight, colorTheme'));
  assert.ok(src.includes('配色主题'));
  assert.ok(src.includes('不改变标题版式与字体'));
});

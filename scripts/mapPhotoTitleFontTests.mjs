// Map Photo title font / weight tests (2026-12-14 batch).
// Run on the build machine:  node scripts/mapPhotoTitleFontTests.mjs
// Covers lib/mapPhoto/titleFont.js (options, defaults, unknown-id
// fallback, width factors) plus source guards that preview, SVG and
// HTML/PDF export all resolve the same face (exporter.js /
// MapPhotoScreen.js / render.js), so the three exports cannot drift.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-title-font-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/titleFont.js'), path.join(tmp, 'titleFont.mjs'));
const {
  TITLE_FONTS, TITLE_WEIGHTS, normalizeTitleFont, normalizeTitleWeight,
  resolveTitleFont, titleWidthFactor, titleFontSummary,
} = await import(path.join(tmp, 'titleFont.mjs'));

test('five system fonts, unique ids, rn + css families present', () => {
  assert.equal(TITLE_FONTS.length, 5);
  assert.equal(new Set(TITLE_FONTS.map((f) => f.id)).size, 5);
  for (const f of TITLE_FONTS) {
    assert.ok(f.label && f.rnFamily && f.cssFamily.includes(','), f.id);
    assert.ok(f.widthFactor >= 1, `${f.id} widthFactor must not shrink the title zone`);
  }
  assert.equal(TITLE_FONTS[0].id, 'georgia');
  assert.equal(TITLE_FONTS[0].widthFactor, 1);
});

test('four weights ascending, semibold is the default', () => {
  assert.deepEqual(TITLE_WEIGHTS.map((w) => w.value), ['300', '400', '600', '800']);
  assert.equal(resolveTitleFont({}).weightId, 'semibold');
  assert.equal(resolveTitleFont({}).weightValue, '600');
});

test('missing / unknown ids fall back to Georgia semibold (old rendering)', () => {
  for (const state of [{}, undefined, { titleFont: 'nope', titleWeight: 'huge' }, { titleFont: null, titleWeight: 900 }]) {
    const tf = resolveTitleFont(state);
    assert.equal(tf.fontId, 'georgia');
    assert.equal(tf.rnFamily, 'Georgia');
    assert.equal(tf.cssFamily, "Georgia, 'Times New Roman', serif");
    assert.equal(tf.weightValue, '600');
  }
  assert.equal(normalizeTitleFont('didot'), 'didot');
  assert.equal(normalizeTitleWeight('bold'), 'bold');
});

test('each font resolves its own preview/export families', () => {
  const didot = resolveTitleFont({ titleFont: 'didot', titleWeight: 'light' });
  assert.equal(didot.rnFamily, 'Didot');
  assert.ok(didot.cssFamily.startsWith('Didot,'));
  assert.equal(didot.weightValue, '300');
  const courier = resolveTitleFont({ titleFont: 'courier', titleWeight: 'bold' });
  assert.equal(courier.rnFamily, 'Courier New');
  assert.ok(courier.cssFamily.endsWith('monospace'));
  assert.equal(courier.weightValue, '800');
});

test('width factors widen only the wider faces', () => {
  assert.equal(titleWidthFactor(undefined), 1);
  assert.equal(titleWidthFactor('georgia'), 1);
  assert.ok(titleWidthFactor('courier') > titleWidthFactor('avenir'));
  assert.ok(titleWidthFactor('avenir') > 1);
  assert.equal(titleFontSummary({ titleFont: 'avenir', titleWeight: 'regular' }), '现代无衬 · 常规');
});

test('exporter resolves the shared face in SVG titles and HTML', () => {
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(src.includes("from './titleFont'"));
  assert.equal((src.match(/const tf = resolveTitleFont\(state\);/g) || []).length, 4);
  // Title text uses the resolved stack/weight; map labels keep Georgia.
  assert.ok((src.match(/font-family="\$\{tf\.cssFamily\}"/g) || []).length >= 20);
  assert.ok((src.match(/font-weight="\$\{tf\.weightValue\}"/g) || []).length >= 9);
  assert.ok(src.includes('font-family:${tf.cssFamily}'));
  assert.ok((src.match(/font-weight:\$\{tf\.weightValue\}/g) || []).length >= 9);
  assert.ok(src.includes('titleFont: state.titleFont'));
});

test('preview applies the same face and offers font/weight chips', () => {
  const src = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  assert.ok(src.includes("from '../../lib/mapPhoto/titleFont'"));
  assert.ok(src.includes('TITLE_FONTS.map'));
  assert.ok(src.includes('TITLE_WEIGHTS.map'));
  assert.ok((src.match(/titleFontStyle/g) || []).length >= 8);
  assert.ok((src.match(/titleSubFontStyle/g) || []).length >= 10);
  assert.ok(src.includes('titleFont, titleWeight, colorTheme, frameStyle, annotations, route, bbox, pinCoords'));
});

test('render title zone/glyph widths scale by the font factor', () => {
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/render.js'), 'utf8');
  assert.ok(src.includes("from './titleFont'"));
  assert.equal((src.match(/const wf = titleWidthFactor\(titleFont\);/g) || []).length, 2);
  assert.ok((src.match(/\* wf\)/g) || []).length >= 20);
});

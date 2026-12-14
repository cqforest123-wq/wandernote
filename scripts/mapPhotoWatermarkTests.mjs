// Map Photo signature watermark tests (2026-12-14, serial round 23 batch 5).
// Run on the build machine:  node scripts/mapPhotoWatermarkTests.mjs
// Covers lib/mapPhoto/watermark.js (text normalisation/cap, position and
// tone fallback, corner layout at reference and scaled sizes, long-text
// shrink-to-fit reconciliation, degenerate sizes, SVG/HTML escaping)
// plus source guards that preview and export draw the same layout, so
// PNG / SVG / HTML-PDF cannot drift (and HTML never double-draws).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-watermark-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/watermark.js'), path.join(tmp, 'watermark.mjs'));
const {
  MAX_WATERMARK_CHARS, WATERMARK_POSITIONS, WATERMARK_TONES,
  DEFAULT_WATERMARK_POS, DEFAULT_WATERMARK_TONE,
  normalizeWatermarkPos, normalizeWatermarkTone, normalizeWatermarkText,
  watermarkSummary, watermarkTextUnits, watermarkLayout,
  watermarkSvg, watermarkHtml,
} = await import(path.join(tmp, 'watermark.mjs'));

test('four positions, two tones, defaults bottom-right light', () => {
  assert.equal(WATERMARK_POSITIONS.length, 4);
  assert.equal(new Set(WATERMARK_POSITIONS.map((p) => p.id)).size, 4);
  assert.equal(WATERMARK_TONES.length, 2);
  assert.equal(DEFAULT_WATERMARK_POS, 'bottom-right');
  assert.equal(DEFAULT_WATERMARK_TONE, 'light');
  for (const p of WATERMARK_POSITIONS) assert.ok(p.labelCn, p.id);
  for (const t of WATERMARK_TONES) assert.match(t.color, /^#[0-9A-Fa-f]{6}$/, t.id);
});

test('missing / unknown position and tone fall back to defaults', () => {
  for (const id of [undefined, null, '', 'middle', 42]) {
    assert.equal(normalizeWatermarkPos(id), 'bottom-right');
    assert.equal(normalizeWatermarkTone(id), 'light');
  }
  assert.equal(normalizeWatermarkPos('top-left'), 'top-left');
  assert.equal(normalizeWatermarkTone('dark'), 'dark');
});

test('text normalisation: trim, collapse whitespace, strip controls, cap', () => {
  assert.equal(normalizeWatermarkText('  Tao   Li  '), 'Tao Li');
  assert.equal(normalizeWatermarkText('a\nb\tc'), 'a b c');
  assert.equal(normalizeWatermarkText('a\u0000b\u001Fc'), 'a b c');
  assert.equal(normalizeWatermarkText(undefined), '');
  assert.equal(normalizeWatermarkText(null), '');
  const long = '字'.repeat(MAX_WATERMARK_CHARS + 25);
  assert.equal([...normalizeWatermarkText(long)].length, MAX_WATERMARK_CHARS);
  // Cap counts code points, not UTF-16 units (astral glyph stays whole).
  const astral = '𐀀'.repeat(MAX_WATERMARK_CHARS + 5);
  assert.equal([...normalizeWatermarkText(astral)].length, MAX_WATERMARK_CHARS);
});

test('empty text draws nothing anywhere (old rendering unchanged)', () => {
  for (const state of [{}, { watermarkText: '' }, { watermarkText: '   ' }, null, undefined]) {
    assert.equal(watermarkLayout(state, 360, 480), null);
    assert.equal(watermarkSvg(state, 360, 480), '');
    assert.equal(watermarkHtml(state, 360, 480), '');
  }
  assert.equal(watermarkSummary({}), '无署名');
  assert.equal(
    watermarkSummary({ watermarkText: 'Tao', watermarkPos: 'top-left', watermarkTone: 'dark' }),
    '「Tao」·左上·深色字',
  );
});

test('corner layout at 360 reference: anchor point, pad, font', () => {
  const br = watermarkLayout({ watermarkText: 'Tao Li' }, 360, 480);
  assert.deepEqual(
    { x: br.x, y: br.y, pad: br.pad, fontSize: br.fontSize, anchor: br.anchor, color: br.color },
    { x: 348, y: 468, pad: 12, fontSize: 11, anchor: 'end', color: '#FFFFFF' },
  );
  const tl = watermarkLayout({ watermarkText: 'Tao Li', watermarkPos: 'top-left' }, 360, 480);
  assert.deepEqual({ x: tl.x, y: tl.y, anchor: tl.anchor }, { x: 12, y: 23, anchor: 'start' });
  const bl = watermarkLayout({ watermarkText: 'Tao Li', watermarkPos: 'bottom-left', watermarkTone: 'dark' }, 360, 480);
  assert.deepEqual({ x: bl.x, y: bl.y, color: bl.color }, { x: 12, y: 468, color: '#111111' });
  const tr = watermarkLayout({ watermarkText: 'Tao Li', watermarkPos: 'top-right' }, 360, 480);
  assert.deepEqual({ x: tr.x, y: tr.y, anchor: tr.anchor }, { x: 348, y: 23, anchor: 'end' });
});

test('layout scales with canvas width (4K proportions preserved)', () => {
  const big = watermarkLayout({ watermarkText: 'Tao Li' }, 720, 960);
  assert.equal(big.pad, 24);
  assert.equal(big.fontSize, 22);
  assert.equal(big.x, 720 - 24);
  assert.equal(big.y, 960 - 24);
  const small = watermarkLayout({ watermarkText: 'Tao Li' }, 180, 240);
  assert.equal(small.pad, 6);
  assert.equal(small.fontSize, 5.5);
});

test('width estimate reconciles: units x font + letter-spacing gaps', () => {
  assert.equal(watermarkTextUnits('你好'), 2);
  assert.equal(watermarkTextUnits('AB'), 1.1);
  assert.equal(watermarkTextUnits('A B'), 1.4);
  const l = watermarkLayout({ watermarkText: '你好世界' }, 360, 480);
  assert.equal(l.estWidth, 4 * 11 + 3 * 1);
  assert.equal(l.maxWidth, 360 - 24);
  assert.equal(l.fits, true);
});

test('long signature shrinks to fit one line, never below floor', () => {
  const text = '字'.repeat(MAX_WATERMARK_CHARS);
  const l = watermarkLayout({ watermarkText: text }, 360, 480);
  assert.ok(l.fontSize < 11, `shrunk: ${l.fontSize}`);
  assert.ok(l.fontSize >= 7, `floor: ${l.fontSize}`);
  assert.equal(l.fits, true);
  assert.ok(l.estWidth <= l.maxWidth + 0.01, `${l.estWidth} <= ${l.maxWidth}`);
  // Reconciliation still holds after shrinking.
  const gaps = MAX_WATERMARK_CHARS - 1;
  assert.ok(Math.abs(l.estWidth - (MAX_WATERMARK_CHARS * l.fontSize + gaps * l.letterSpacing)) < 0.6);
});

test('degenerate canvases draw nothing', () => {
  for (const [w, h] of [[0, 480], [360, 0], [NaN, 480], [360, Infinity], [60, 480], [360, 30], [-360, 480]]) {
    assert.equal(watermarkLayout({ watermarkText: 'Tao' }, w, h), null, `${w}x${h}`);
    assert.equal(watermarkSvg({ watermarkText: 'Tao' }, w, h), '', `${w}x${h}`);
  }
});

test('svg and html carry the same layout and escape user text', () => {
  const state = { watermarkText: '<Tao & "Li">', watermarkPos: 'bottom-left', watermarkTone: 'dark' };
  const svg = watermarkSvg(state, 360, 480);
  assert.ok(svg.includes('x="12"'), svg);
  assert.ok(svg.includes('y="468"'), svg);
  assert.ok(svg.includes('text-anchor="start"'), svg);
  assert.ok(svg.includes('fill="#111111"'), svg);
  assert.ok(svg.includes('&lt;Tao &amp; &quot;Li&quot;&gt;'), svg);
  assert.ok(!svg.includes('<Tao'), 'raw user text must not reach SVG');
  const html = watermarkHtml(state, 360, 480);
  assert.ok(html.includes('left:12px;bottom:12px'), html);
  assert.ok(html.includes('color:#111111'), html);
  assert.ok(html.includes('font-size:11px'), html);
  assert.ok(html.includes('&lt;Tao &amp; &quot;Li&quot;&gt;'), html);
  const htmlTr = watermarkHtml({ watermarkText: 'Tao', watermarkPos: 'top-right' }, 360, 480);
  assert.ok(htmlTr.includes('right:12px;top:12px'), htmlTr);
});

test('preview and exporter draw the same watermark (source guards)', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/watermark'"));
  assert.ok(screen.includes('WATERMARK_POSITIONS.map'));
  assert.ok(screen.includes('WATERMARK_TONES.map'));
  assert.ok(screen.includes('watermarkLayout({ watermarkText, watermarkPos, watermarkTone }, layoutW, totalHeight)'));
  assert.ok(screen.includes('watermarkText, watermarkPos, watermarkTone,'), 'export state carries watermark');
  assert.ok(screen.includes('署名水印'));
  assert.ok(screen.includes('不是隐藏防伪水印'), 'honest scope in UI text');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(exporter.includes("from './watermark'"));
  assert.ok(exporter.includes('watermarkSvg(state, mapWidth, mapHeight)'));
  assert.ok(exporter.includes('watermarkHtml(state, totalWidth, totalHeight)'));
  // HTML embeds the map SVG; the embedded copy must not draw it twice.
  assert.ok(exporter.includes('includeWatermark: false'));
});

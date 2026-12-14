// Map Photo frame / margin tests (2026-12-14, serial round 22 batch 5).
// Run on the build machine:  node scripts/mapPhotoFrameTests.mjs
// Covers lib/mapPhoto/frame.js (options, default/unknown fallback,
// band/line geometry at reference and scaled sizes, polaroid asymmetry,
// degenerate sizes) plus source guards that preview and export draw
// the same frameGeometry, so PNG / SVG / HTML-PDF cannot drift.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-frame-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/frame.js'), path.join(tmp, 'frame.mjs'));
const {
  FRAME_OPTIONS, DEFAULT_FRAME_ID, normalizeFrame, getFrame,
  frameSummary, frameGeometry, frameSvg, frameHtml,
} = await import(path.join(tmp, 'frame.mjs'));

const HEX = /^#[0-9A-Fa-f]{6}$/;

test('seven options, unique ids, none first, swatches valid', () => {
  assert.equal(FRAME_OPTIONS.length, 7);
  assert.equal(new Set(FRAME_OPTIONS.map((f) => f.id)).size, 7);
  assert.equal(FRAME_OPTIONS[0].id, 'none');
  assert.equal(DEFAULT_FRAME_ID, 'none');
  for (const f of FRAME_OPTIONS) {
    assert.ok(f.labelCn, f.id);
    assert.ok(f.swatch.length >= 1, f.id);
    for (const c of f.swatch) assert.match(c, HEX, `${f.id} swatch`);
  }
});

test('missing / unknown frame falls back to none (old rendering)', () => {
  for (const id of [undefined, null, '', 'nope', 42]) {
    assert.equal(normalizeFrame(id), 'none');
    assert.equal(getFrame(id).id, 'none');
    assert.deepEqual(frameGeometry(id, 360, 480), { id: 'none', bands: [], lines: [] });
  }
  assert.equal(normalizeFrame('polaroid'), 'polaroid');
  assert.equal(frameSummary({}), '无边框');
  assert.equal(frameSummary({ frameStyle: 'white-margin' }), '白色留白');
  assert.deepEqual(frameGeometry({}, 360, 480).bands, []);
});

test('thin lines: inset geometry at 360 reference, scaled at 720', () => {
  const g = frameGeometry('thin-white', 360, 480);
  assert.equal(g.bands.length, 0);
  assert.equal(g.lines.length, 1);
  assert.deepEqual(
    { x: g.lines[0].x, y: g.lines[0].y, w: g.lines[0].w, h: g.lines[0].h, color: g.lines[0].color },
    { x: 10, y: 10, w: 340, h: 460, color: '#FFFFFF' },
  );
  const dark = frameGeometry({ frameStyle: 'thin-dark' }, 360, 480);
  assert.equal(dark.lines[0].color, '#111111');
  assert.equal(dark.lines[0].x, 10);
  const big = frameGeometry('thin-white', 720, 960);
  assert.equal(big.lines[0].x, 20);
  assert.equal(big.lines[0].w, 680);
  assert.equal(big.lines[0].strokeWidth, 3);
});

test('double white: two lines, inner thicker and further inset', () => {
  const g = frameGeometry('double-white', 360, 480);
  assert.equal(g.lines.length, 2);
  assert.equal(g.lines[0].x, 8);
  assert.equal(g.lines[1].x, 14);
  assert.ok(g.lines[1].strokeWidth > g.lines[0].strokeWidth);
  assert.ok(g.lines.every((l) => l.color === '#FFFFFF'));
});

test('margin bands cover all four edges without overlap, inner line at band edge', () => {
  for (const [id, bandColor] of [['white-margin', '#FFFFFF'], ['black-margin', '#111111']]) {
    const g = frameGeometry(id, 360, 480);
    assert.equal(g.bands.length, 4, id);
    assert.ok(g.bands.every((b) => b.color === bandColor), id);
    const [top, bottom, left, right] = g.bands;
    assert.deepEqual([top.x, top.y, top.w, top.h], [0, 0, 360, 20], id);
    assert.deepEqual([bottom.x, bottom.y, bottom.w, bottom.h], [0, 460, 360, 20], id);
    assert.deepEqual([left.x, left.y, left.w, left.h], [0, 20, 20, 440], id);
    assert.deepEqual([right.x, right.y, right.w, right.h], [340, 20, 20, 440], id);
    // Band area = canvas minus inner window, corners counted once.
    const area = g.bands.reduce((s, b) => s + b.w * b.h, 0);
    assert.equal(area, 360 * 480 - 320 * 440, id);
    assert.equal(g.lines.length, 1, id);
    assert.equal(g.lines[0].x, 20, id);
    assert.equal(g.lines[0].w, 320, id);
  }
});

test('polaroid: bottom band much wider, inner line follows it', () => {
  const g = frameGeometry('polaroid', 360, 480);
  const [top, bottom, left] = g.bands;
  assert.equal(top.h, 16);
  assert.equal(left.w, 16);
  assert.equal(bottom.h, 54);
  assert.equal(bottom.y, 480 - 54);
  assert.ok(g.bands.every((b) => b.color === '#FFFFFF'));
  assert.equal(g.lines.length, 1);
  assert.equal(g.lines[0].x, 16);
  assert.equal(g.lines[0].y, 16);
  assert.equal(g.lines[0].h, 480 - 16 - 54);
});

test('degenerate sizes draw nothing, small canvas clamps inside', () => {
  for (const [w, h] of [[0, 480], [360, 0], [NaN, 480], [360, Infinity], [30, 30], [-360, 480]]) {
    assert.deepEqual(frameGeometry('white-margin', w, h).bands, [], `${w}x${h}`);
    assert.deepEqual(frameGeometry('thin-white', w, h).lines, [], `${w}x${h}`);
  }
  const small = frameGeometry('polaroid', 90, 120);
  for (const b of small.bands) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 90 && b.y + b.h <= 120, JSON.stringify(b));
  }
  for (const l of small.lines) {
    assert.ok(l.x >= 0 && l.y >= 0 && l.x + l.w <= 90 && l.y + l.h <= 120, JSON.stringify(l));
  }
});

test('svg and html fragments carry the same geometry', () => {
  const svg = frameSvg({ frameStyle: 'white-margin' }, 360, 480);
  assert.equal((svg.match(/<rect/g) || []).length, 5); // 4 bands + 1 line
  assert.ok(svg.includes('fill="#FFFFFF"'));
  assert.ok(svg.includes('stroke="#111111"'));
  // Line outer edge at 20, stroke 1 centred -> x 20.5, width 319.
  assert.ok(svg.includes('x="20.5"'), svg);
  assert.ok(svg.includes('width="319"'), svg);
  const html = frameHtml({ frameStyle: 'white-margin' }, 360, 480);
  assert.equal((html.match(/<div/g) || []).length, 5);
  assert.ok(html.includes('left:20px;top:20px;width:320px;height:440px'));
  assert.ok(html.includes('background:#FFFFFF'));
  assert.equal(frameSvg({}, 360, 480), '');
  assert.equal(frameHtml({}, 360, 480), '');
});

test('preview and exporter draw the same frame (source guards)', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/frame'"));
  assert.ok(screen.includes('FRAME_OPTIONS.map'));
  assert.ok(screen.includes('frameGeometry(frameStyle, layoutW, totalHeight)'));
  assert.ok(screen.includes('frameStyle,'), 'export state carries frameStyle');
  assert.ok(screen.includes('边框留白'));
  assert.ok(screen.includes('盖住画面最外一圈'), 'honest overlay scope in UI text');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(exporter.includes("from './frame'"));
  assert.ok(exporter.includes('frameSvg(state, mapWidth, mapHeight)'));
  assert.ok(exporter.includes('frameHtml(state, totalWidth, totalHeight)'));
});

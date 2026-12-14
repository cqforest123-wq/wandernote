// Map Photo scale bar + north arrow tests (2026-12-14, round 24 batch 5).
// Run on the build machine:  node scripts/mapPhotoScaleBarTests.mjs
// Covers lib/mapPhoto/scaleBar.js (option fallback, layout math and
// reconciliation against projection.js, invalid-input refusal, SVG/HTML
// same-layout rendering) plus source guards that preview, standalone
// SVG and HTML/PDF all draw the same layout and HTML never double-draws.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-scalebar-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/projection.js'), path.join(tmp, 'projection.mjs'));
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/scaleBar.js'), 'utf8')
  .replaceAll("from './projection'", "from './projection.mjs'");
fs.writeFileSync(path.join(tmp, 'scaleBar.mjs'), src);
const {
  SCALE_BAR_OPTIONS, DEFAULT_SCALE_BAR, normalizeScaleBar,
  scaleBarSummary, scaleBarLayout, scaleBarSvg, scaleBarHtml,
} = await import(path.join(tmp, 'scaleBar.mjs'));
const { niceScaleKm, scaleBarWidthPx } = await import(path.join(tmp, 'projection.mjs'));

const BBOX = [113.8, 22.4, 114.2, 22.7]; // Shenzhen-ish window
const LAT = 22.55;

test('options and default: shown unless explicitly hidden', () => {
  assert.deepEqual(SCALE_BAR_OPTIONS.map((o) => o.id), ['on', 'off']);
  assert.equal(DEFAULT_SCALE_BAR, 'on');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeScaleBar(id), 'on');
  assert.equal(normalizeScaleBar('off'), 'off');
  assert.match(scaleBarSummary({}), /显示/);
  assert.match(scaleBarSummary({ scaleBar: 'off' }), /隐藏/);
});

test('layout reconciles with projection math', () => {
  const l = scaleBarLayout({}, BBOX, LAT, 360, 300);
  assert.ok(l);
  const { km, widthKm } = niceScaleKm(BBOX, LAT);
  assert.equal(l.km, km);
  assert.equal(l.label, `0 — ${km} km`);
  assert.ok(Math.abs(l.barPx - scaleBarWidthPx(km, BBOX, LAT, 360)) < 0.01);
  assert.ok(Math.abs(l.barPx * l.kmPerPx - km) < 0.02, 'barPx * kmPerPx = labelled km');
  assert.ok(Math.abs(l.halfPx + l.half2Px - l.barPx) < 0.01, 'halves sum to whole');
  assert.equal(l.reconciles, true);
  assert.ok(Math.abs(l.widthKm - widthKm) < 0.01);
});

test('geometry: bottom-left block above attribution, north arrow right of bar', () => {
  const l = scaleBarLayout({}, BBOX, LAT, 360, 300);
  assert.equal(l.x, 16);
  assert.ok(l.barY < l.labelY && l.labelY < 300 - 14, 'label above attribution row');
  assert.ok(l.north.x > l.x + l.barPx, 'arrow clear of bar end');
  assert.ok(l.north.tipY < l.north.baseY, 'arrow points up');
  assert.equal(l.north.label, 'N');
  const big = scaleBarLayout({}, BBOX, LAT, 720, 600);
  assert.ok(Math.abs(big.barPx - l.barPx * 2) < 0.02, 'bar scales with canvas');
  assert.equal(big.x, 32);
});

test('hidden or invalid inputs draw nothing, never a made-up bar', () => {
  assert.equal(scaleBarLayout({ scaleBar: 'off' }, BBOX, LAT, 360, 300), null);
  for (const bad of [undefined, null, [], [114.2, 22.4, 113.8, 22.7],
    [113.8, 22.7, 114.2, 22.4], [113.8, 22.4, 114.2], ['a', 22.4, 114.2, 22.7],
    [-181, 22.4, 114.2, 22.7], [113.8, -90, 114.2, 22.7]]) {
    assert.equal(scaleBarLayout({}, bad, LAT, 360, 300), null, JSON.stringify(bad));
  }
  for (const badLat of [undefined, NaN, 91, -91]) {
    assert.equal(scaleBarLayout({}, BBOX, badLat, 360, 300), null, String(badLat));
  }
  assert.equal(scaleBarLayout({}, BBOX, LAT, 100, 300), null, 'canvas too narrow');
  assert.equal(scaleBarLayout({}, BBOX, LAT, 360, 60), null, 'canvas too short');
  assert.equal(scaleBarSvg({ scaleBar: 'off' }, BBOX, LAT, 360, 300, '#fff'), '');
  assert.equal(scaleBarHtml({}, null, LAT, 360, 300, '#fff'), '');
});

test('latitude correction: same longitude span is narrower near poles', () => {
  const eq = scaleBarLayout({}, [0, -0.15, 0.4, 0.15], 0, 360, 300);
  const north = scaleBarLayout({}, [0, 59.85, 0.4, 60.15], 60, 360, 300);
  assert.ok(eq && north);
  assert.ok(north.widthKm < eq.widthKm * 0.55, 'cos(60) ~ 0.5');
  assert.equal(eq.reconciles, true);
  assert.equal(north.reconciles, true);
});

test('SVG and HTML render the same layout numbers', () => {
  const l = scaleBarLayout({}, BBOX, LAT, 360, 300);
  const svg = scaleBarSvg({}, BBOX, LAT, 360, 300, '#ABCDEF');
  assert.ok(svg.includes(`width="${l.halfPx}"`), 'svg first half');
  assert.ok(svg.includes(`width="${l.half2Px}"`), 'svg second half');
  assert.ok(svg.includes(l.label) && svg.includes('>N</text>'));
  assert.ok(svg.includes('#ABCDEF'));
  const html = scaleBarHtml({}, BBOX, LAT, 360, 300, '#ABCDEF');
  assert.ok(html.includes(`width:${l.halfPx}px`), 'html first half');
  assert.ok(html.includes(`width:${l.half2Px}px`), 'html second half');
  assert.ok(html.includes(l.label) && html.includes('>N</div>'));
});

test('source guards: preview and export share the layout, no double-draw', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes('scaleBarLayout'), 'preview uses scaleBarLayout');
  assert.ok(screen.includes('scaleBar,'), 'export state carries the toggle');
  assert.ok(!screen.includes('{ km: 5, widthKm: 20 }'), 'made-up fallback bar gone');
  assert.ok(exporter.includes('scaleBarSvg'), 'standalone SVG draws it');
  assert.ok(exporter.includes('scaleBarHtml'), 'HTML/PDF draws it');
  assert.ok(exporter.includes('includeScaleBar: false'), 'embedded SVG skips it');
});

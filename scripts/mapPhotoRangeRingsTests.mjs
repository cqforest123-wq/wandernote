// Map Photo range rings (distance circles around the pin) tests
// (2026-12-15, round 26 batch 5).
// Run on the build machine:  node scripts/mapPhotoRangeRingsTests.mjs
// Covers lib/mapPhoto/rangeRings.js (option fallback/default-off,
// step choice, ellipse radii reconciliation against both axis
// km-per-px, off-canvas label dropping, invalid-input refusal, SVG
// rendering) plus source guards that preview and standalone SVG draw
// the same layout and the HTML path carries it via the embedded SVG
// exactly once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-rangerings-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/projection.js'), path.join(tmp, 'projection.mjs'));
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/rangeRings.js'), 'utf8')
  .replaceAll("from './projection'", "from './projection.mjs'");
fs.writeFileSync(path.join(tmp, 'rangeRings.mjs'), src);
const {
  RANGE_RINGS_OPTIONS, DEFAULT_RANGE_RINGS, RANGE_RING_STEPS_KM,
  RANGE_RING_COUNT, normalizeRangeRings, rangeRingsSummary,
  kmPerPxAxes, rangeRingStepKm, formatRangeRingLabel,
  rangeRingsLayout, rangeRingsSvg,
} = await import(path.join(tmp, 'rangeRings.mjs'));

const BBOX = [106.3, 29.3, 106.7, 29.7]; // Chongqing-ish 0.4 degree window
const LAT = 29.5;
const PIN = { x: 180, y: 150 };
const ON = { rangeRings: 'on' };

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(RANGE_RINGS_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_RANGE_RINGS, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeRangeRings(id), 'off');
  assert.equal(normalizeRangeRings('on'), 'on');
  assert.match(rangeRingsSummary({}), /隐藏/);
  assert.match(rangeRingsSummary(ON), /显示/);
  assert.equal(rangeRingsLayout({}, BBOX, LAT, PIN, 360, 300), null, 'default off draws nothing');
  assert.equal(rangeRingsLayout({ rangeRings: 'off' }, BBOX, LAT, PIN, 360, 300), null);
});

test('step choice: round km steps, first ring near 1/6 canvas width', () => {
  assert.deepEqual(RANGE_RING_STEPS_KM, [0.5, 1, 2, 5, 10, 20, 50]);
  assert.equal(RANGE_RING_COUNT, 3);
  // 0.4 deg lng at 29.5N on 360px: ~0.108 km/px, 60px target ~6.5 km.
  const { kmPerPxX } = kmPerPxAxes(BBOX, LAT, 360, 300);
  assert.ok(Math.abs(kmPerPxX - 0.1077) < 0.001);
  assert.equal(rangeRingStepKm(kmPerPxX, 360), 5);
  assert.equal(rangeRingStepKm(0.01, 360), 0.5, 'very zoomed in: finest step');
  assert.equal(rangeRingStepKm(2, 360), 50, 'very zoomed out: coarsest step');
  assert.equal(rangeRingStepKm(0, 360), null);
  assert.equal(rangeRingStepKm(NaN, 360), null);
  assert.equal(rangeRingStepKm(0.1, 0), null);
  assert.equal(formatRangeRingLabel(5), '5 km');
  assert.equal(formatRangeRingLabel(0.5), '0.5 km');
});

test('layout reconciles: radii times axis km-per-px return labelled km', () => {
  const l = rangeRingsLayout(ON, BBOX, LAT, PIN, 360, 300);
  assert.ok(l);
  assert.equal(l.stepKm, 5);
  assert.deepEqual(l.rings.map((r) => r.km), [5, 10, 15]);
  assert.deepEqual(l.rings.map((r) => r.label), ['5 km', '10 km', '15 km']);
  assert.equal(l.cx, 180);
  assert.equal(l.cy, 150);
  assert.equal(l.reconciles, true);
  const { kmPerPxX, kmPerPxY } = kmPerPxAxes(BBOX, LAT, 360, 300);
  for (const r of l.rings) {
    assert.ok(Math.abs(r.rx * kmPerPxX - r.km) < 0.02, `rx ${r.km}`);
    assert.ok(Math.abs(r.ry * kmPerPxY - r.km) < 0.02, `ry ${r.km}`);
  }
  // Canvas aspect stretches the bbox, so rings are honest ellipses:
  // wider than tall here (x axis covers fewer km per px than y).
  assert.ok(l.rings[0].rx > l.rings[0].ry);
  // Radii scale exactly with distance.
  assert.ok(Math.abs(l.rings[1].rx - 2 * l.rings[0].rx) < 0.02);
  assert.ok(Math.abs(l.rings[2].ry - 3 * l.rings[0].ry) < 0.02);
});

test('labels drop when off-canvas, ellipses stay', () => {
  const l = rangeRingsLayout(ON, BBOX, LAT, PIN, 360, 300);
  assert.equal(l.rings[0].labelVisible, true);
  // Pin near the top: outer ring top (60 - 3*ry) is above the canvas.
  const top = rangeRingsLayout(ON, BBOX, LAT, { x: 180, y: 60 }, 360, 300);
  assert.equal(top.rings[2].labelVisible, false);
  assert.ok(top.rings[2].labelY < 0);
  assert.equal(top.rings.length, 3, 'ellipse kept, only label dropped');
  // Pin near the left edge: no label fits horizontally.
  const edge = rangeRingsLayout(ON, BBOX, LAT, { x: 8, y: 150 }, 360, 300);
  assert.ok(edge.rings.every((r) => !r.labelVisible));
  assert.equal(edge.rings.length, 3, 'ellipses still drawn, clipped by canvas');
});

test('invalid inputs draw nothing, never made-up rings', () => {
  for (const bbox of [null, undefined, [], [1, 2, 3], [106.7, 29.3, 106.3, 29.7],
    [-200, 0, 0, 10], [0, -90, 10, 0], ['a', 0, 1, 1]]) {
    assert.equal(rangeRingsLayout(ON, bbox, LAT, PIN, 360, 300), null, JSON.stringify(bbox));
  }
  assert.equal(rangeRingsLayout(ON, BBOX, 91, PIN, 360, 300), null, 'latitude out of range');
  assert.equal(rangeRingsLayout(ON, BBOX, NaN, PIN, 360, 300), null);
  assert.equal(rangeRingsLayout(ON, BBOX, LAT, null, 360, 300), null, 'no pin');
  assert.equal(rangeRingsLayout(ON, BBOX, LAT, { x: NaN, y: 10 }, 360, 300), null);
  assert.equal(rangeRingsLayout(ON, BBOX, LAT, PIN, 100, 300), null, 'canvas too narrow');
  assert.equal(rangeRingsLayout(ON, BBOX, LAT, PIN, 360, 60), null, 'canvas too short');
});

test('southern hemisphere and zoomed-in window still reconcile', () => {
  const l = rangeRingsLayout(ON, [-58.7, -34.9, -58.3, -34.5], -34.7, PIN, 360, 300);
  assert.ok(l);
  assert.equal(l.reconciles, true);
  // Small 0.04 degree window: finer step, rings still round km.
  const zoom = rangeRingsLayout(ON, [106.48, 29.48, 106.52, 29.52], LAT, PIN, 360, 300);
  assert.ok(zoom);
  assert.equal(zoom.stepKm, 0.5);
  assert.deepEqual(zoom.rings.map((r) => r.km), [0.5, 1, 1.5]);
  assert.equal(zoom.reconciles, true);
});

test('SVG fragment carries every ellipse once, visible labels only', () => {
  const l = rangeRingsLayout(ON, BBOX, LAT, PIN, 360, 300);
  const svg = rangeRingsSvg(ON, BBOX, LAT, PIN, 360, 300, '#FFFFFF');
  assert.equal((svg.match(/<ellipse /g) || []).length, 3);
  const visible = l.rings.filter((r) => r.labelVisible);
  assert.equal((svg.match(/<text /g) || []).length, visible.length);
  for (const r of visible) assert.ok(svg.includes(r.label), r.label);
  assert.equal(rangeRingsSvg({}, BBOX, LAT, PIN, 360, 300, '#FFFFFF'), '', 'off = empty');
  assert.equal(rangeRingsSvg(ON, null, LAT, PIN, 360, 300, '#FFFFFF'), '', 'no bbox = empty');
});

test('source guards: preview and SVG share the layout, HTML carries it once', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /rangeRingsLayout\(\{ rangeRings \}, bbox, preset\.center\.lat, pinPx, layoutW, mapHeightPx\)/);
  assert.match(screen, /rangeRings,/);
  assert.match(exporter, /rangeRingsSvg\(state, state\.bbox/);
  // HTML embeds the map SVG (rings inside it) and must not add a
  // second range-rings overlay of its own.
  assert.equal((exporter.match(/rangeRingsSvg\(/g) || []).length, 1);
  assert.doesNotMatch(exporter, /rangeRingsHtml/);
});

// Map Photo graticule (lat/lng grid) tests (2026-12-15, round 25 batch 5).
// Run on the build machine:  node scripts/mapPhotoGraticuleTests.mjs
// Covers lib/mapPhoto/graticule.js (option fallback/default-off, step
// choice, layout reconciliation against projection.js, camera-shift
// registration, invalid-input refusal, SVG rendering) plus source
// guards that preview and standalone SVG draw the same layout and the
// HTML path carries it via the embedded SVG exactly once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-graticule-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/projection.js'), path.join(tmp, 'projection.mjs'));
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/graticule.js'), 'utf8')
  .replaceAll("from './projection'", "from './projection.mjs'");
fs.writeFileSync(path.join(tmp, 'graticule.mjs'), src);
const {
  GRATICULE_OPTIONS, DEFAULT_GRATICULE, GRATICULE_STEPS,
  normalizeGraticule, graticuleSummary, graticuleStep,
  formatGraticuleLabel, graticuleLayout, graticuleSvg,
} = await import(path.join(tmp, 'graticule.mjs'));
const { project } = await import(path.join(tmp, 'projection.mjs'));

const BBOX = [106.3, 29.3, 106.7, 29.7]; // Chongqing-ish 0.4 degree window
const ON = { graticule: 'on' };

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(GRATICULE_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_GRATICULE, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeGraticule(id), 'off');
  assert.equal(normalizeGraticule('on'), 'on');
  assert.match(graticuleSummary({}), /隐藏/);
  assert.match(graticuleSummary(ON), /显示/);
  assert.equal(graticuleLayout({}, BBOX, 360, 300), null, 'default off draws nothing');
  assert.equal(graticuleLayout({ graticule: 'off' }, BBOX, 360, 300), null);
});

test('step choice: round steps, about four intervals across', () => {
  assert.deepEqual(GRATICULE_STEPS, [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]);
  assert.equal(graticuleStep(0.4), 0.1);
  assert.equal(graticuleStep(0.08), 0.02);
  assert.equal(graticuleStep(4), 1);
  assert.equal(graticuleStep(30), 5);
  assert.equal(graticuleStep(0), null);
  assert.equal(graticuleStep(NaN), null);
  assert.equal(graticuleStep(-1), null);
});

test('labels: hemisphere and decimals follow the step', () => {
  assert.equal(formatGraticuleLabel(106.5, 'lng', 0.1), '106.5°E');
  assert.equal(formatGraticuleLabel(-0.12, 'lng', 0.01), '0.12°W');
  assert.equal(formatGraticuleLabel(29.5, 'lat', 0.1), '29.5°N');
  assert.equal(formatGraticuleLabel(-33.9, 'lat', 0.1), '33.9°S');
  assert.equal(formatGraticuleLabel(107, 'lng', 1), '107°E');
});

test('layout reconciles with projection math', () => {
  const l = graticuleLayout(ON, BBOX, 360, 300);
  assert.ok(l);
  assert.equal(l.step, 0.1);
  assert.deepEqual(l.lngLines.map((x) => x.value), [106.4, 106.5, 106.6]);
  assert.deepEqual(l.latLines.map((x) => x.value), [29.4, 29.5, 29.6]);
  assert.equal(l.reconciles, true);
  for (const line of l.lngLines) {
    assert.ok(Math.abs(project(line.value, BBOX[1], BBOX, 360, 300).x - line.x) < 0.01);
    assert.match(line.label, /°E$/);
  }
  for (const line of l.latLines) {
    assert.ok(Math.abs(project(BBOX[0], line.value, BBOX, 360, 300).y - line.y) < 0.01);
    assert.match(line.label, /°N$/);
  }
  // Longitude spacing is even (Mercator x is linear in longitude).
  const gaps = l.lngLines.slice(1).map((x, i) => x.x - l.lngLines[i].x);
  assert.ok(Math.abs(gaps[0] - gaps[1]) < 0.05);
  assert.ok(Math.abs(gaps[0] - 90) < 0.01, '0.1 degree of 0.4 span on 360px = 90px');
});

test('camera shift: latitude lines move with the linework, off-canvas drops', () => {
  const base = graticuleLayout(ON, BBOX, 360, 300, 0);
  const shifted = graticuleLayout(ON, BBOX, 360, 300, 40);
  assert.equal(shifted.latLines.length, base.latLines.length);
  shifted.latLines.forEach((line, i) => {
    assert.ok(Math.abs(line.y - (base.latLines[i].y + 40)) < 0.01);
  });
  assert.deepEqual(shifted.lngLines.map((x) => x.x), base.lngLines.map((x) => x.x));
  assert.equal(shifted.reconciles, true);
  // A huge shift pushes every latitude line off-canvas: dropped, not clipped.
  const gone = graticuleLayout(ON, BBOX, 360, 300, 1000);
  assert.equal(gone.latLines.length, 0);
  assert.ok(gone.lngLines.length > 0);
});

test('invalid or empty inputs draw nothing, never a made-up grid', () => {
  for (const bbox of [null, undefined, [], [1, 2, 3], [106.7, 29.3, 106.3, 29.7],
    [106.3, 29.7, 106.7, 29.3], [-200, 0, 0, 10], [0, -90, 10, 0], ['a', 0, 1, 1]]) {
    assert.equal(graticuleLayout(ON, bbox, 360, 300), null, JSON.stringify(bbox));
  }
  assert.equal(graticuleLayout(ON, BBOX, 100, 300), null, 'canvas too narrow');
  assert.equal(graticuleLayout(ON, BBOX, 360, 60), null, 'canvas too short');
  assert.equal(graticuleLayout(ON, BBOX, NaN, 300), null);
  // Tiny window with no round line inside at the chosen step.
  assert.equal(graticuleLayout(ON, [106.501, 29.501, 106.509, 29.509], 360, 300), null);
});

test('southern / western hemispheres label correctly', () => {
  const l = graticuleLayout(ON, [-58.7, -34.9, -58.3, -34.5], 360, 300);
  assert.ok(l);
  assert.ok(l.lngLines.every((x) => x.label.endsWith('°W')));
  assert.ok(l.latLines.every((x) => x.label.endsWith('°S')));
  assert.equal(l.reconciles, true);
});

test('SVG fragment carries every line and label once', () => {
  const l = graticuleLayout(ON, BBOX, 360, 300);
  const svg = graticuleSvg(ON, BBOX, 360, 300, 0, '#FFFFFF');
  assert.equal((svg.match(/<line /g) || []).length, l.lngLines.length + l.latLines.length);
  for (const line of [...l.lngLines, ...l.latLines]) {
    assert.ok(svg.includes(line.label), line.label);
  }
  assert.equal(graticuleSvg({}, BBOX, 360, 300, 0, '#FFFFFF'), '', 'off = empty');
  assert.equal(graticuleSvg(ON, null, 360, 300, 0, '#FFFFFF'), '', 'no bbox = empty');
});

test('source guards: preview and SVG share the layout, HTML carries it once', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /graticuleLayout\(\{ graticule \}, bbox, layoutW, mapHeightPx, mapOffsetY\)/);
  assert.match(screen, /graticule,/);
  assert.match(exporter, /graticuleSvg\(state, state\.bbox/);
  // HTML embeds the map SVG (grid inside it) and must not add a second
  // graticule overlay of its own.
  assert.equal((exporter.match(/graticuleSvg\(/g) || []).length, 1);
  assert.doesNotMatch(exporter, /graticuleHtml/);
});

// Map Photo compass rose tests (2026-12-15, round 27 batch 5).
// Run on the build machine:  node scripts/mapPhotoCompassTests.mjs
// Covers lib/mapPhoto/compass.js (option fallback/default-off,
// bearing vectors, eight-point geometry reconciliation, corner
// placement and scaling, small-canvas refusal, SVG rendering) plus
// source guards that preview and standalone SVG draw the same
// layout and the HTML path carries it via the embedded SVG once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-compass-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/compass.js'), path.join(tmp, 'compass.mjs'));
const {
  COMPASS_OPTIONS, DEFAULT_COMPASS, COMPASS_POINTS,
  normalizeCompass, compassSummary, bearingVector,
  compassLayout, compassSvg,
} = await import(path.join(tmp, 'compass.mjs'));

const ON = { compass: 'on' };

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(COMPASS_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_COMPASS, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeCompass(id), 'off');
  assert.equal(normalizeCompass('on'), 'on');
  assert.match(compassSummary({}), /隐藏/);
  assert.match(compassSummary(ON), /显示/);
  assert.equal(compassLayout({}, 360, 300), null, 'default off draws nothing');
  assert.equal(compassLayout({ compass: 'off' }, 360, 300), null);
  assert.equal(compassSvg({}, 360, 300, '#FFF'), '');
});

test('points: eight bearings clockwise from north', () => {
  assert.deepEqual(COMPASS_POINTS.map((p) => p.id),
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
  assert.deepEqual(COMPASS_POINTS.filter((p) => p.cardinal).map((p) => p.id),
    ['N', 'E', 'S', 'W']);
  const n = bearingVector(0);
  assert.ok(Math.abs(n.x) < 1e-9 && Math.abs(n.y + 1) < 1e-9, 'north is up');
  const e = bearingVector(90);
  assert.ok(Math.abs(e.x - 1) < 1e-9 && Math.abs(e.y) < 1e-9, 'east is right');
  const se = bearingVector(135);
  assert.ok(se.x > 0.7 && se.y > 0.7, 'south-east is down-right');
});

test('layout reconciles: angles, symmetry, label ring, north tip', () => {
  const l = compassLayout(ON, 360, 300);
  assert.ok(l);
  assert.equal(l.reconciles, true);
  assert.equal(l.points.length, 8);
  assert.deepEqual(l.points.map((p) => p.angleDeg), [0, 45, 90, 135, 180, 225, 270, 315]);
  const north = l.points[0];
  assert.equal(north.x2, l.cx);
  assert.ok(Math.abs(north.y2 - (l.cy - l.radius)) < 0.02, 'north tick reaches ring');
  assert.equal(l.northArrow.tipY, north.y2, 'arrow tip touches ring at north tick');
  const east = l.points[2];
  const west = l.points[6];
  assert.ok(Math.abs((east.x2 + west.x2) / 2 - l.cx) < 0.02, 'E/W symmetric');
  // Cardinal ticks longer than intercardinal ticks.
  const len = (p) => Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
  assert.ok(len(north) > len(l.points[1]), 'cardinal longer than NE');
  assert.ok(north.labelFontSize > l.points[1].labelFontSize, 'cardinal label bigger');
});

test('placement: top-right corner, fully inside canvas', () => {
  const l = compassLayout(ON, 360, 300);
  assert.ok(l.cx > 360 / 2, 'right half');
  assert.ok(l.cy < 300 / 2, 'top half');
  assert.ok(l.cx + l.labelRadius <= 360, 'labels inside right edge');
  assert.ok(l.cy - l.labelRadius >= 0, 'labels inside top edge');
  assert.ok(l.cx - l.labelRadius >= 0 && l.cy + l.labelRadius <= 300);
});

test('scaling: double width doubles radius, still reconciles', () => {
  const a = compassLayout(ON, 360, 300);
  const b = compassLayout(ON, 720, 600);
  assert.ok(Math.abs(b.radius - a.radius * 2) < 0.02);
  assert.ok(Math.abs(b.labelRadius - a.labelRadius * 2) < 0.02);
  assert.equal(b.reconciles, true);
  assert.ok(b.cx + b.labelRadius <= 720);
});

test('refusal: canvas too small or invalid draws nothing', () => {
  for (const [w, h] of [[179, 300], [360, 139], [0, 300], [360, 0],
    [NaN, 300], [360, Infinity], [-360, 300], ['x', 300]]) {
    assert.equal(compassLayout(ON, w, h), null, `${w}x${h}`);
    assert.equal(compassSvg(ON, w, h, '#FFF'), '');
  }
  assert.ok(compassLayout(ON, 180, 140), 'minimum canvas still draws');
});

test('svg: ring, eight ticks, eight labels, north arrow', () => {
  const svg = compassSvg(ON, 360, 300, '#123456');
  assert.match(svg, /<circle /);
  assert.equal((svg.match(/<line /g) || []).length, 8);
  assert.equal((svg.match(/<text /g) || []).length, 8);
  assert.equal((svg.match(/<polygon /g) || []).length, 1);
  for (const label of ['>N<', '>NE<', '>E<', '>SE<', '>S<', '>SW<', '>W<', '>NW<']) {
    assert.ok(svg.includes(label), label);
  }
  assert.ok(svg.includes('#123456'), 'uses caller text colour');
  assert.ok(compassSvg(ON, 360, 300).includes('#FFFFFF'), 'default colour');
});

test('source guards: preview and export share one layout, HTML once', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /compassLayout\(\{ compass \}, layoutW, mapHeightPx\)/);
  assert.match(screen, /compassGrid\.points\.map/);
  assert.match(screen, /compassGrid\.northArrow\.pointsStr/);
  assert.match(screen, /rangeRings, compass,/);
  assert.match(exporter, /import \{ compassSvg \} from '\.\/compass';/);
  assert.equal((exporter.match(/compassSvg\(state, mapWidth, mapHeight, textColor\)/g) || []).length, 1,
    'embedded SVG carries the rose exactly once, no HTML overlay');
});

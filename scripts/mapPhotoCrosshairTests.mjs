// Map Photo centre crosshair tests (2026-12-15, round 28 batch 5).
// Run: node scripts/mapPhotoCrosshairTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-crosshair-'));
for (const name of ['projection', 'crosshair']) {
  let src = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  src = src.replaceAll("from './projection'", "from './projection.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), src);
}
const {
  CROSSHAIR_OPTIONS, DEFAULT_CROSSHAIR, normalizeCrosshair,
  crosshairSummary, formatCentreCoord, crosshairLayout, crosshairSvg,
} = await import(path.join(tmp, 'crosshair.mjs'));
const { unproject, project } = await import(path.join(tmp, 'projection.mjs'));

const ON = { crosshair: 'on' };
const CQ = [106.4, 29.45, 106.7, 29.68]; // Chongqing-ish bbox

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(CROSSHAIR_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_CROSSHAIR, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeCrosshair(id), 'off');
  assert.equal(normalizeCrosshair('on'), 'on');
  assert.match(crosshairSummary({}), /隐藏/);
  assert.match(crosshairSummary(ON), /显示/);
  assert.equal(crosshairLayout({}, CQ, 360, 300), null);
  assert.equal(crosshairSvg({}, CQ, 360, 300, '#FFF'), '');
});

test('geometry: cross through exact centre, reconciles', () => {
  const l = crosshairLayout(ON, CQ, 360, 300);
  assert.equal(l.cx, 180);
  assert.equal(l.cy, 150);
  assert.ok(l.gap > l.ringR, 'lines stop short of ring');
  assert.equal(l.reconciles, true);
  // Label coordinate is the unprojected centre pixel, round-trips.
  const c = unproject(180, 150, CQ, 360, 300);
  assert.ok(Math.abs(l.centreLat - c.lat) < 1e-12);
  assert.ok(Math.abs(l.centreLng - 106.55) < 1e-9, 'lng is bbox midpoint');
  const back = project(l.centreLng, l.centreLat, CQ, 360, 300);
  assert.ok(Math.abs(back.x - 180) < 0.01 && Math.abs(back.y - 150) < 0.01);
});

test('label: hemisphere formatting, south/west', () => {
  assert.equal(formatCentreCoord(29.563, 106.5516), '29.5630°N 106.5516°E');
  assert.equal(formatCentreCoord(-43.5321, 172.6362), '43.5321°S 172.6362°E');
  assert.equal(formatCentreCoord(37.7749, -122.4194), '37.7749°N 122.4194°W');
  const l = crosshairLayout(ON, [172.5, -43.6, 172.8, -43.45], 360, 300);
  assert.match(l.label, /°S .*°E$/);
});

test('scaling: double canvas doubles ring and gap', () => {
  const a = crosshairLayout(ON, CQ, 360, 300);
  const b = crosshairLayout(ON, CQ, 720, 600);
  assert.ok(Math.abs(b.ringR - a.ringR * 2) < 0.02);
  assert.ok(Math.abs(b.gap - a.gap * 2) < 0.02);
  assert.equal(b.reconciles, true);
  assert.equal(a.label, b.label, 'same bbox, same centre label');
});

test('refusal: invalid bbox or small canvas draws nothing', () => {
  for (const bb of [null, undefined, [], [1, 2, 3], [106.7, 29.45, 106.4, 29.68],
    [106.4, 29.68, 106.7, 29.45], [106.4, 29.45, 106.4, 29.68],
    [106.4, -95, 106.7, 29.68], ['x', 29.45, 106.7, 29.68]]) {
    assert.equal(crosshairLayout(ON, bb, 360, 300), null, JSON.stringify(bb));
    assert.equal(crosshairSvg(ON, bb, 360, 300), '');
  }
  for (const [w, h] of [[159, 300], [360, 119], [0, 300], [NaN, 300], [360, Infinity]]) {
    assert.equal(crosshairLayout(ON, CQ, w, h), null, `${w}x${h}`);
  }
  assert.ok(crosshairLayout(ON, CQ, 160, 120), 'minimum canvas draws');
});

test('svg: four dashed segments, ring, dot, label', () => {
  const svg = crosshairSvg(ON, CQ, 360, 300, '#123456');
  assert.equal((svg.match(/<line /g) || []).length, 4);
  assert.equal((svg.match(/<circle /g) || []).length, 2);
  assert.equal((svg.match(/<text /g) || []).length, 1);
  assert.ok(svg.includes('stroke-dasharray'));
  assert.ok(svg.includes('#123456'));
  assert.ok(svg.includes(crosshairLayout(ON, CQ, 360, 300).label));
  assert.ok(crosshairSvg(ON, CQ, 360, 300).includes('#FFFFFF'), 'default colour');
});

test('source guards: preview and export share one layout, HTML once', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /crosshairLayout\(\{ crosshair \}, bbox, layoutW, mapHeightPx\)/);
  assert.match(screen, /crosshairGrid\.label/);
  assert.match(screen, /compass, crosshair,/);
  assert.match(exporter, /import \{ crosshairSvg \} from '\.\/crosshair';/);
  assert.equal((exporter.match(/crosshairSvg\(state, state\.bbox/g) || []).length, 1,
    'embedded SVG carries crosshair exactly once, no HTML overlay');
});

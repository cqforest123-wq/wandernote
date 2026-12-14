// Map Photo corner coordinates tests (2026-12-15, round 29 batch 5).
// Run: node scripts/mapPhotoCornerCoordsTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-corner-coords-'));
{
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/cornerCoords.js'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'cornerCoords.mjs'), src);
}
const {
  CORNER_COORDS_OPTIONS, DEFAULT_CORNER_COORDS, normalizeCornerCoords,
  cornerCoordsSummary, formatCornerCoord, cornerCoordsLayout, cornerCoordsSvg,
} = await import(path.join(tmp, 'cornerCoords.mjs'));

const ON = { cornerCoords: 'on' };
const CQ = [106.4, 29.45, 106.7, 29.68]; // Chongqing-ish bbox

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(CORNER_COORDS_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_CORNER_COORDS, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeCornerCoords(id), 'off');
  assert.equal(normalizeCornerCoords('on'), 'on');
  assert.match(cornerCoordsSummary({}), /隐藏/);
  assert.match(cornerCoordsSummary(ON), /显示/);
  assert.equal(cornerCoordsLayout({}, CQ, 360, 300), null);
  assert.equal(cornerCoordsSvg({}, CQ, 360, 300, '#FFF'), '');
});

test('geometry: four labels are exactly the bbox corners, reconciles', () => {
  const l = cornerCoordsLayout(ON, CQ, 360, 300);
  assert.deepEqual(l.corners.map((c) => c.id), ['NW', 'NE', 'SW', 'SE']);
  assert.equal(l.corners[0].label, '29.6800°N 106.4000°E');
  assert.equal(l.corners[1].label, '29.6800°N 106.7000°E');
  assert.equal(l.corners[2].label, '29.4500°N 106.4000°E');
  assert.equal(l.corners[3].label, '29.4500°N 106.7000°E');
  assert.equal(l.reconciles, true);
  for (const c of l.corners) {
    const left = c.anchor === 'start' ? c.labelX : c.labelX - c.estW;
    const right = c.anchor === 'start' ? c.labelX + c.estW : c.labelX;
    assert.ok(left >= 0 && right <= 360, `${c.id} label on canvas`);
    assert.ok(c.labelY >= l.fontSize && c.labelY <= 300);
  }
  assert.equal(l.corners[0].anchor, 'start');
  assert.equal(l.corners[1].anchor, 'end');
  assert.ok(l.corners[0].labelY < l.corners[2].labelY, 'north labels above south');
});

test('label: hemisphere formatting, south/west', () => {
  assert.equal(formatCornerCoord(-43.5321, 172.6362), '43.5321°S 172.6362°E');
  assert.equal(formatCornerCoord(37.7749, -122.4194), '37.7749°N 122.4194°W');
  const l = cornerCoordsLayout(ON, [172.5, -43.6, 172.8, -43.45], 360, 300);
  assert.match(l.corners[0].label, /°S .*°E$/);
  assert.equal(l.reconciles, true);
});

test('scaling: double canvas doubles pad and tick, same labels', () => {
  const a = cornerCoordsLayout(ON, CQ, 360, 300);
  const b = cornerCoordsLayout(ON, CQ, 720, 600);
  assert.ok(Math.abs(b.pad - a.pad * 2) < 0.02);
  assert.ok(Math.abs(b.tick - a.tick * 2) < 0.02);
  assert.deepEqual(a.corners.map((c) => c.label), b.corners.map((c) => c.label));
  assert.equal(b.reconciles, true);
});

test('refusal: invalid bbox or small canvas draws nothing', () => {
  for (const bb of [null, undefined, [], [1, 2, 3], [106.7, 29.45, 106.4, 29.68],
    [106.4, 29.68, 106.7, 29.45], [106.4, 29.45, 106.4, 29.68],
    [106.4, -95, 106.7, 29.68], [-190, 29.45, 106.7, 29.68], ['x', 29.45, 106.7, 29.68]]) {
    assert.equal(cornerCoordsLayout(ON, bb, 360, 300), null, JSON.stringify(bb));
    assert.equal(cornerCoordsSvg(ON, bb, 360, 300), '');
  }
  for (const [w, h] of [[219, 300], [360, 159], [0, 300], [NaN, 300], [360, Infinity]]) {
    assert.equal(cornerCoordsLayout(ON, CQ, w, h), null, `${w}x${h}`);
  }
  assert.ok(cornerCoordsLayout(ON, CQ, 220, 160), 'minimum canvas draws');
});

test('svg: eight tick lines and four labels', () => {
  const svg = cornerCoordsSvg(ON, CQ, 360, 300, '#123456');
  assert.equal((svg.match(/<line /g) || []).length, 8);
  assert.equal((svg.match(/<text /g) || []).length, 4);
  assert.ok(svg.includes('#123456'));
  for (const c of cornerCoordsLayout(ON, CQ, 360, 300).corners) {
    assert.ok(svg.includes(c.label), c.id);
  }
  assert.ok(cornerCoordsSvg(ON, CQ, 360, 300).includes('#FFFFFF'), 'default colour');
});

test('source guards: preview and export share one layout, HTML once', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /cornerCoordsLayout\(\{ cornerCoords \}, bbox, layoutW, mapHeightPx\)/);
  assert.match(screen, /cornerCoordsGrid\.corners\.map/);
  assert.match(screen, /compass, crosshair, cornerCoords,/);
  assert.match(exporter, /import \{ cornerCoordsSvg \} from '\.\/cornerCoords';/);
  assert.equal((exporter.match(/cornerCoordsSvg\(state, state\.bbox/g) || []).length, 1,
    'embedded SVG carries corner coords exactly once, no HTML overlay');
});

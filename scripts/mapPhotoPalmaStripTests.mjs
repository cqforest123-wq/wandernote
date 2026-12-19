// Run with /usr/local/bin/node --test scripts/mapPhotoPalmaStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-palma-'));
for (const name of ['lengthStrip', 'palmaStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'palmaStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { palmaStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等长线 Palma 比为约 0.25', () => {
  const summary = strip.summarizePalmaLengths(Array(10).fill(7));
  assert.equal(summary.topCount, 1);
  assert.equal(summary.bottomCount, 4);
  assert.equal(summary.palma, 0.25);
  assert.equal(summary.reconciles, true);
});

test('极端集中分布产生较高 Palma 比且分组不重叠', () => {
  const summary = strip.summarizePalmaLengths([1, 2, 3, 4, 5, 6, 7, 8, 9, 1000]);
  assert.ok(summary.palma > 10);
  assert.equal(summary.topCount + summary.bottomCount, 5);
  assert.ok(summary.topShare > summary.bottomShare);
});

test('有效样本少于 10 条时指标为 null 并标注样本不足', () => {
  const summary = strip.summarizePalmaLengths(Array(9).fill(3));
  assert.equal(summary.palma, null);
  assert.match(summary.undefinedReason, /样本不足/);
});

test('未知与测得无效长度分别计数', () => {
  const summary = strip.summarizePalmaLengths([1, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [1, 2, 4, 2, 7]);
});

test('份额、计数和及尾组数量均可独立复算对账', () => {
  const summary = strip.summarizePalmaLengths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null, 0]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.ok(Math.abs(summary.shareSum - 1) < 1e-15);
  assert.equal(summary.topCount, 1);
  assert.equal(summary.bottomCount, 4);
  assert.equal(summary.reconciles, true);
});

test('空集指标为 null，不冒充零', () => {
  const summary = strip.summarizePalmaLengths([]);
  assert.equal(summary.totalLength, null);
  assert.equal(summary.shareSum, null);
  assert.equal(summary.topShare, null);
  assert.equal(summary.bottomShare, null);
  assert.equal(summary.palma, null);
});

test('默认关闭；启用布局的几何、标签宽度和 SVG 可对账', () => {
  const lines = Array.from({ length: 10 }, (_, index) => line(index + 1));
  const layout = strip.palmaStripLayout(ON, lines, BBOX, 360, 1100);
  const svg = strip.palmaStripSvg(ON, lines, BBOX, 360, 1100, '#FFFFFF');
  assert.equal(strip.DEFAULT_PALMA_STRIP, 'off');
  assert.ok(layout);
  assert.equal(layout.pillY, 936);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.pillW <= 344);
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360);
  assert.ok(svg.includes(layout.label));
  assert.match(svg, /class="map-photo-palma-strip"/);
  assert.equal(strip.palmaStripLayout({}, lines, BBOX, 360, 1100), null);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /palmaStripLayout/);
  assert.match(screen, /entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.ok(screen.includes('palmaStrip: (state) => palmaStripLayout(state,'));
  assert.match(exporter, /palmaStripSvg\(state,/);
});

test('紧凑标签在窄画布内仍能容纳', () => {
  const lines = Array.from({ length: 10 }, (_, index) => line(index + 1));
  const layout = strip.palmaStripLayout(ON, lines, BBOX, 300, 1100);
  assert.ok(layout);
  assert.ok(layout.pillW <= 284);
});

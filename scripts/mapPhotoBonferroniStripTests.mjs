// Run with /usr/local/bin/node --test scripts/mapPhotoBonferroniStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-bonferroni-'));
for (const name of ['lengthStrip', 'bonferroniStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'bonferroniStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { bonferroniStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等长线 B 与 B* 均为零', () => {
  const summary = strip.summarizeBonferroniLengths(Array(5).fill(7));
  assert.equal(summary.bonferroni, 0);
  assert.equal(summary.normalizedBonferroni, 0);
});

test('极端集中时接近理论上界', () => {
  const summary = strip.summarizeBonferroniLengths([1, 1, 1e12]);
  assert.ok(Math.abs(summary.bonferroni - (1 - 1 / 3)) < 1e-10);
  assert.ok(summary.normalizedBonferroni > 0.999999999);
});

test('[1,3] 手算 B=0.25、B*=0.5', () => {
  const summary = strip.summarizeBonferroniLengths([1, 3]);
  assert.equal(summary.bonferroni, 0.25);
  assert.equal(summary.normalizedBonferroni, 0.5);
});

test('少于两条与空集均为 null，并说明单条原因', () => {
  const one = strip.summarizeBonferroniLengths([2]);
  assert.equal(one.bonferroni, null);
  assert.equal(one.normalizedBonferroni, null);
  assert.match(one.undefinedReason, /单条无分布意义/);
  const empty = strip.summarizeBonferroniLengths([]);
  assert.equal(empty.bonferroni, null);
  assert.equal(empty.normalizedBonferroni, null);
  assert.equal(empty.totalLength, null);
  assert.match(empty.undefinedReason, /无有效线长/);
});

test('未知、无效与非正分开计数，且有效/未知/无效与总数对账', () => {
  const summary = strip.summarizeBonferroniLengths([1, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [1, 2, 4, 2, 7]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.equal(summary.reconciles, true);
});

test('默认关闭；布局几何、独立复算和 SVG 接线可核对', () => {
  const lines = Array.from({ length: 8 }, (_, index) => line(index + 1));
  const layout = strip.bonferroniStripLayout(ON, lines, BBOX, 360, 1100);
  const svg = strip.bonferroniStripSvg(ON, lines, BBOX, 360, 1100, '#FFFFFF');
  assert.equal(strip.DEFAULT_BONFERRONI_STRIP, 'off');
  assert.ok(layout);
  assert.equal(layout.pillY, 958);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360);
  assert.ok(svg.includes(layout.label));
  assert.match(svg, /class="map-photo-bonferroni-strip"/);
  assert.equal(strip.bonferroniStripLayout({}, lines, BBOX, 360, 1100), null);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /bonferroniStripLayout/);
  assert.match(screen, /hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.ok(screen.includes('bonferroniStrip: (state) => bonferroniStripLayout(state,'));
  assert.match(exporter, /bonferroniStripSvg\(state,/);
});

test('300px 窄画布使用可容纳的紧凑标签', () => {
  const lines = Array.from({ length: 8 }, (_, index) => line(index + 1));
  const layout = strip.bonferroniStripLayout(ON, lines, BBOX, 300, 1000);
  assert.ok(layout);
  assert.ok(layout.pillW <= 284);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

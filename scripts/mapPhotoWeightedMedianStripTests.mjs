// Run with /usr/local/bin/node scripts/mapPhotoWeightedMedianStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-weighted-median-'));
for (const name of ['lengthStrip', 'weightedMedianStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'weightedMedianStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { weightedMedianStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等长、单条与加权长线主导样本', () => {
  assert.equal(strip.summarizeWeightedMedianLengths([7, 7, 7, 7]).weightedMedian, 7);
  assert.equal(strip.summarizeWeightedMedianLengths([123]).weightedMedian, 123);
  const summary = strip.summarizeWeightedMedianLengths([1, 1, 10]);
  assert.equal(summary.weightedMedian, 10);
  assert.equal(summary.median, 1);
  assert.equal(summary.ratio, 10);
});

test('未知、无效、非正计数分别正确且总数对账', () => {
  const summary = strip.summarizeWeightedMedianLengths([1, null, undefined, NaN, Infinity, '3', 0, -2]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [1, 2, 5, 2, 8]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.equal(summary.reconciles, true);
});

test('空集数值为 null 并说明无有效线长', () => {
  const summary = strip.summarizeWeightedMedianLengths([]);
  assert.equal(summary.weightedMedian, null);
  assert.equal(summary.median, null);
  assert.equal(summary.ratio, null);
  assert.match(summary.undefinedReason, /无有效线长/);
});

test('默认关闭、摘要文案、标签数值和布局位置可核对', () => {
  assert.equal(strip.DEFAULT_WEIGHTED_MEDIAN_STRIP, 'off');
  assert.deepEqual(strip.WEIGHTED_MEDIAN_STRIP_OPTIONS.map(({ id }) => id), ['off', 'on']);
  assert.equal(strip.normalizeWeightedMedianStrip('unknown'), 'off');
  assert.match(strip.weightedMedianStripSummary({}), /隐藏/);
  assert.match(strip.weightedMedianStripSummary(ON), /显示/);
  const layout = strip.weightedMedianStripLayout(ON, [line(1), line(2), line(3), line(4)], BBOX, 360, 900);
  assert.ok(layout);
  assert.equal(layout.pillY, 870);
  assert.equal(layout.reconciles, true);
  const expected = strip.summarizeWeightedMedianLengths(layout.lengths);
  assert.equal(layout.weightedMedian, expected.weightedMedian);
  assert.equal(layout.median, expected.median);
  assert.equal(layout.ratio, expected.weightedMedian / expected.median);
  assert.match(layout.label, /加权中位数|加权\/普通/);
  assert.match(layout.label, /普通中位数|加权\/普通/);
  assert.match(layout.label, /比值|· 比 /);
  assert.ok(layout.label.includes(String(layout.validLines)));
  assert.equal(strip.weightedMedianStripLayout({}, [line(1)], BBOX, 360, 900), null);
  assert.equal(strip.weightedMedianStripSvg({}, [line(1)], BBOX, 360, 900, '#FFFFFF'), '');
});

test('屏幕预览与 SVG/PDF/HTML exporter 注册同一状态和 SVG 条', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /weightedMedianStripLayout/);
  assert.match(screen, /weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.ok(screen.includes('weightedMedianStrip: (state) => weightedMedianStripLayout(state,'));
  assert.match(exporter, /weightedMedianStripSvg\(state,/);
  assert.match(readme, /长线拥有更大权重/);
});

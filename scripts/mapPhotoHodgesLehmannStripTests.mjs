// Run with /usr/local/bin/node scripts/mapPhotoHodgesLehmannStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-hodges-lehmann-'));
for (const name of ['lengthStrip', 'hodgesLehmannStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'hodgesLehmannStrip.mjs'));
const on = { hodgesLehmannStrip: 'on' };
const bbox = [0, 0, 1, 1];
const line = (start, end) => ({ kind: 'major', points: `${start},180 ${end},180` });
const values = (list) => list.map((v, i) => line(i * 10, i * 10 + v));
const stats = (items) => strip.hodgesLehmannStripLayout(on, items, bbox, 3000, 7000);

test('默认关闭，伪中位数与奇偶中位数样本定义一致', () => {
  assert.equal(strip.DEFAULT_HODGES_LEHMANN_STRIP, 'off');
  assert.equal(strip.normalizeHodgesLehmannStrip('bad'), 'off');
  assert.match(strip.hodgesLehmannStripSummary({}), /隐藏/);
  assert.equal(strip.hodgesLehmannStripLayout({}, values([1, 3]), bbox, 360, 1000), null);
  const symmetric = stats(values([1, 2, 4, 5]));
  const orderedLengths = [...symmetric.lengths].sort((a, b) => a - b);
  const expectedMedian = orderedLengths[1] / 2 + orderedLengths[2] / 2;
  assert.ok(Math.abs(symmetric.pseudoMedianKm - expectedMedian) < 1e-10);
  assert.equal(symmetric.pairCount, 10);
});

test('小样本按所有 i≤j 配对平均值手算', () => {
  const result = stats(values([1, 2, 10]));
  const scale = result.scale;
  assert.ok(Math.abs(result.pseudoMedianKm - scale * 3.75 / 10) < 1e-10);
  assert.equal(result.totalPairs, 6);
  assert.equal(result.truncated, false);
});

test('单样本等于自身长度且只产生一个配对', () => {
  const result = stats([line(0, 10)]);
  assert.equal(result.pairCount, 1);
  assert.equal(result.totalPairs, 1);
  assert.ok(Math.abs(result.pseudoMedianKm - result.lengths[0]) < 1e-10);
});

test('空样本与全未知明确披露无数据并对账', () => {
  const empty = stats([]);
  assert.equal(empty.pseudoMedianKm, null);
  assert.match(empty.label, /无数据.*无正长度有效线/);
  const unknown = stats([{ points: '' }, { points: undefined }]);
  assert.equal(unknown.validLines, 0);
  assert.equal(unknown.unknownLines, 2);
  assert.equal(unknown.invalidLines, 0);
  assert.equal(unknown.reconciles, true);
  assert.match(unknown.label, /未知2/);
});

test('截断配对上限有明确披露，未知/无效/非正分别对账', () => {
  const many = strip.measureHodgesLehmannStrip(Array.from({ length: 708 }, (_, i) => line(i % 350, (i % 350) + 1)), bbox, 360, 900);
  assert.equal(many.pairCount, strip.MAX_HODGES_LEHMANN_PAIRS);
  assert.equal(many.totalPairs, 708 * 709 / 2);
  assert.equal(many.truncated, true);
  assert.match(strip.hodgesLehmannStripLabel(many), /截断/);
  const mixed = stats([line(0, 5), { points: '' }, { points: 'bad,1 2,2' }, { points: '1,1 1,1' }]);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unknownLines, 1);
  assert.equal(mixed.invalidLines, 2);
  assert.equal(mixed.nonpositiveLines, 1);
  assert.equal(mixed.reconciles, true);
});

test('预览与导出登记共用布局和 SVG 输出', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/hodgesLehmannStrip'"));
  assert.ok(screen.includes('hodgesLehmannStripLayout({ hodgesLehmannStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './hodgesLehmannStrip'"));
  assert.equal((exporter.match(/\$\{hodgesLehmannStripSvg\(/g) || []).length, 1);
  const result = stats(values([1, 2, 10]));
  const svg = strip.hodgesLehmannStripSvg(on, values([1, 2, 10]), bbox, 3000, 7000, '#FFF');
  assert.match(svg, /map-photo-hodges-lehmann-strip/);
  assert.ok(svg.includes(result.label));
  assert.equal(result.pillY, 5966.67);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

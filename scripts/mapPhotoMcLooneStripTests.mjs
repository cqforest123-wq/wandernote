// Run with node --test scripts/mapPhotoMcLooneStripTests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-mc-loone-'));
const lengthSource = await readFile(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lengthStrip.mjs'), lengthSource);
const stripSource = await readFile(path.join(root, 'lib/mapPhoto/mcLooneStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'mcLooneStrip.mjs'), stripSource.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'"));
const strip = await import(pathToFileURL(path.join(temporary, 'mcLooneStrip.mjs')));

test('[1,2,3,4] 中位数 2.5、下均值 1.5、指数 0.6', () => {
  const result = strip.summarizeMcLooneLengths([1, 2, 3, 4]);
  assert.equal(result.median, 2.5);
  assert.equal(result.belowMedianMean, 1.5);
  assert.equal(result.mcLoone, 0.6);
});
test('等长为 1；[1,1,1,10] 无低于中位数的值时为 1', () => {
  assert.equal(strip.summarizeMcLooneLengths([4, 4, 4, 4]).mcLoone, 1);
  assert.equal(strip.summarizeMcLooneLengths([1, 1, 1, 10]).mcLoone, 1);
});
test('最大值缩放避免溢出且保持尺度不变', () => {
  const ordinary = strip.summarizeMcLooneLengths([1, 2, 3, 4]);
  const large = strip.summarizeMcLooneLengths([1e307, 2e307, 3e307, 4e307]);
  assert.ok(Math.abs(ordinary.mcLoone - large.mcLoone) < 1e-12);
});
test('有效线少于两条为 null 并注明原因', () => {
  const result = strip.summarizeMcLooneLengths([3]);
  assert.equal(result.mcLoone, null);
  assert.match(result.undefinedReason, /1 条/);
});
test('未知、无效、非正计数分别对账', () => {
  const result = strip.summarizeMcLooneLengths([2, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([result.validLines, result.unknownLines, result.invalidLines, result.nonPositiveLines, result.totalLines], [1, 2, 4, 2, 7]);
  assert.equal(result.reconciles, true);
});
test('默认关闭；pill 几何、标签和 SVG class 一致', () => {
  assert.equal(strip.DEFAULT_MC_LOONE_STRIP, 'off');
  const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
  const lines = [line(10), line(20), line(30), line(40)];
  const bbox = [0, 0, 1, 1];
  const layout = strip.mcLooneStripLayout({ mcLooneStrip: 'on' }, lines, bbox, 360, 1124);
  assert.ok(layout);
  assert.equal(layout.pillY, 1078);
  assert.match(layout.label, /M=\d\.\d{3}/);
  assert.equal(layout.reconciles, true);
  assert.equal(strip.mcLooneStripLayout({}, lines, bbox, 360, 1124), null);
  assert.equal(strip.mcLooneStripSvg({}, lines, bbox, 360, 1124, '#fff'), '');
  assert.ok(strip.mcLooneStripSvg({ mcLooneStrip: 'on' }, lines, bbox, 360, 1124, '#fff').includes('class="map-photo-mc-loone-strip"'));
});
test('屏幕预览、state 尾部字段与导出器接线一致', async () => {
  const screen = await readFile(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = await readFile(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /mcLooneStripLayout/);
  assert.match(screen, /lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.match(exporter, /lCvStripSvg\(state,[\s\S]*?mcLooneStripSvg\(state,/);
});

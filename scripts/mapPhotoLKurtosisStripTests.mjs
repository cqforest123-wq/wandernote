// Run with node --test scripts/mapPhotoLKurtosisStripTests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-l-kurtosis-'));
const lengthSource = await readFile(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lengthStrip.mjs'), lengthSource);
const stripSource = await readFile(path.join(root, 'lib/mapPhoto/lKurtosisStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lKurtosisStrip.mjs'), stripSource.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'"));
const strip = await import(pathToFileURL(path.join(temporary, 'lKurtosisStrip.mjs')));

test('[1,2,3,8] 的手算 τ₄=6/11', () => {
  const result = strip.summarizeLKurtosisLengths([1, 2, 3, 8]);
  assert.ok(Math.abs(result.lKurtosis - 6 / 11) < 1e-12);
  assert.ok(Math.abs(result.lambda2 - 11 / 6) < 1e-12);
  assert.ok(Math.abs(result.lambda4 - 1) < 1e-12);
});
test('等长样本 λ₂=0 时 τ₄ 为零', () => assert.equal(strip.summarizeLKurtosisLengths([4, 4, 4, 4]).lKurtosis, 0));
test('有效线长少于四条时为 null 并说明原因', () => {
  const result = strip.summarizeLKurtosisLengths([3, 5, 7]);
  assert.equal(result.lKurtosis, null);
  assert.match(result.undefinedReason, /3 条/);
});
test('未知、无效、非正计数分别对账', () => {
  const result = strip.summarizeLKurtosisLengths([2, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([result.validLines, result.unknownLines, result.invalidLines, result.nonPositiveLines, result.totalLines], [1, 2, 4, 2, 7]);
  assert.equal(result.reconciles, true);
});
test('按最大值缩放后指标不变', () => {
  const a = strip.summarizeLKurtosisLengths([1, 2, 3, 8]).lKurtosis;
  const b = strip.summarizeLKurtosisLengths([10, 20, 30, 80]).lKurtosis;
  assert.ok(Math.abs(a - b) < 1e-12);
});
test('理论范围边界仅吸收 1e-12 内浮点误差', () => {
  const bounded = stripSource.match(/function bounded\(value\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(bounded, /1e-12/);
  assert.match(bounded, /-0\.25/);
  assert.match(bounded, /return value < -0\.25 \|\| value > 1 \? null : value/);
});
test('默认关闭；pillY=1030u，预览与导出同源', async () => {
  assert.equal(strip.DEFAULT_L_KURTOSIS_STRIP, 'off');
  const line = (y) => ({ points: [[0, y], [0.1, y]] });
  const lines = [line(0.1), line(0.2), line(0.3), line(0.8)];
  const bbox = [0, 0, 1, 1];
  const layout = strip.lKurtosisStripLayout({ lKurtosisStrip: 'on' }, lines, bbox, 360, 1100);
  assert.ok(layout);
  assert.equal(layout.pillY, 1030);
  assert.equal(layout.reconciles, true);
  assert.equal(strip.lKurtosisStripLayout({}, lines, bbox, 360, 1100), null);
  assert.ok(strip.lKurtosisStripSvg({ lKurtosisStrip: 'on' }, lines, bbox, 360, 1100, '#fff').includes(layout.label));
  const screen = await readFile(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = await readFile(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /lKurtosisStripLayout/);
  assert.match(screen, /lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.match(exporter, /lKurtosisStripSvg\(state,/);
});

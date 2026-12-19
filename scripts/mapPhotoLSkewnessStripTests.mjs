// Run with node --test scripts/mapPhotoLSkewnessStripTests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, copyFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-l-skewness-'));
const lengthSource = await readFile(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lengthStrip.mjs'), lengthSource);
const stripSource = await readFile(path.join(root, 'lib/mapPhoto/lSkewnessStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lSkewnessStrip.mjs'), stripSource.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'"));
const strip = await import(pathToFileURL(path.join(temporary, 'lSkewnessStrip.mjs')));

test('等长线 τ₃ 为零', () => assert.equal(strip.summarizeLSkewnessLengths([4, 4, 4, 4]).lSkewness, 0));
test('对称样本 τ₃ 约为零', () => assert.ok(Math.abs(strip.summarizeLSkewnessLengths([1, 2, 3, 4]).lSkewness) < 1e-12));
test('右偏样本 τ₃ 为正', () => assert.ok(strip.summarizeLSkewnessLengths([1, 2, 3, 8]).lSkewness > 0));
test('镜像左偏样本 τ₃ 互为相反数', () => {
  const right = strip.summarizeLSkewnessLengths([1, 2, 3, 8]).lSkewness;
  const left = strip.summarizeLSkewnessLengths([1, 6, 7, 8]).lSkewness;
  assert.ok(right > 0 && left < 0);
  assert.ok(Math.abs(right + left) < 1e-12);
  // 手算 [1,2,3,8]：b₀=3.5，b₁=8/3，b₂=9/4；λ₂=11/6，λ₃=1，τ₃=6/11。
  assert.ok(Math.abs(right - 6 / 11) < 1e-12);
});
test('有效线长少于三条时为 null 并说明原因', () => {
  const result = strip.summarizeLSkewnessLengths([3, 5]);
  assert.equal(result.lSkewness, null);
  assert.match(result.undefinedReason, /2 条/);
});
test('未知、无效、非正计数分别对账', () => {
  const result = strip.summarizeLSkewnessLengths([2, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([result.validLines, result.unknownLines, result.invalidLines, result.nonPositiveLines, result.totalLines], [1, 2, 4, 2, 7]);
  assert.equal(result.reconciles, true);
});
test('默认关闭；尺度不变且预览布局与导出同源', async () => {
  const a = strip.summarizeLSkewnessLengths([1, 2, 3, 8]).lSkewness;
  const b = strip.summarizeLSkewnessLengths([1000, 2000, 3000, 8000]).lSkewness;
  assert.equal(strip.DEFAULT_L_SKEWNESS_STRIP, 'off');
  assert.ok(Math.abs(a - b) < 1e-12);
  const line = (y) => ({ points: [[0, y], [0.1, y]] });
  const layout = strip.lSkewnessStripLayout({ lSkewnessStrip: 'on' }, [line(0.1), line(0.2), line(0.3), line(0.8)], [0, 0, 1, 1], 360, 1100);
  assert.ok(layout);
  assert.equal(layout.pillY, 1006);
  assert.equal(layout.reconciles, true);
  assert.equal(strip.lSkewnessStripLayout({}, [line(0.1), line(0.2), line(0.3)], [0, 0, 1, 1], 360, 1100), null);
  assert.ok(strip.lSkewnessStripSvg({ lSkewnessStrip: 'on' }, [line(0.1), line(0.2), line(0.3), line(0.8)], [0, 0, 1, 1], 360, 1100, '#fff').includes(layout.label));
  const screen = await readFile(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = await readFile(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /lSkewnessStripLayout/);
  assert.match(screen, /meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.match(exporter, /lSkewnessStripSvg\(state,/);
});

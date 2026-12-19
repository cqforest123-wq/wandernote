// Run with node --test scripts/mapPhotoLCvStripTests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-l-cv-'));
const lengthSource = await readFile(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lengthStrip.mjs'), lengthSource);
const stripSource = await readFile(path.join(root, 'lib/mapPhoto/lCvStrip.js'), 'utf8');
await writeFile(path.join(temporary, 'lCvStrip.mjs'), stripSource.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'"));
const strip = await import(pathToFileURL(path.join(temporary, 'lCvStrip.mjs')));

test('[1,2,3,4] 手算 τ₂=1/3：b₀=5/2，b₁=5/3，λ₂=5/6', () => {
  const result = strip.summarizeLCvLengths([1, 2, 3, 4]);
  assert.ok(Math.abs(result.lambda1 - 5 / 2) < 1e-12);
  assert.ok(Math.abs(result.lambda2 - 5 / 6) < 1e-12);
  assert.ok(Math.abs(result.lCv - 1 / 3) < 1e-12);
});
test('等长样本 τ₂ 为零', () => assert.equal(strip.summarizeLCvLengths([4, 4, 4, 4]).lCv, 0));
test('按最大值缩放后 τ₂ 不变', () => {
  const a = strip.summarizeLCvLengths([1, 2, 3, 4]).lCv;
  const b = strip.summarizeLCvLengths([1e300, 2e300, 3e300, 4e300]).lCv;
  assert.ok(Math.abs(a - b) < 1e-12);
});
test('有效线长少于两条时为 null 并说明原因', () => {
  const result = strip.summarizeLCvLengths([3]);
  assert.equal(result.lCv, null);
  assert.match(result.undefinedReason, /1 条/);
});
test('未知、无效、非正计数分别对账', () => {
  const result = strip.summarizeLCvLengths([2, null, undefined, NaN, Infinity, 0, -1]);
  assert.deepEqual([result.validLines, result.unknownLines, result.invalidLines, result.nonPositiveLines, result.totalLines], [1, 2, 4, 2, 7]);
  assert.equal(result.reconciles, true);
});
test('τ₂ 范围为 [0,1)，超出范围不绘制', () => {
  const bounded = stripSource.match(/function bounded\(value\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(bounded, /1e-12/);
  assert.match(bounded, /value >= 1/);
  assert.match(bounded, /return value < 0 \|\| value >= 1 \? null : value/);
});
test('默认关闭；pillY=1054u，布局和 SVG 共用同一标签', () => {
  assert.equal(strip.DEFAULT_L_CV_STRIP, 'off');
  const line = (y) => ({ points: [[0, y], [0.1, y]] });
  const lines = [line(0.1), line(0.2), line(0.3), line(0.4)];
  const bbox = [0, 0, 1, 1];
  const layout = strip.lCvStripLayout({ lCvStrip: 'on' }, lines, bbox, 360, 1100);
  assert.ok(layout);
  assert.equal(layout.pillY, 1054);
  assert.equal(layout.reconciles, true);
  assert.equal(strip.lCvStripLayout({}, lines, bbox, 360, 1100), null);
  assert.ok(strip.lCvStripSvg({ lCvStrip: 'on' }, lines, bbox, 360, 1100, '#fff').includes(layout.label));
});
test('屏幕预览、state 尾部字段与导出器接线一致', async () => {
  const screen = await readFile(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = await readFile(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /lCvStripLayout/);
  assert.match(screen, /lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.match(exporter, /lCvStripSvg\(state,/);
});

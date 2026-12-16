// Run with node scripts/mapPhotoSkewnessStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-skewness-'));
for (const name of ['lengthStrip', 'skewnessStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'skewnessStrip.mjs'));
const ON = { skewnessStrip: 'on' }; const BBOX = [0, 0, 1, 1];
const line = (x, dx = 10) => ({ kind: 'major', points: `${x},100 ${x + dx},100` });
const skewFor = (ds) => strip.skewnessStripLayout(ON, ds.map((dx, i) => line(i * 100, dx * 10)), BBOX, 360, 700);

test('默认关闭，且已知长度逐项符合总体中心矩手算', () => {
  assert.equal(strip.DEFAULT_SKEWNESS_STRIP, 'off');
  assert.equal(strip.normalizeSkewnessStrip('?'), 'off');
  assert.equal(strip.skewnessStripLayout({}, [line(0)], BBOX, 360, 700), null);
  const result = skewFor([1, 2, 3]);
  const mean = 2; const m2 = ((1 - mean) ** 2 + (2 - mean) ** 2 + (3 - mean) ** 2) / 3;
  const m3 = ((1 - mean) ** 3 + (2 - mean) ** 3 + (3 - mean) ** 3) / 3;
  assert.ok(Math.abs(result.skewness - m3 / m2 ** 1.5) < 1e-10);
  assert.ok(Math.abs(result.m2 - m2 / 9) < 1e-10); // normalized lengths are [1/3, 2/3, 1]
});
test('右偏为正，左偏为负，对称分布近零', () => {
  assert.ok(skewFor([1, 1, 4]).skewness > 0);
  assert.ok(skewFor([1, 4, 4]).skewness < 0);
  assert.ok(Math.abs(skewFor([1, 2, 3, 4, 5]).skewness) < 1e-10);
  assert.match(skewFor([1, 2, 3, 4, 5]).label, /近对称/);
});
test('全等长、单条及无可测线均为 null，绝不伪装成零', () => {
  for (const result of [skewFor([2, 2, 2]), skewFor([2]), strip.skewnessStripLayout(ON, [{ points: 'x,1 2,2' }], BBOX, 360, 700)]) {
    assert.equal(result.skewness, null);
    assert.match(result.label, /无数据\/不可定义/);
  }
});
test('未知线不作为零，披露可测、不可测与跳点数', () => {
  const result = strip.skewnessStripLayout(ON, [line(0, 10), { points: 'bad,1 3,3' }], BBOX, 360, 700);
  assert.equal(result.validLines, 1); assert.equal(result.unmeasurableLines, 1); assert.ok(result.skippedPoints >= 1);
  assert.match(result.label, /可测 1 条 · 不可测1 · 跳点\d+/);
});
test('reconciles 篡改检出，缩放长度不改变偏度', async () => {
  const normal = skewFor([1, 2, 5]); const scaled = skewFor([2, 4, 10]);
  assert.equal(normal.reconciles, true); assert.ok(Math.abs(normal.skewness - scaled.skewness) < 1e-10);
  let source = fs.readFileSync(path.join(root, 'lib/mapPhoto/skewnessStrip.js'), 'utf8').replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);', 'const summary = { ...measure(polylines, bbox, width, height, offsetY), skewness: 999 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.skewnessStripLayout(ON, [line(0, 10), line(20, 20), line(40, 50)], BBOX, 360, 700), null);
});
test('极小正偏度采用科学计数法且不归零', () => {
  assert.match(strip.skewnessStripLabel({ skewness: 1e-18, validLines: 3, unmeasurableLines: 0, skippedPoints: 0 }), /\+1\.00e-18/);
});
test('pill 紧接 CV 下一档，居中且完整位于画布', () => {
  const result = skewFor([1, 2, 3]);
  assert.equal(result.pillY, 452); assert.equal(result.reconciles, true);
  assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360 && result.pillY + result.pillH <= 700);
});
test('预览与 exporter 注册同一 SVG 实现', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/skewnessStrip'"));
  assert.ok(screen.includes('skewnessStripLayout({ skewnessStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './skewnessStrip'"));
  assert.equal((exporter.match(/\$\{skewnessStripSvg\(/g) || []).length, 1);
  assert.match(strip.skewnessStripSvg(ON, [line(0, 10), line(30, 20)], BBOX, 360, 700, '#FFF'), /线长偏度 g=/);
  assert.equal(strip.skewnessStripSvg({}, [line(0)], BBOX, 360, 700, '#FFF'), '');
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

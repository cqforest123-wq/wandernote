// Run with /usr/local/bin/node scripts/mapPhotoKurtosisStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-kurtosis-'));
for (const name of ['lengthStrip', 'kurtosisStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8').replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'kurtosisStrip.mjs'));
const ON = { kurtosisStrip: 'on' }; const BBOX = [0, 0, 1, 1];
const line = (x, dx = 10) => ({ kind: 'major', points: `${x},100 ${x + dx},100` });
const resultFor = (ds) => strip.kurtosisStripLayout(ON, ds.map((dx, i) => line(i * 100, dx * 10)), BBOX, 360, 700);

test('默认关闭，已知样本逐项复算总体 m2、m4 与超额峰度', () => {
  assert.equal(strip.DEFAULT_KURTOSIS_STRIP, 'off'); assert.equal(strip.normalizeKurtosisStrip('?'), 'off');
  assert.equal(strip.kurtosisStripLayout({}, [line(0)], BBOX, 360, 700), null);
  const result = resultFor([1, 2, 4]); const values = result.lengths.map((v) => v / Math.max(...result.lengths));
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const m2 = values.reduce((a, x) => a + (x - mean) ** 2, 0) / values.length;
  const m4 = values.reduce((a, x) => a + (x - mean) ** 4, 0) / values.length;
  assert.ok(Math.abs(result.m2 - m2) < 1e-12); assert.ok(Math.abs(result.m4 - m4) < 1e-12);
  assert.ok(Math.abs(result.kurtosis - (m4 / m2 ** 2 - 3)) < 1e-10); assert.equal(result.reconciles, true);
});
test('等长、单条、无可测均不可定义，未知线不记为零', () => {
  for (const result of [resultFor([2, 2, 2]), resultFor([2]), strip.kurtosisStripLayout(ON, [], BBOX, 360, 700), strip.kurtosisStripLayout(ON, [{ points: 'x,1 2,2' }], BBOX, 360, 700)]) {
    assert.equal(result.kurtosis, null); assert.match(result.label, /无数据\/不可定义/);
  }
  const mixed = strip.kurtosisStripLayout(ON, [line(0, 10), { points: 'bad,1 3,3' }], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 1); assert.ok(mixed.skippedPoints >= 1);
});
test('缩放 0.5 不改变峰度；篡改复算摘要时不绘制', async () => {
  const normal = resultFor([1, 2, 5]); const scaled = resultFor([0.5, 1, 2.5]);
  assert.ok(Math.abs(normal.kurtosis - scaled.kurtosis) < 1e-10);
  let source = fs.readFileSync(path.join(root, 'lib/mapPhoto/kurtosisStrip.js'), 'utf8').replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);', 'const summary = { ...measure(polylines, bbox, width, height, offsetY), m4: 999 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.kurtosisStripLayout(ON, [line(0, 10), line(20, 20), line(40, 50)], BBOX, 360, 700), null);
});
test('符号科学计数法、峰度方向词、compact 标签与 360u 药丸几何', () => {
  assert.match(strip.kurtosisStripLabel({ kurtosis: 1e-18, validLines: 3, unmeasurableLines: 0, skippedPoints: 0 }), /κ=\+1\.00e-18/);
  assert.match(strip.kurtosisStripLabel({ kurtosis: -1e7, validLines: 3, unmeasurableLines: 0, skippedPoints: 0 }), /κ=-1\.00e\+7/);
  assert.match(strip.kurtosisStripLabel({ kurtosis: 0.6 }), /尖峰/);
  assert.match(strip.kurtosisStripLabel({ kurtosis: -0.6 }), /平坦/);
  assert.match(strip.kurtosisStripLabel({ kurtosis: 0.2 }), /近正态/);
  const result = resultFor([1, 2, 3]); assert.equal(result.pillY, 474);
  assert.ok(result.pillW <= 360 && result.pillX >= 0 && result.pillX + result.pillW <= 360 && result.pillY + result.pillH <= 700);
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

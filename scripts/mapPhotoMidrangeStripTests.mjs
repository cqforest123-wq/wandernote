// Run with /usr/local/bin/node scripts/mapPhotoMidrangeStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-midrange-'));
const fixLib = (source) => source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
for (const name of ['lengthStrip', 'midrangeStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'midrangeStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { midrangeStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 900).total;
const layout = (xs, lines = xs.map(line)) => strip.midrangeStripLayout(ON, lines, BBOX, 360, 900);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('正常值逐项对账 min/max/midrange 与公式', () => {
  const lengths = [1, 3, 8].map(measured);
  const result = layout([1, 3, 8]);
  assert.ok(close(result.minKm, Math.min(...lengths)));
  assert.ok(close(result.maxKm, Math.max(...lengths)));
  assert.ok(close(result.midrangeKm, result.minKm + (result.maxKm - result.minKm) / 2));
  assert.ok(result.minKm <= result.midrangeKm && result.midrangeKm <= result.maxKm);
  assert.equal(result.reconciles, true);
});

test('无数据字段为 null，单条及全等长时三值相同', () => {
  const empty = strip.midrangeStripLayout(ON, [], BBOX, 360, 900);
  assert.equal(empty.minKm, null); assert.equal(empty.maxKm, null); assert.equal(empty.midrangeKm, null);
  assert.match(empty.label, /无数据/);
  for (const xs of [[5], [5, 5, 5]]) {
    const result = layout(xs);
    assert.equal(result.minKm, result.maxKm);
    assert.equal(result.minKm, result.midrangeKm);
  }
});

test('未知/不可测不计为零，标签披露可测、不可测和跳点', () => {
  const result = layout([], [line(12), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }]);
  assert.equal(result.validLines, 1); assert.equal(result.unmeasurableLines, 2); assert.equal(result.skippedPoints, 1);
  assert.ok(close(result.minKm, measured(12)));
  assert.match(result.label, /可测 1 条|1测/); assert.match(result.label, /不可测 2 条|2不可测/); assert.match(result.label, /跳点 1|1跳点/);
});

test('极小正长度以科学计数法显示，不被格式化为零', () => {
  const tinyLine = { kind: 'major', points: '0,180 0.000000000001,180' };
  const result = layout([], [tinyLine]);
  assert.ok(result.midrangeKm > 0);
  assert.match(result.label, /e-/);
});

test('篡改指标会被复算拦截，不绘制', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/midrangeStrip.js'), 'utf8'));
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);', 'const summary = { ...measure(polylines, bbox, width, height, offsetY), midrangeKm: 123 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.midrangeStripLayout(ON, [line(1), line(2), line(8)], BBOX, 360, 900), null);
});

test('标签、药丸几何和导出注册完整，pillY 按 22u 顺延', () => {
  const result = layout([1, 3, 8]);
  assert.equal(result.pillY, 628); assert.equal(result.reconciles, true);
  assert.match(strip.midrangeStripSvg(ON, [line(1), line(8)], BBOX, 360, 900, '#FFFFFF'), /线长中程/);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/midrangeStrip'"));
  assert.ok(screen.includes('midrangeStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('midrangeStrip: (state) => midrangeStripLayout(state,'));
  assert.ok(exporter.includes("from './midrangeStrip'"));
  assert.equal((exporter.match(/=> midrangeStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

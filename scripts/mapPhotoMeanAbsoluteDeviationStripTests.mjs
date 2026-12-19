// Run with /usr/local/bin/node scripts/mapPhotoMeanAbsoluteDeviationStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-aad-'));
const fixLib = (source) => source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
for (const name of ['lengthStrip', 'meanAbsoluteDeviationStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'meanAbsoluteDeviationStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { meanAbsoluteDeviationStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 900).total;
const layout = (lines) => strip.meanAbsoluteDeviationStripLayout(ON, lines, BBOX, 360, 900);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('已知样本手算平均与 AAD，并校验 AAD 不超过极差一半', () => {
  const lengths = [1, 3, 8].map(measured);
  const mean = lengths.reduce((sum, value) => sum + value, 0) / lengths.length;
  const aad = lengths.reduce((sum, value) => sum + Math.abs(value - mean), 0) / lengths.length;
  const result = layout([1, 3, 8].map(line));
  assert.ok(close(result.meanKm, mean));
  assert.ok(close(result.aadKm, aad));
  assert.ok(result.aadKm >= 0 && result.aadKm <= (result.maxKm - result.minKm) / 2);
  assert.equal(result.reconciles, true);
});

test('空输入和无可测线统计字段均为 null', () => {
  for (const lines of [[], [{ kind: 'major', points: '2,2' }]]) {
    const result = layout(lines);
    assert.equal(result.meanKm, null);
    assert.equal(result.aadKm, null);
    assert.equal(result.minKm, null);
    assert.equal(result.maxKm, null);
    assert.match(result.label, /无数据/);
  }
});

test('单条及全等长的 AAD 为零', () => {
  for (const lines of [[line(5)], [line(5), line(5), line(5)]]) {
    assert.equal(layout(lines).aadKm, 0);
  }
});

test('不可测线不当零计入，标签披露不可测和跳点', () => {
  const result = layout([line(12), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }]);
  assert.equal(result.validLines, 1);
  assert.equal(result.unmeasurableLines, 2);
  assert.equal(result.skippedPoints, 1);
  assert.match(result.label, /可测 1 条|1测/);
  assert.match(result.label, /不可测 2 条|2不可测/);
  assert.match(result.label, /跳点 1|1跳点/);
});

test('极小正值保持非零并以科学计数显示', () => {
  const result = layout([
    { kind: 'major', points: '0,180 0.000000000001,180' },
    { kind: 'major', points: '0,180 0.000000000002,180' },
  ]);
  assert.ok(result.aadKm > 0);
  assert.match(result.label, /e-/);
});

test('篡改的 AAD 会被逐项复算拦截', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/meanAbsoluteDeviationStrip.js'), 'utf8'));
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);', 'const summary = { ...measure(polylines, bbox, width, height, offsetY), aadKm: 123 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.meanAbsoluteDeviationStripLayout(ON, [line(1), line(2), line(8)], BBOX, 360, 900), null);
});

test('标签几何、650u 节距与预览导出注册一致', () => {
  const result = layout([line(1), line(3), line(8)]);
  assert.equal(result.pillY, 650);
  assert.equal(result.reconciles, true);
  assert.match(strip.meanAbsoluteDeviationStripSvg(ON, [line(1), line(8)], BBOX, 360, 900, '#FFFFFF'), /线长平均绝对偏差/);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/meanAbsoluteDeviationStrip'"));
  assert.ok(screen.includes('meanAbsoluteDeviationStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('meanAbsoluteDeviationStrip: (state) => meanAbsoluteDeviationStripLayout(state,'));
  assert.ok(exporter.includes("from './meanAbsoluteDeviationStrip'"));
  assert.equal((exporter.match(/=> meanAbsoluteDeviationStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

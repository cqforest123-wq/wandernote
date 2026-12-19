// Run with /usr/local/bin/node scripts/mapPhotoWinsorizedMeanStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-winsorized-'));
for (const name of ['lengthStrip', 'winsorizedMeanStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'winsorizedMeanStrip.mjs'));
const ON = { winsorizedMeanStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (dx) => ({ kind: 'major', points: `0,100 ${dx},100` });
const resultFor = (values) => strip.winsorizedMeanStripLayout(
  ON, values.map(line), BBOX, 360, 700,
);
const measureValues = (values) => values.map((value) =>
  lengthStrip.measureLineLengths([line(value)], BBOX, 360, 700).total);
const close = (actual, expected) => Math.abs(actual - expected) <= Math.max(Math.abs(expected) * 1e-12, Number.MIN_VALUE);

test('默认关闭；12 条线按每端 k=1 钳制后保留全部条数取平均', () => {
  assert.equal(strip.DEFAULT_WINSORIZED_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeWinsorizedMeanStrip('?'), 'off');
  assert.equal(strip.winsorizedMeanStripLayout({}, [line(1)], BBOX, 360, 700), null);

  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 200];
  const measured = measureValues(values).sort((a, b) => a - b);
  // 按真实反投影长度手算：a0→a1、a11→a10，其他十条保留原值。
  const expectedMean = (2 * measured[1]
    + measured.slice(2, 10).reduce((sum, value) => sum + value, 0)
    + 2 * measured[10]) / 12;
  const result = resultFor(values);
  assert.equal(result.validLines, 12);
  assert.equal(result.k, 1);
  assert.equal(result.clampedLines, 2);
  assert.ok(close(result.lowerBoundKm, measured[1]));
  assert.ok(close(result.upperBoundKm, measured[10]));
  assert.ok(close(result.winsorizedMeanKm, expectedMean));
  assert.ok(result.minKm <= result.winsorizedMeanKm && result.winsorizedMeanKm <= result.maxKm);
  assert.equal(result.reconciles, true);
});

test('小样本 k=0 等于算术平均；等长与单条保持原长度', () => {
  const small = resultFor([2, 5, 9]);
  const smallMeasured = measureValues([2, 5, 9]);
  assert.equal(small.k, 0);
  assert.ok(close(small.winsorizedMeanKm, smallMeasured.reduce((sum, value) => sum + value, 0) / 3));
  const equal = resultFor([7, 7, 7, 7]);
  assert.equal(equal.winsorizedMeanKm, lengthStrip.measureLineLengths([line(7)], BBOX, 360, 700).total);
  assert.equal(equal.lowerBoundKm, equal.upperBoundKm);
  const single = resultFor([11]);
  assert.equal(single.k, 0);
  assert.equal(single.winsorizedMeanKm, lengthStrip.measureLineLengths([line(11)], BBOX, 360, 700).total);
});

test('无可测线为 null；未知线不计零且披露不可测和跳点', () => {
  const empty = strip.winsorizedMeanStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.winsorizedMeanKm, null);
  assert.equal(empty.minKm, null);
  assert.equal(empty.maxKm, null);
  assert.match(empty.label, /无数据/);
  const mixed = strip.winsorizedMeanStripLayout(ON,
    [line(8), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }],
    BBOX, 360, 700);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 2);
  assert.ok(close(mixed.winsorizedMeanKm, lengthStrip.measureLineLengths([line(8)], BBOX, 360, 700).total));
  assert.match(mixed.label, /不可测2/);
  assert.match(mixed.label, /跳点1/);
});

test('极小正长度不归零并以科学计数法显示', () => {
  const tiny = strip.winsorizedMeanStripLayout(ON, [line(1e-18)], BBOX, 360, 700);
  assert.ok(tiny.winsorizedMeanKm > 0);
  assert.match(tiny.label, /e-/);
});

test('篡改钳制边界会被复算发现并停止绘制', async () => {
  let source = fs.readFileSync(path.join(root, 'lib/mapPhoto/winsorizedMeanStrip.js'), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  source = source.replace(
    'const summary = measure(polylines, bbox, width, height, offsetY);',
    'const summary = { ...measure(polylines, bbox, width, height, offsetY), k: 99 };',
  );
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.winsorizedMeanStripLayout(ON, [line(1), line(2)], BBOX, 360, 700), null);
});

test('标签披露钳制数和各类计数；pillY、居中和边界几何正确', () => {
  const result = resultFor([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 200]);
  assert.match(result.label, /Winsorized平均/);
  assert.match(result.label, /钳制2/);
  assert.match(result.label, /可测12/);
  assert.match(strip.winsorizedMeanStripLabel({ winsorizedMeanKm: 1e-18, validLines: 1,
    unmeasurableLines: 0, skippedPoints: 0, clampedLines: 0 }), /1\.0e-18/);
  assert.equal(result.pillY, 518);
  assert.equal(result.reconciles, true);
  assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360);
  assert.ok(result.pillY + result.pillH <= 700);
});

test('预览、导出 state 与 SVG 共用 Winsorized 模块', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/winsorizedMeanStrip'"));
  assert.ok(screen.includes('winsorizedMeanStripLayout({ winsorizedMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './winsorizedMeanStrip'"));
  assert.equal((exporter.match(/\$\{winsorizedMeanStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

// 地图照片线长标准差条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoStddevStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-stddev-strip-'));
for (const name of ['lengthStrip', 'stddevStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const { STDDEV_STRIP_OPTIONS, DEFAULT_STDDEV_STRIP, normalizeStddevStrip,
  stddevStripSummary, stddevStripLabel, stddevLabelFits, stddevStripLayout, stddevStripSvg } = await import(path.join(tmp, 'stddevStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { stddevStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (end) => ({ kind: 'major', points: `0,100 ${end},100` });

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(STDDEV_STRIP_OPTIONS.map(({ id }) => id), ['off', 'on']);
  assert.equal(DEFAULT_STDDEV_STRIP, 'off');
  assert.equal(normalizeStddevStrip('?'), 'off');
  assert.match(stddevStripSummary({}), /隐藏线长标准差/);
  assert.match(stddevStripSummary(ON), /显示线长标准差/);
  assert.equal(stddevStripLayout({}, [line(180)], BBOX, 360, 300), null);
});

test('手工可算集合的总体均值、方差、标准差与 CV 对账', () => {
  const lines = [line(36), line(72), line(108), line(144)];
  const lengths = lines.map((item) => measureLineLengths([item], BBOX, 360, 300).total);
  const mean = lengths.reduce((sum, value) => sum + value, 0) / lengths.length;
  const variance = lengths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / lengths.length;
  const layout = stddevStripLayout(ON, lines, BBOX, 360, 300);
  assert.ok(layout);
  assert.ok(Math.abs(layout.meanKm - mean) < 1e-12);
  assert.ok(Math.abs(layout.varianceKm2 - variance) < 1e-12);
  assert.ok(Math.abs(layout.stddevKm - Math.sqrt(variance)) < 1e-12);
  assert.ok(Math.abs(layout.cv - Math.sqrt(variance) / mean) < 1e-12);
  assert.ok(Math.abs(layout.stddevKm ** 2 - layout.varianceKm2) < 1e-12);
  assert.equal(layout.validLines, 4);
});

test('单条与全等长时总体标准差和 CV 显示为零', () => {
  const single = stddevStripLayout(ON, [line(90)], BBOX, 360, 300);
  assert.ok(single);
  assert.equal(single.stddevKm, 0);
  assert.equal(single.cv, 0);
  assert.match(single.label, /σ≈0 km · CV 0% · 1 条/);
  const equal = stddevStripLayout(ON, [line(90), line(90), line(90)], BBOX, 360, 300);
  assert.ok(equal);
  assert.equal(equal.stddevKm, 0);
  assert.match(equal.label, /σ≈0 km · CV 0% · 3 条/);
});

test('坏点与不可测线披露且不把未知计为零', () => {
  const layout = stddevStripLayout(ON, [
    { kind: 'major', points: '0,100 nope 180,100 360,100' },
    { kind: 'minor', points: '20,20' },
    line(72),
  ], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.skippedPoints, 1);
  assert.equal(layout.unmeasurableLines, 1);
  assert.equal(layout.validLines, 2);
  assert.ok(layout.minKm > 0);
});

test('reconciles、药丸居中、pillY 与边界逐项对账', () => {
  const layout = stddevStripLayout(ON, [line(36), line(72), line(108), line(144)], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.minKm <= layout.meanKm && layout.meanKm <= layout.maxKm);
  assert.ok(layout.stddevKm >= 0);
  assert.equal(layout.pillX * 2 + layout.pillW, 360);
  assert.equal(layout.pillY, 184);
  assert.ok(layout.pillX >= 0 && layout.pillY >= 0);
  assert.ok(layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 300);
});

test('坏 bbox、小画布、过长标签和无可测线均不画', () => {
  assert.equal(stddevStripLayout(ON, [line(100)], [0, 0, 0, 1], 360, 300), null);
  assert.equal(stddevStripLayout(ON, [line(100)], BBOX, 299, 300), null);
  assert.equal(stddevStripLayout(ON, [line(100)], BBOX, 360, 139), null);
  assert.equal(stddevStripLayout(ON, [{ points: '20,20' }], BBOX, 360, 300), null);
  assert.equal(stddevLabelFits(`线长标准差 σ≈1 km · CV 2% · ${'9'.repeat(80)} 条`, 300, 8.33, 300 / 360), false);
});

test('标签分档、极小 CV 不归零，SVG 标签仅出现一次；预览与导出同源', () => {
  assert.match(stddevStripLabel(1e-18, 1e-9, 2), /σ≈1\.0e-18 km · CV 1\.0e-7% · 2 条/);
  assert.match(stddevStripLabel(0, 0, 1), /σ≈0 km · CV 0% · 1 条/);
  const lines = [line(36), line(72), line(108)];
  assert.equal(stddevStripSvg({}, lines, BBOX, 360, 300, '#FFFFFF'), '');
  const svg = stddevStripSvg(ON, lines, BBOX, 360, 300, '#FFFFFF');
  assert.match(svg, /线长标准差 σ≈.* km · CV .*% · .* 条/);
  assert.equal((svg.match(/线长标准差 σ≈/g) || []).length, 1);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/stddevStrip'"));
  assert.ok(screen.includes('stddevStripLayout({ stddevStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{stddevStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('quartileStripSvg(state') < exporter.indexOf('stddevStripSvg(state'));
});

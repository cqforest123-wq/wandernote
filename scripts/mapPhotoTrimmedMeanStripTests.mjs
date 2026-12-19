// 线长 10% 截尾平均条逻辑与预览/导出同源守卫。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-trimmed-mean-test-'));
for (const name of ['lengthStrip', 'trimmedMeanStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const strip = await import(path.join(tmp, 'trimmedMeanStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const line = (width, points = `0,180 ${width},180`) => ({ points });
const state = { trimmedMeanStrip: 'on' };
const close = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-20) * 1e-9, `${a} ≈ ${b}`);

test('默认关闭、未知回落与摘要', () => {
  assert.deepEqual(strip.TRIMMED_MEAN_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(strip.DEFAULT_TRIMMED_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeTrimmedMeanStrip('surprise'), 'off');
  assert.match(strip.trimmedMeanStripSummary({}), /隐藏/);
  assert.match(strip.trimmedMeanStripSummary(state), /显示/);
  assert.equal(strip.trimmedMeanStripLayout({}, [line(20)], BBOX, 360, 400), null);
});

test('n<10 不截尾，按手算普通算术平均', () => {
  const lines = [line(20), line(70), line(110), line(180)];
  const sorted = lines.map((item) => measureLineLengths([item], BBOX, 360, 400).total).sort((a, b) => a - b);
  const expected = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const layout = strip.trimmedMeanStripLayout(state, lines, BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.trimmedMeanKm, expected);
  assert.equal(layout.trimmedEachSide, 0); assert.equal(layout.trimmedLines, 0); assert.equal(layout.retainedLines, 4);
  assert.equal(layout.pillY, 306);
  assert.match(layout.label, /可测4 · 截尾0 · 保留4/);
});

test('n>=10 每端截 floor(0.1*n)，保留段均值手算对账', () => {
  const lines = Array.from({ length: 10 }, (_, index) => line((index + 1) * 20));
  const sorted = lines.map((item) => measureLineLengths([item], BBOX, 360, 400).total).sort((a, b) => a - b);
  const expected = sorted.slice(1, 9).reduce((sum, value) => sum + value, 0) / 8;
  const layout = strip.trimmedMeanStripLayout(state, lines, BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.trimmedMeanKm, expected);
  assert.equal(layout.trimmedEachSide, 1); assert.equal(layout.trimmedLines, 2); assert.equal(layout.retainedLines, 8);
  assert.ok(layout.minKm <= layout.trimmedMeanKm && layout.trimmedMeanKm <= layout.maxKm);
  assert.match(layout.label, /可测10 · 截尾2 · 保留8/);
});

test('单条、等长、空线与无可测线', () => {
  const one = strip.trimmedMeanStripLayout(state, [line(55)], BBOX, 360, 400);
  assert.ok(one && one.trimmedMeanKm > 0 && one.trimmedLines === 0);
  const equal = strip.trimmedMeanStripLayout(state, [line(55), line(55), line(55)], BBOX, 360, 400);
  assert.ok(equal && equal.trimmedLines === 0);
  close(equal.trimmedMeanKm, measureLineLengths([line(55)], BBOX, 360, 400).total);
  const empty = strip.trimmedMeanStripLayout(state, [], BBOX, 360, 400);
  assert.ok(empty && empty.trimmedMeanKm === null && empty.minKm === null && empty.maxKm === null);
  assert.match(empty.label, /无数据 · 可测0 · 截尾0 · 保留0/);
});

test('不可测线不计为零并单独披露 skippedPoints', () => {
  const mixed = strip.trimmedMeanStripLayout(state, [line(50), { points: 'x,1 2,2' }, { points: '4,4' }, { points: '0,180 bad 100,180' }], BBOX, 360, 400);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 3); assert.equal(mixed.skippedPoints, 2);
  assert.ok(mixed.trimmedMeanKm > 0);
  assert.match(mixed.label, /可测1 · 截尾0 · 保留1 · 不可测3/);
});

test('极小正数格式不会舍入显示成零', () => {
  assert.match(strip.trimmedMeanStripLabel(1e-18, 2), /1\.0e-18 km/);
});

test('无效 bbox、小画布、药丸超画布或标签放不下不绘制', () => {
  assert.equal(strip.trimmedMeanStripLayout(state, [line(100)], [0, 0, 0, 1], 360, 400), null);
  assert.equal(strip.trimmedMeanStripLayout(state, [line(100)], BBOX, 299, 400), null);
  assert.equal(strip.trimmedMeanStripLayout(state, [line(100)], BBOX, 360, 139), null);
  assert.equal(strip.trimmedMeanStripLayout(state, [line(100)], BBOX, 360, 296), null);
  assert.equal(strip.trimmedMeanLabelFits('线长10%截尾平均 ≈123456 km · 可测123456 · 截尾12345 · 保留123456 · 不可测123456', 300, 8.33, 300 / 360), false);
});

test('SVG、screen 接线、导出 state 与 exporter 顺序', () => {
  const svg = strip.trimmedMeanStripSvg(state, [line(20), line(70)], BBOX, 360, 400, '#FFFFFF');
  assert.match(svg, /fill="#000000"/); assert.match(svg, /线长10%截尾平均/);
  assert.equal(strip.trimmedMeanStripSvg({}, [line(20)], BBOX, 360, 400, '#FFFFFF'), '');
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/trimmedMeanStrip'"));
  assert.ok(screen.includes('trimmedMeanStripLayout({ trimmedMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{trimmedMeanStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('madStripSvg(state') < exporter.indexOf('trimmedMeanStripSvg(state'));
  assert.ok(exporter.includes("from './trimmedMeanStrip'"));
});

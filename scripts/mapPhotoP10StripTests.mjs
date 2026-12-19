// 地图照片线长 P10 条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoP10StripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-p10-test-'));
for (const name of ['lengthStrip', 'p10Strip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const p10 = await import(path.join(tmp, 'p10Strip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const line = (width, points = `0,180 ${width},180`) => ({ points });
const state = { p10Strip: 'on' };
const close = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-20) * 1e-9, `${a} ≈ ${b}`);

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(p10.P10_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(p10.DEFAULT_P10_STRIP, 'off');
  assert.equal(p10.normalizeP10Strip('surprise'), 'off');
  assert.match(p10.p10StripSummary({}), /隐藏/);
  assert.match(p10.p10StripSummary(state), /显示/);
  assert.equal(p10.p10StripLayout({}, [line(20)], BBOX, 360, 400), null);
});

test('type-7 非整位插值与逐条反投影测量对账', () => {
  const values = [20, 70, 110, 180].map((n) => measureLineLengths([line(n)], BBOX, 360, 400).total);
  const sorted = [...values].sort((a, b) => a - b);
  const expected = sorted[0] + (sorted[1] - sorted[0]) * 0.3;
  const layout = p10.p10StripLayout(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.p10Km, expected); // type-7 position 0.3, non-integer interpolation
  close(layout.minKm, sorted[0]); close(layout.maxKm, sorted[3]);
  close(layout.medianKm, (sorted[1] + sorted[2]) / 2);
  assert.equal(layout.validLines, 4);
  assert.equal(layout.pillY, 248);
});

test('reconciles 校验 P10 位于最短线和中位数之间', () => {
  const layout = p10.p10StripLayout(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.minKm <= layout.p10Km);
  assert.ok(layout.p10Km <= layout.medianKm);
  assert.ok(layout.medianKm <= layout.maxKm);
});

test('单条与全等长时 P10 等于该长度', () => {
  const single = p10.p10StripLayout(state, [line(55)], BBOX, 360, 400);
  close(single.p10Km, single.minKm); close(single.p10Km, single.medianKm); close(single.p10Km, single.maxKm);
  const equal = p10.p10StripLayout(state, [line(55), line(55), line(55)], BBOX, 360, 400);
  close(equal.p10Km, equal.minKm); close(equal.p10Km, equal.medianKm); close(equal.p10Km, equal.maxKm);
});

test('未知或不可测长度不计为零并披露计数', () => {
  const mixed = p10.p10StripLayout(state, [line(50), { points: 'x,1 2,2' }, { points: '4,4' }, { points: '0,180 bad 100,180' }], BBOX, 360, 400);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 3);
  assert.equal(mixed.skippedPoints, 2);
  assert.match(mixed.label, /不可测 3 条/);
  assert.ok(mixed.p10Km > 0, 'unknown and unmeasurable lines are excluded, not zero-valued');
});

test('极小正值标签不显示为零', () => {
  assert.match(p10.p10StripLabel(1e-18, 2), /1\.0e-18 km · 可测 2 条/);
});

test('坏 bbox、小画布、短画布与无可测线处理', () => {
  assert.equal(p10.p10StripLayout(state, [line(100)], [0, 0, 0, 1], 360, 400), null);
  assert.equal(p10.p10StripLayout(state, [line(100)], BBOX, 299, 400), null);
  assert.equal(p10.p10StripLayout(state, [line(100)], BBOX, 360, 139), null);
  assert.equal(p10.p10StripLayout(state, [line(100)], BBOX, 360, 238), null, 'pill exceeding height is not clipped');
  const noData = p10.p10StripLayout(state, [{ points: '0,0 0,0' }], BBOX, 360, 400);
  assert.equal(noData.validLines, 0);
  assert.equal(noData.p10Km, null);
  assert.equal(noData.unmeasurableLines, 1);
  assert.match(noData.label, /无数据/);
  assert.match(p10.p10StripSvg(state, [{ points: '0,0 0,0' }], BBOX, 360, 400, '#FFFFFF'), /线长P10 无数据 · 可测 0 条 · 不可测 1 条/);
  assert.equal(p10.p10LabelFits('线长P10 ≈12345678901234567890 km · 12345678901234567890 条', 300, 10, 300 / 360), false, 'overlong label does not fit');
});

test('SVG 对比底色、标签与默认关闭', () => {
  const svg = p10.p10StripSvg(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400, '#FFFFFF');
  assert.match(svg, /fill="#000000"/);
  assert.match(svg, /线长P10 ≈.* km · 可测 4 条/);
  assert.equal(p10.p10StripSvg({}, [line(20)], BBOX, 360, 400, '#FFFFFF'), '');
});

test('预览与导出同源守卫', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/p10Strip'"));
  assert.ok(screen.includes('p10StripLayout({ p10Strip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{p10StripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('rangeStripSvg(state') < exporter.indexOf('p10StripSvg(state'));
});

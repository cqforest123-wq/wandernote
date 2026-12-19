// 地图照片线长 P90 条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoP90StripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-p90-test-'));
for (const name of ['lengthStrip', 'p90Strip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const p90 = await import(path.join(tmp, 'p90Strip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const line = (width, points = `0,180 ${width},180`) => ({ points });
const state = { p90Strip: 'on' };
const close = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-20) * 1e-9, `${a} ≈ ${b}`);

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(p90.P90_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(p90.DEFAULT_P90_STRIP, 'off');
  assert.equal(p90.normalizeP90Strip('surprise'), 'off');
  assert.match(p90.p90StripSummary({}), /隐藏/);
  assert.match(p90.p90StripSummary(state), /显示/);
  assert.equal(p90.p90StripLayout({}, [line(20)], BBOX, 360, 400), null);
});

test('type-7 非整位插值与逐条反投影测量对账', () => {
  const values = [20, 70, 110, 180].map((n) => measureLineLengths([line(n)], BBOX, 360, 400).total);
  const sorted = [...values].sort((a, b) => a - b);
  const expected = sorted[2] + (sorted[3] - sorted[2]) * 0.7;
  const layout = p90.p90StripLayout(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.p90Km, expected); // type-7 position 2.7, non-integer interpolation
  close(layout.minKm, sorted[0]); close(layout.maxKm, sorted[3]);
  close(layout.medianKm, (sorted[1] + sorted[2]) / 2);
  assert.equal(layout.validLines, 4);
  assert.equal(layout.pillY, 228);
});

test('单条与全等长时 P90 等于该长度', () => {
  const single = p90.p90StripLayout(state, [line(55)], BBOX, 360, 400);
  close(single.p90Km, single.minKm); close(single.p90Km, single.medianKm); close(single.p90Km, single.maxKm);
  const equal = p90.p90StripLayout(state, [line(55), line(55), line(55)], BBOX, 360, 400);
  close(equal.p90Km, equal.minKm); close(equal.p90Km, equal.medianKm); close(equal.p90Km, equal.maxKm);
});

test('未知或不可测长度不计为零并披露计数', () => {
  const mixed = p90.p90StripLayout(state, [line(50), { points: 'x,1 2,2' }, { points: '4,4' }, { points: '0,180 bad 100,180' }], BBOX, 360, 400);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 3);
  assert.equal(mixed.skippedPoints, 2);
  assert.ok(mixed.p90Km > 0, 'unknown and unmeasurable lines are excluded, not zero-valued');
});

test('极小正值标签不显示为零', () => {
  assert.match(p90.p90StripLabel(1e-18, 2), /1\.0e-18 km · 2 条/);
});

test('坏 bbox、小画布、短画布与无可测线均不画', () => {
  assert.equal(p90.p90StripLayout(state, [line(100)], [0, 0, 0, 1], 360, 400), null);
  assert.equal(p90.p90StripLayout(state, [line(100)], BBOX, 299, 400), null);
  assert.equal(p90.p90StripLayout(state, [line(100)], BBOX, 360, 139), null);
  assert.equal(p90.p90StripLayout(state, [line(100)], BBOX, 360, 238), null, 'pill exceeding height is not clipped');
  assert.equal(p90.p90StripLayout(state, [{ points: '0,0 0,0' }], BBOX, 360, 400), null);
  assert.equal(p90.p90LabelFits('线长P90 ≈12345678901234567890 km · 12345678901234567890 条', 300, 10, 300 / 360), false, 'overlong label does not fit');
});

test('SVG 对比底色、标签与默认关闭', () => {
  const svg = p90.p90StripSvg(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400, '#FFFFFF');
  assert.match(svg, /fill="#000000"/);
  assert.match(svg, /线长P90 ≈.* km · 4 条/);
  assert.equal(p90.p90StripSvg({}, [line(20)], BBOX, 360, 400, '#FFFFFF'), '');
});

test('预览与导出同源守卫', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/p90Strip'"));
  assert.ok(screen.includes('p90StripLayout({ p90Strip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{p90StripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('rangeStripSvg(state') < exporter.indexOf('p90StripSvg(state'));
});

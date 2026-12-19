// 地图照片线长 MAD 逻辑与预览/导出同源守卫。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-mad-test-'));
for (const name of ['lengthStrip', 'madStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const mad = await import(path.join(tmp, 'madStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const line = (width, points = `0,180 ${width},180`) => ({ points });
const state = { madStrip: 'on' };
const close = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-20) * 1e-9, `${a} ≈ ${b}`);

test('选项默认关闭、未知回落与摘要', () => {
  assert.deepEqual(mad.MAD_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(mad.DEFAULT_MAD_STRIP, 'off');
  assert.equal(mad.normalizeMadStrip('surprise'), 'off');
  assert.match(mad.madStripSummary({}), /隐藏/);
  assert.match(mad.madStripSummary(state), /显示/);
  assert.equal(mad.madStripLayout({}, [line(20)], BBOX, 360, 400), null);
});

test('手算 type-7 median 与绝对偏差中位数对账', () => {
  const lines = [line(20), line(70), line(110), line(180)];
  const sorted = lines.map((item) => measureLineLengths([item], BBOX, 360, 400).total).sort((a, b) => a - b);
  const expected = (values) => { const pos = 0.5 * (values.length - 1); const lo = Math.floor(pos); return values[lo] + (values[Math.ceil(pos)] - values[lo]) * (pos - lo); };
  const median = expected(sorted);
  const deviations = sorted.map((value) => Math.abs(value - median)).sort((a, b) => a - b);
  const layout = mad.madStripLayout(state, lines, BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.medianKm, median); close(layout.madKm, expected(deviations));
  assert.equal(layout.minKm, sorted[0]); assert.equal(layout.maxKm, sorted.at(-1));
  assert.ok(layout.minKm <= layout.medianKm && layout.medianKm <= layout.maxKm && layout.madKm >= 0);
  assert.equal(layout.pillY, 288);
  assert.match(layout.label, /≈.* km · 可测 4 条/);
  assert.ok(Math.abs(layout.pillX * 2 + layout.pillW - 360) < 0.02);
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 400);
});

test('单条与全等长 MAD=0 正常显示', () => {
  for (const lines of [[line(55)], [line(55), line(55), line(55)]]) {
    const layout = mad.madStripLayout(state, lines, BBOX, 360, 400);
    assert.ok(layout && layout.madKm === 0);
    assert.match(layout.label, /≈0 km/);
  }
});

test('无数据统计为 null；未知或不可测长度不计零并披露', () => {
  const empty = mad.madStripLayout(state, [{ points: '0,0 0,0' }], BBOX, 360, 400);
  assert.ok(empty && empty.medianKm === null && empty.madKm === null && empty.minKm === null && empty.maxKm === null);
  assert.match(empty.label, /无数据 · 可测 0 条 · 不可测 1 条/);
  const mixed = mad.madStripLayout(state, [line(50), { points: 'x,1 2,2' }, { points: '4,4' }, { points: '0,180 bad 100,180' }], BBOX, 360, 400);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 3); assert.equal(mixed.skippedPoints, 2);
  assert.equal(mixed.madKm, 0); assert.match(mixed.label, /可测 1 条 · 不可测 3 条/);
});

test('极小正值标签不会显示为零', () => {
  assert.match(mad.madStripLabel(1e-18, 2), /1\.0e-18 km · 可测 2 条/);
});

test('坏 bbox、小画布与标签放不下时整条不绘制', () => {
  assert.equal(mad.madStripLayout(state, [line(100)], [0, 0, 0, 1], 360, 400), null);
  assert.equal(mad.madStripLayout(state, [line(100)], BBOX, 299, 400), null);
  assert.equal(mad.madStripLayout(state, [line(100)], BBOX, 360, 139), null);
  assert.equal(mad.madStripLayout(state, [line(100)], BBOX, 360, 278), null);
});

test('pillY 随等比缩放，SVG 同源、顺序与源码守卫', () => {
  const layout = mad.madStripLayout(state, [line(20), line(70)], BBOX, 720, 800);
  assert.ok(layout); assert.equal(layout.pillY, 576);
  const svg = mad.madStripSvg(state, [line(20), line(70)], BBOX, 360, 400, '#FFFFFF');
  assert.match(svg, /fill="#000000"/); assert.match(svg, /线长MAD/);
  assert.equal(mad.madStripSvg({}, [line(20)], BBOX, 360, 400, '#FFFFFF'), '');
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/madStrip'"));
  assert.ok(screen.includes('madStripLayout({ madStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{madStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('iqrStripSvg(state') < exporter.indexOf('madStripSvg(state'));
  assert.ok(exporter.includes("from './madStrip'"));
});

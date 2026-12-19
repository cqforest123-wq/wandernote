// 地图照片线长 IQR 逻辑与预览/导出同源守卫。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-iqr-test-'));
for (const name of ['lengthStrip', 'iqrStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const iqr = await import(path.join(tmp, 'iqrStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const line = (width, points = `0,180 ${width},180`) => ({ points });
const state = { iqrStrip: 'on' };
const close = (a, b) => assert.ok(Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-20) * 1e-9, `${a} ≈ ${b}`);

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(iqr.IQR_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(iqr.DEFAULT_IQR_STRIP, 'off');
  assert.equal(iqr.normalizeIqrStrip('surprise'), 'off');
  assert.match(iqr.iqrStripSummary({}), /隐藏/);
  assert.match(iqr.iqrStripSummary(state), /显示/);
  assert.equal(iqr.iqrStripLayout({}, [line(20)], BBOX, 360, 400), null);
});

test('type-7 非整位插值与逐条反投影测量对账', () => {
  const lines = [line(20), line(70), line(110), line(180)];
  const sorted = lines.map((item) => measureLineLengths([item], BBOX, 360, 400).total).sort((a, b) => a - b);
  const expected = (p) => { const pos = p * (sorted.length - 1); const lo = Math.floor(pos); return sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo); };
  const layout = iqr.iqrStripLayout(state, lines, BBOX, 360, 400);
  assert.ok(layout && layout.reconciles);
  close(layout.q1Km, expected(0.25)); close(layout.medianKm, expected(0.5)); close(layout.q3Km, expected(0.75));
  close(layout.iqrKm, layout.q3Km - layout.q1Km);
  assert.ok(layout.q1Km <= layout.medianKm && layout.medianKm <= layout.q3Km);
  assert.ok(layout.minKm <= layout.q1Km && layout.q3Km <= layout.maxKm);
  assert.equal(layout.pillY, 268);
  assert.match(layout.label, /≈.* km · 可测 4 条/);
  assert.ok(Math.abs(layout.pillX * 2 + layout.pillW - 360) < 0.02);
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 400);
});

test('单条与全等长 IQR=0 正常显示', () => {
  for (const lines of [[line(55)], [line(55), line(55), line(55)]]) {
    const layout = iqr.iqrStripLayout(state, lines, BBOX, 360, 400);
    assert.ok(layout && layout.iqrKm === 0);
    assert.match(layout.label, /≈0 km/);
  }
});

test('未知或不可测长度不计为零并披露', () => {
  const mixed = iqr.iqrStripLayout(state, [line(50), { points: 'x,1 2,2' }, { points: '4,4' }, { points: '0,180 bad 100,180' }], BBOX, 360, 400);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 3); assert.equal(mixed.skippedPoints, 2);
  assert.equal(mixed.iqrKm, 0); assert.match(mixed.label, /可测 1 条 · 不可测 3 条/);
});

test('极小正值标签不会显示为零', () => {
  assert.match(iqr.iqrStripLabel(1e-18, 2), /1\.0e-18 km · 可测 2 条/);
});

test('坏 bbox、小画布、短画布与药丸超高不绘制；无可测线保留无数据条', () => {
  assert.equal(iqr.iqrStripLayout(state, [line(100)], [0, 0, 0, 1], 360, 400), null);
  assert.equal(iqr.iqrStripLayout(state, [line(100)], BBOX, 299, 400), null);
  assert.equal(iqr.iqrStripLayout(state, [line(100)], BBOX, 360, 139), null);
  assert.equal(iqr.iqrStripLayout(state, [line(100)], BBOX, 360, 258), null);
  const empty = iqr.iqrStripLayout(state, [{ points: '0,0 0,0' }], BBOX, 360, 400);
  assert.ok(empty && empty.q1Km === null && empty.medianKm === null && empty.q3Km === null && empty.iqrKm === null);
  assert.match(empty.label, /线长IQR 无数据 · 可测 0 条 · 不可测 1 条/);
});

test('SVG 底色随文字反选，默认隐藏', () => {
  const svg = iqr.iqrStripSvg(state, [line(20), line(70), line(110), line(180)], BBOX, 360, 400, '#FFFFFF');
  assert.match(svg, /fill="#000000"/); assert.match(svg, /线长IQR/);
  assert.equal(iqr.iqrStripSvg({}, [line(20)], BBOX, 360, 400, '#FFFFFF'), '');
});

test('预览与导出同源、状态顺序及 exporter 只拼接一次且位于 P10 后', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/iqrStrip'"));
  assert.ok(screen.includes('iqrStripLayout({ iqrStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{iqrStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('p10StripSvg(state') < exporter.indexOf('iqrStripSvg(state'));
  assert.ok(exporter.includes("from './iqrStrip'"));
});

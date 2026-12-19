import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-geomean-'));
function copyAsMjs(source, name, transform = (value) => value.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")) {
  let value = fs.readFileSync(source, 'utf8');
  if (transform) value = transform(value);
  fs.writeFileSync(path.join(temporary, name), value);
}
copyAsMjs(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'lengthStrip.mjs', null);
copyAsMjs(path.join(root, 'lib/mapPhoto/geometricMeanStrip.js'), 'geometricMeanStrip.mjs');
const strip = await import(path.join(temporary, 'geometricMeanStrip.mjs'));
const bbox = [0, 0, 1, 1];
const state = { geometricMeanStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `${x},180 ${x + 10},180` });

test('默认关闭且可规范化开关摘要', () => {
  assert.equal(strip.DEFAULT_GEOMETRIC_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeGeometricMeanStrip('invalid'), 'off');
  assert.match(strip.geometricMeanStripSummary({}), /隐藏/);
  assert.match(strip.geometricMeanStripSummary(state), /显示/);
  assert.equal(strip.geometricMeanStripLayout({}, [line(0)], bbox, 360, 500), null);
});

test('几何平均按 exp(平均 ln 长度) 逐项复算且位于最小最大之间', () => {
  const layout = strip.geometricMeanStripLayout(state, [line(0), line(20), line(40)], bbox, 360, 500);
  const expected = Math.exp(layout.lengths.reduce((sum, value) => sum + Math.log(value), 0) / layout.lengths.length);
  assert.ok(Math.abs(layout.geometricMeanKm - expected) <= Math.max(1e-12, expected * 1e-12));
  assert.ok(layout.minKm <= layout.geometricMeanKm && layout.geometricMeanKm <= layout.maxKm);
  assert.equal(layout.reconciles, true);
});

test('单条及相同长度保持原值', () => {
  const one = strip.geometricMeanStripLayout(state, [line(10)], bbox, 360, 500);
  assert.equal(one.geometricMeanKm, one.lengths[0]);
  const same = strip.geometricMeanStripLayout(state, [line(10), line(10)], bbox, 360, 500);
  assert.equal(same.geometricMeanKm, same.lengths[0]);
});

test('零长和不可测线不计为零并披露条数', () => {
  const result = strip.geometricMeanStripLayout(state, [{ points: '5,180 5,180' }, { points: '4,4 4,4' }, { points: 'x,1 2,2' }, line(20)], bbox, 360, 500);
  assert.equal(result.validLines, 1);
  assert.equal(result.unmeasurableLines, 3);
  assert.match(result.label, /可测 1 条/);
  assert.match(result.label, /不可测3/);
});

test('无可测线显示无数据且数值为 null', () => {
  const result = strip.geometricMeanStripLayout(state, [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }], bbox, 360, 500);
  assert.equal(result.geometricMeanKm, null);
  assert.equal(result.minKm, null);
  assert.equal(result.maxKm, null);
  assert.match(result.label, /无数据/);
});

test('标签数值、可测条数及药丸居中且完全位于画布内', () => {
  const result = strip.geometricMeanStripLayout(state, [line(0), line(30)], bbox, 420, 500);
  assert.match(result.label, new RegExp(`可测 ${result.validLines} 条`));
  assert.ok(result.label.includes(String(Number(result.geometricMeanKm.toFixed(2)))) || result.label.includes('≈'));
  assert.ok(Math.abs(result.pillX * 2 + result.pillW - 420) < 0.02);
  assert.ok(result.pillX >= 0 && result.pillY >= 0 && result.pillX + result.pillW <= 420 && result.pillY + result.pillH <= 500);
  assert.equal(result.pillY, 399);
});

test('极小正值格式不会舍入为零', () => {
  assert.match(strip.geometricMeanStripLabel({ geometricMeanKm: 1e-18, validLines: 1, unmeasurableLines: 0 }), /1\.0e-18 km/);
});

test('预览与导出接线到同一模块及布局', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/geometricMeanStrip'"));
  assert.ok(screen.includes('geometricMeanStripLayout({ geometricMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './geometricMeanStrip'"));
  assert.equal((exporter.match(/\$\{geometricMeanStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('shortestStripSvg(state') < exporter.indexOf('geometricMeanStripSvg(state'));
});

test('SVG 绘制同一布局且关闭时不输出', () => {
  const svg = strip.geometricMeanStripSvg(state, [line(0), line(30)], bbox, 360, 500, '#FFFFFF');
  assert.match(svg, /线长几何平均 ≈/);
  assert.equal(strip.geometricMeanStripSvg({}, [line(0)], bbox, 360, 500, '#FFFFFF'), '');
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

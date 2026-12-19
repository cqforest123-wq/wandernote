// 地图照片线长调和平均条逻辑与预览/导出同源守卫。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-harmonic-'));
for (const name of ['lengthStrip', 'harmonicMeanStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'harmonicMeanStrip.mjs'));
const ON = { harmonicMeanStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (x, end = x + 10) => ({ kind: 'major', points: `${x},180 ${end},180` });

test('选项默认关闭、未知值回落且摘要为简体中文', () => {
  assert.deepEqual(strip.HARMONIC_MEAN_STRIP_OPTIONS.map((item) => item.id), ['off', 'on']);
  assert.equal(strip.DEFAULT_HARMONIC_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeHarmonicMeanStrip('?'), 'off');
  assert.match(strip.harmonicMeanStripSummary({}), /隐藏线长调和平均/);
  assert.match(strip.harmonicMeanStripSummary(ON), /显示线长调和平均/);
  assert.equal(strip.harmonicMeanStripLayout({}, [line(0)], BBOX, 360, 600), null);
});

test('调和平均按 n/Σ(1/长度) 逐项复算且不大于几何与算术平均', () => {
  const result = strip.harmonicMeanStripLayout(ON, [line(0, 10), line(20, 40), line(50, 80)], BBOX, 360, 600);
  const expected = result.lengths.length / result.lengths.reduce((sum, value) => sum + 1 / value, 0);
  assert.ok(Math.abs(result.harmonicMeanKm - expected) <= Math.abs(expected) * 1e-12);
  const tolerance = result.arithmeticMeanKm * 1e-12;
  assert.ok(result.harmonicMeanKm <= result.geometricMeanKm + tolerance && result.geometricMeanKm <= result.arithmeticMeanKm + tolerance);
  assert.ok(result.minKm - tolerance <= result.harmonicMeanKm && result.harmonicMeanKm <= result.maxKm + tolerance);
  assert.equal(result.reconciles, true);
});

test('单条和等长线保持原长度', () => {
  const single = strip.harmonicMeanStripLayout(ON, [line(10)], BBOX, 360, 600);
  assert.ok(Math.abs(single.harmonicMeanKm - single.lengths[0]) <= single.lengths[0] * 1e-12);
  const same = strip.harmonicMeanStripLayout(ON, [line(10), line(10)], BBOX, 360, 600);
  assert.ok(Math.abs(same.harmonicMeanKm - same.lengths[0]) <= same.lengths[0] * 1e-12);
});

test('零长、未知和不可测线不计为零并披露不可测数量', () => {
  const result = strip.harmonicMeanStripLayout(ON,
    [{ points: '5,180 5,180' }, { points: 'x,1 2,2' }, { points: '4,4 4,4' }, line(20)], BBOX, 360, 600);
  assert.equal(result.validLines, 1);
  assert.equal(result.unmeasurableLines, 3);
  assert.match(result.label, /可测 1 条/);
  assert.match(result.label, /不可测3/);
});

test('没有可测线时显示无数据且统计值为 null', () => {
  const result = strip.harmonicMeanStripLayout(ON, [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }], BBOX, 360, 600);
  assert.equal(result.harmonicMeanKm, null);
  assert.equal(result.minKm, null);
  assert.equal(result.maxKm, null);
  assert.match(result.label, /无数据/);
});

test('极小正数使用科学计数法而不显示为零', () => {
  assert.match(strip.harmonicMeanStripLabel({ harmonicMeanKm: 1e-18, validLines: 1, unmeasurableLines: 0 }), /1\.0e-18 km/);
});

test('标签条数、药丸居中、边界和几何位置均可核对', () => {
  const result = strip.harmonicMeanStripLayout(ON, [line(0), line(40)], BBOX, 420, 600);
  assert.match(result.label, new RegExp(`可测 ${result.validLines} 条`));
  assert.ok(result.label.includes(String(Number(result.harmonicMeanKm.toFixed(2)))) || result.label.includes('≈'));
  assert.ok(Math.abs(result.pillX * 2 + result.pillW - 420) < 0.02);
  assert.ok(result.pillX >= 0 && result.pillY >= 0 && result.pillX + result.pillW <= 420 && result.pillY + result.pillH <= 600);
  assert.equal(result.pillY, 424.67);
});

test('坏 bbox、小画布和放不下的长标签不绘制且不截断', () => {
  assert.equal(strip.harmonicMeanStripLayout(ON, [line(0)], [0, 0, 0, 1], 360, 600), null);
  assert.equal(strip.harmonicMeanStripLayout(ON, [line(0)], BBOX, 299, 600), null);
  assert.equal(strip.harmonicMeanStripLayout(ON, [line(0)], BBOX, 360, 139), null);
  assert.equal(strip.harmonicMeanStripLayout(ON, [line(0)], BBOX, 360, 360), null);
});

test('预览、SVG/PDF/HTML 导出使用同一注册模块', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/harmonicMeanStrip'"));
  assert.ok(screen.includes('harmonicMeanStripLayout({ harmonicMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './harmonicMeanStrip'"));
  assert.equal((exporter.match(/\$\{harmonicMeanStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('geometricMeanStripSvg(state') < exporter.indexOf('harmonicMeanStripSvg(state'));
  assert.ok(strip.harmonicMeanStripSvg(ON, [line(0)], BBOX, 360, 600, '#FFFFFF').includes('线长调和平均 ≈'));
  assert.equal(strip.harmonicMeanStripSvg({}, [line(0)], BBOX, 360, 600, '#FFFFFF'), '');
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

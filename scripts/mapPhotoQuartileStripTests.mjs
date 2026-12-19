// 地图照片线长四分位条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoQuartileStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-quartile-strip-'));
for (const name of ['lengthStrip', 'quartileStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const { QUARTILE_STRIP_OPTIONS, DEFAULT_QUARTILE_STRIP, normalizeQuartileStrip,
  quartileStripSummary, quartileStripLabel, quartileLabelFits, quartileStripLayout, quartileStripSvg } = await import(path.join(tmp, 'quartileStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { quartileStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (end) => ({ kind: 'major', points: `0,100 ${end},100` });

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(QUARTILE_STRIP_OPTIONS.map(({ id }) => id), ['off', 'on']);
  assert.equal(DEFAULT_QUARTILE_STRIP, 'off');
  assert.equal(normalizeQuartileStrip('?'), 'off');
  assert.match(quartileStripSummary({}), /隐藏线长四分位/);
  assert.match(quartileStripSummary(ON), /显示线长四分位/);
  assert.equal(quartileStripLayout({}, [line(180)], BBOX, 360, 300), null);
});

test('type-7 插值给出手工可算的 Q1、中位、Q3 与 IQR', () => {
  const lines = [line(36), line(72), line(108), line(144)];
  const lengths = lines.map((item) => measureLineLengths([item], BBOX, 360, 300).total).sort((a, b) => a - b);
  const layout = quartileStripLayout(ON, lines, BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.q1Km, lengths[0] + (lengths[1] - lengths[0]) * 0.75);
  assert.equal(layout.medianKm, (lengths[1] + lengths[2]) / 2);
  assert.equal(layout.q3Km, lengths[2] + (lengths[3] - lengths[2]) * 0.25);
  assert.equal(layout.iqrKm, layout.q3Km - layout.q1Km);
  assert.equal(layout.validLines, 4);
});

test('单条线 Q1、中位、Q3 相等且 IQR 为零', () => {
  const expected = measureLineLengths([line(90)], BBOX, 360, 300).total;
  const layout = quartileStripLayout(ON, [line(90)], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.q1Km, expected);
  assert.equal(layout.medianKm, expected);
  assert.equal(layout.q3Km, expected);
  assert.equal(layout.iqrKm, 0);
});

test('坏点与不可测线披露且不把未知计为零', () => {
  const layout = quartileStripLayout(ON, [
    { kind: 'major', points: '0,100 nope 180,100 360,100' },
    { kind: 'minor', points: '20,20' },
    line(72),
  ], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.skippedPoints, 1);
  assert.equal(layout.unmeasurableLines, 1);
  assert.equal(layout.validLines, 2);
  assert.ok(layout.minKm > 0);
  assert.equal(quartileStripLayout(ON, [{ points: '20,20' }], BBOX, 360, 300), null);
});

test('统计披露、标签与药丸几何逐项对账', () => {
  const layout = quartileStripLayout(ON, [line(36), line(72), line(108), line(144)], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.q1Km <= layout.medianKm && layout.medianKm <= layout.q3Km);
  assert.ok(layout.q1Km >= layout.minKm && layout.q1Km <= layout.maxKm);
  assert.ok(layout.q3Km >= layout.minKm && layout.q3Km <= layout.maxKm);
  assert.ok(layout.label.includes(`Q1≈${quartileStripLabel(layout.q1Km, layout.q3Km, layout.validLines).match(/Q1≈([^ ]+)/)[1]}`));
  assert.ok(layout.label.includes(`Q3≈${quartileStripLabel(layout.q1Km, layout.q3Km, layout.validLines).match(/Q3≈([^ ]+)/)[1]}`));
  assert.ok(layout.label.includes(`${layout.validLines} 条`));
  assert.equal(layout.pillX * 2 + layout.pillW, 360);
  assert.equal(layout.pillY, 162);
  assert.ok(layout.pillX >= 0 && layout.pillY >= 0);
  assert.ok(layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 300);
});

test('坏 bbox、小画布、过长标签和无可测线均不画', () => {
  assert.equal(quartileStripLayout(ON, [line(100)], [0, 0, 0, 1], 360, 300), null);
  assert.equal(quartileStripLayout(ON, [line(100)], BBOX, 299, 300), null);
  assert.equal(quartileStripLayout(ON, [line(100)], BBOX, 360, 139), null);
  assert.equal(quartileLabelFits(`线长四分位 Q1≈1 Q3≈2 km · ${'9'.repeat(80)} 条`, 300, 8.33, 300 / 360), false);
});

test('SVG 关闭时为空，显示时含标签；预览与导出接入守卫', () => {
  const lines = [line(36), line(72), line(108)];
  assert.equal(quartileStripSvg({}, lines, BBOX, 360, 300, '#FFFFFF'), '');
  assert.match(quartileStripSvg(ON, lines, BBOX, 360, 300, '#FFFFFF'), /线长四分位 Q1≈.* Q3≈.* km · .* 条/);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/quartileStrip'"));
  assert.ok(screen.includes('quartileStripLayout({ quartileStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{quartileStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('medianStripSvg(state') < exporter.indexOf('quartileStripSvg(state'));
});

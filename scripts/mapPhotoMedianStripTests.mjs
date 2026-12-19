// 地图照片中位线长条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoMedianStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-median-strip-'));
for (const name of ['lengthStrip', 'medianStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const { MEDIAN_STRIP_OPTIONS, DEFAULT_MEDIAN_STRIP, normalizeMedianStrip,
  medianStripSummary, medianStripLabel, medianLabelFits, medianStripLayout, medianStripSvg } = await import(path.join(tmp, 'medianStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { medianStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (end) => ({ kind: 'major', points: `0,100 ${end},100` });

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(MEDIAN_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(DEFAULT_MEDIAN_STRIP, 'off');
  assert.equal(normalizeMedianStrip('?'), 'off');
  assert.match(medianStripSummary({}), /隐藏中位线长/);
  assert.match(medianStripSummary(ON), /显示中位线长/);
  assert.equal(medianStripLayout({}, [line(180)], BBOX, 360, 300), null);
});

test('奇数条取排序后的中间值，偶数条取中间两值平均', () => {
  const oddLines = [line(108), line(36), line(72)];
  const odd = medianStripLayout(ON, oddLines, BBOX, 360, 300);
  assert.ok(odd);
  const expectedOdd = measureLineLengths([line(72)], BBOX, 360, 300).total;
  assert.equal(odd.validLines, 3);
  assert.equal(odd.medianKm, expectedOdd);
  assert.equal(odd.minKm, measureLineLengths([line(36)], BBOX, 360, 300).total);
  assert.equal(odd.maxKm, measureLineLengths([line(108)], BBOX, 360, 300).total);

  const even = medianStripLayout(ON, [line(108), line(36)], BBOX, 360, 300);
  assert.ok(even);
  const low = measureLineLengths([line(36)], BBOX, 360, 300).total;
  const high = measureLineLengths([line(108)], BBOX, 360, 300).total;
  assert.equal(even.medianKm, (low + high) / 2);
  assert.equal(even.validLines, 2);
  assert.equal(odd.pillY, 140);
  assert.equal(odd.bgOpacity, 0.45);
});

test('标签分档且极小正值不会显示成零', () => {
  assert.match(medianStripLabel(123.456, 4), /123 km\/条/);
  assert.match(medianStripLabel(12.345, 4), /12\.3 km\/条/);
  assert.match(medianStripLabel(1.2345, 4), /1\.23 km\/条/);
  assert.match(medianStripLabel(0.0012345, 4), /0\.00123 km\/条/);
  assert.match(medianStripLabel(1.23e-13, 4), /1\.2e-13 km\/条/);
  assert.doesNotMatch(medianStripLabel(1.23e-13, 4), /0\.00 km/);
});

test('坏点与不可测折线披露，未知不可测条数不冒充零', () => {
  const lines = [
    { kind: 'major', points: '0,100 nope 180,100 360,100' },
    { kind: 'minor', points: '20,20' },
  ];
  const layout = medianStripLayout(ON, lines, BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.skippedPoints, 1);
  assert.equal(layout.unmeasurableLines, 1);
  assert.equal(medianStripLayout(ON, [{ points: '20,20' }], BBOX, 360, 300), null);
});

test('中位数、标签条数与居中画布几何逐项对账', () => {
  const layout = medianStripLayout(ON, [line(36), line(72), line(108), { points: '2,2' }], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.medianKm >= layout.minKm && layout.medianKm <= layout.maxKm);
  assert.ok(layout.label.includes(medianStripLabel(layout.medianKm, layout.validLines)));
  assert.ok(layout.label.includes(`${layout.validLines} 条`));
  assert.equal(layout.pillX * 2 + layout.pillW, 360);
  assert.ok(layout.pillX >= 0 && layout.pillY >= 0);
  assert.ok(layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 300);
});

test('关闭、坏 bbox、小画布、标签过长均整条不画', () => {
  assert.equal(medianStripLayout(ON, [line(180)], [0, 0, 0, 1], 360, 300), null);
  assert.equal(medianStripLayout(ON, [line(180)], BBOX, 299, 300), null);
  assert.equal(medianStripLayout(ON, [line(180)], BBOX, 360, 139), null);
  assert.equal(medianLabelFits(`中位线长 ≈ 1 km/条 · ${'9'.repeat(80)} 条`, 300, 8.33, 300 / 360), false);
});

test('SVG 底色按文字反选，预览与导出同源且各拼接一次', () => {
  assert.ok(medianStripSvg(ON, [line(36), line(72)], BBOX, 360, 300, '#FFFFFF').includes('fill="#000000"'));
  assert.ok(medianStripSvg(ON, [line(36), line(72)], BBOX, 360, 300, '#111111').includes('fill="#FFFFFF"'));
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/medianStrip'"));
  assert.ok(screen.includes('medianStripLayout({ medianStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{medianStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('averageStripSvg(state') < exporter.indexOf('medianStripSvg(state'));
});

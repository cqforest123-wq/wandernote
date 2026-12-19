// 地图照片平均线长条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoAverageStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-average-strip-'));
for (const name of ['lengthStrip', 'averageStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const { AVERAGE_STRIP_OPTIONS, DEFAULT_AVERAGE_STRIP, normalizeAverageStrip,
  averageStripSummary, averageStripLabel, averageLabelFits, averageStripLayout, averageStripSvg } = await import(path.join(tmp, 'averageStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { averageStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const LINES = [{ kind: 'major', points: '0,100 360,100' }, { kind: 'minor', points: '0,200 180,200' }];

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(AVERAGE_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(DEFAULT_AVERAGE_STRIP, 'off');
  assert.equal(normalizeAverageStrip('?'), 'off');
  assert.match(averageStripSummary({}), /隐藏平均线长/);
  assert.match(averageStripSummary(ON), /显示平均线长/);
});

test('手算对账：平均值乘有效折线数还原实测总长', () => {
  const measured = measureLineLengths(LINES, BBOX, 360, 300);
  const layout = averageStripLayout(ON, LINES, BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.validLines, 2);
  assert.equal(layout.totalKm, measured.total);
  assert.equal(layout.reconciles, true);
  assert.ok(Math.abs(layout.averageKm * layout.validLines - layout.totalKm) < 1e-9);
  assert.match(layout.label, /平均线长 ≈ .* km\/条 · 2 条/);
  assert.equal(layout.pillY, 118);
});

test('格式分档及极小正数不显示为零', () => {
  assert.match(averageStripLabel(123.456, 4), /123 km\/条/);
  assert.match(averageStripLabel(12.345, 4), /12\.3 km\/条/);
  assert.match(averageStripLabel(1.2345, 4), /1\.23 km\/条/);
  assert.match(averageStripLabel(0.0012345, 4), /0\.00123 km\/条/);
  assert.match(averageStripLabel(1.23e-13, 4), /1\.2e-13 km\/条/);
  assert.doesNotMatch(averageStripLabel(1.23e-13, 4), /0\.00 km/);
});

test('关闭、空线、单点、坏 bbox、画布过小和超长标签均不绘制', () => {
  assert.equal(averageStripLayout({}, LINES, BBOX, 360, 300), null);
  assert.equal(averageStripLayout(ON, [], BBOX, 360, 300), null);
  assert.equal(averageStripLayout(ON, [{ points: '2,2' }], BBOX, 360, 300), null);
  assert.equal(averageStripLayout(ON, LINES, [0, 0, 0, 1], 360, 300), null);
  assert.equal(averageStripLayout(ON, LINES, BBOX, 299, 300), null);
  assert.equal(averageStripLayout(ON, LINES, BBOX, 360, 139), null);
  assert.equal(averageLabelFits(`平均线长 ≈ 1 km/条 · ${'9'.repeat(80)} 条`, 300, 8.33, 300 / 360), false);
});

test('坏点数披露，几何随画布等比缩放', () => {
  const bad = [{ points: '0,100 100,100 nope 200,100 360,100' }];
  const disclosed = averageStripLayout(ON, bad, BBOX, 360, 300);
  assert.ok(disclosed);
  assert.equal(disclosed.skippedPoints, 1);
  const a = averageStripLayout(ON, LINES, BBOX, 360, 300);
  const scaled = LINES.map((line) => ({ ...line, points: line.points.split(" ").map((pair) => pair.split(",").map((v) => Number(v) * 2).join(",")).join(" ") }));
  const b = averageStripLayout(ON, scaled, BBOX, 720, 600);
  assert.ok(a && b);
  assert.equal(a.label, b.label);
  assert.equal(b.pillY / a.pillY, 2);
  assert.ok(Math.abs(b.pillW / a.pillW - 2) < 0.03);
});

test('SVG 底色随文字反选，预览与导出同源且各拼接一次', () => {
  assert.ok(averageStripSvg(ON, LINES, BBOX, 360, 300, '#FFFFFF').includes('fill="#000000"'));
  assert.ok(averageStripSvg(ON, LINES, BBOX, 360, 300, '#111111').includes('fill="#FFFFFF"'));
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/averageStrip'"));
  assert.ok(screen.includes('averageStripLayout({ averageStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{averageStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('densityStripSvg(state') < exporter.indexOf('averageStripSvg(state'));
});

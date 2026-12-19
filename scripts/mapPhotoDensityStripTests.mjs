// 地图照片线条密度条纯逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoDensityStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-density-strip-'));
for (const name of ['lengthStrip', 'extentStrip', 'densityStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
    .replaceAll("from './extentStrip'", "from './extentStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}

const { DENSITY_STRIP_OPTIONS, DEFAULT_DENSITY_STRIP, normalizeDensityStrip,
  densityStripSummary, densityStripLabel, densityLabelFits, densityStripLayout, densityStripSvg } = await import(path.join(tmp, 'densityStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const { extentKm } = await import(path.join(tmp, 'extentStrip.mjs'));
const ON = { densityStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const LINES = [{ kind: 'major', points: '0,100 360,100' }];

test('选项、默认关闭、归一兜底与摘要', () => {
  assert.deepEqual(DENSITY_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(DEFAULT_DENSITY_STRIP, 'off');
  assert.equal(normalizeDensityStrip('?'), 'off');
  assert.match(densityStripSummary({}), /隐藏线条密度/);
  assert.match(densityStripSummary(ON), /显示线条密度/);
});

test('手算对账：密度乘 bbox 面积还原实测总长', () => {
  const measured = measureLineLengths(LINES, BBOX, 360, 300);
  const extent = extentKm(BBOX);
  const layout = densityStripLayout(ON, LINES, BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.reconciles, true);
  assert.ok(Math.abs(layout.totalKm - 6371 * Math.PI / 180) < 0.02);
  assert.ok(Math.abs(layout.density - measured.total / extent.areaKm2) < 1e-12);
  assert.ok(Math.abs(layout.density * layout.areaKm2 - layout.totalKm) < 1e-9);
  assert.match(layout.label, new RegExp(densityStripLabel(layout.density).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(layout.label, /km\/km²/);
});

test('密度格式分档固定，低密度不会显示为 0.00', () => {
  assert.equal(densityStripLabel(123.456), '线条密度 ≈ 123 km/km²');
  assert.equal(densityStripLabel(12.345), '线条密度 ≈ 12.3 km/km²');
  assert.equal(densityStripLabel(1.2345), '线条密度 ≈ 1.23 km/km²');
  assert.equal(densityStripLabel(0.12345), '线条密度 ≈ 0.123 km/km²');
  assert.equal(densityStripLabel(0.0012345), '线条密度 ≈ 0.00123 km/km²');
  assert.equal(densityStripLabel(0.000012345), '线条密度 ≈ 0.0000123 km/km²');
  assert.equal(densityStripLabel(1.23e-13), '线条密度 ≈ 1.2e-13 km/km²');
  assert.doesNotMatch(densityStripLabel(0.0012345), /0\.00 km/);
});

test('关闭、无效 bbox、空折线和过小画布不绘制', () => {
  assert.equal(densityStripLayout({}, LINES, BBOX, 360, 300), null);
  assert.equal(densityStripLayout(ON, LINES, [0, 0, 0, 1], 360, 300), null);
  assert.equal(densityStripLayout(ON, [], BBOX, 360, 300), null);
  assert.equal(densityStripLayout(ON, LINES, BBOX, 299, 300), null);
  assert.equal(densityStripLayout(ON, LINES, BBOX, 360, 139), null);
});

test('标签过宽时整条不画', () => {
  assert.equal(densityLabelFits(`线条密度 ≈ ${'1234567890'.repeat(8)} km/km²`, 300, 8.33, 300 / 360), false);
});

test('等比缩放后 pill 几何同比放大且位于最长线条条下方', () => {
  const a = densityStripLayout(ON, LINES, BBOX, 360, 300);
  const b = densityStripLayout(ON, [{ kind: 'major', points: '0,200 720,200' }], BBOX, 720, 600);
  assert.ok(a && b);
  assert.equal(a.label, b.label);
  assert.ok(Math.abs(b.pillX / a.pillX - 2) < 0.02);
  assert.ok(Math.abs(b.pillY / a.pillY - 2) < 0.02);
  assert.equal(a.pillY, 96);
  assert.equal(a.reconciles, true);
  assert.equal(b.reconciles, true);
});

test('SVG 药丸底色按文字颜色双向反选', () => {
  assert.ok(densityStripSvg(ON, LINES, BBOX, 360, 300, '#FFFFFF').includes('fill="#000000"'));
  assert.ok(densityStripSvg(ON, LINES, BBOX, 360, 300, '#111111').includes('fill="#FFFFFF"'));
});

test('预览与导出同源，状态传递且 exporter 只拼接一次', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/densityStrip'"));
  assert.ok(screen.includes('densityStripLayout({ densityStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('longestStrip, densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './densityStrip'"));
  assert.equal((exporter.match(/\$\{densityStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.includes('densityStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox'));
});

// 地图照片线长极差条逻辑与预览/导出同源守卫。运行：node scripts/mapPhotoRangeStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-range-strip-'));
for (const name of ['lengthStrip', 'rangeStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), source);
}
const { RANGE_STRIP_OPTIONS, DEFAULT_RANGE_STRIP, normalizeRangeStrip,
  rangeStripSummary, rangeStripLabel, rangeLabelFits, rangeStripLayout, rangeStripSvg } = await import(path.join(tmp, 'rangeStrip.mjs'));
const { measureLineLengths } = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { rangeStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (end) => ({ kind: 'major', points: `0,100 ${end},100` });

test('选项、默认关闭、未知回落与摘要', () => {
  assert.deepEqual(RANGE_STRIP_OPTIONS.map(({ id }) => id), ['off', 'on']);
  assert.equal(DEFAULT_RANGE_STRIP, 'off');
  assert.equal(normalizeRangeStrip('?'), 'off');
  assert.match(rangeStripSummary({}), /隐藏线长极差/);
  assert.match(rangeStripSummary(ON), /显示线长极差/);
  assert.equal(rangeStripLayout({}, [line(180)], BBOX, 360, 300), null);
});

test('极差、最短、最长和有效条数与逐条反投影测量对账', () => {
  const lines = [line(36), line(72), line(108), line(144)];
  const lengths = lines.map((item) => measureLineLengths([item], BBOX, 360, 300).total);
  const layout = rangeStripLayout(ON, lines, BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.minKm, Math.min(...lengths));
  assert.equal(layout.maxKm, Math.max(...lengths));
  assert.equal(layout.rangeKm, Math.max(...lengths) - Math.min(...lengths));
  assert.equal(layout.validLines, 4);
  assert.equal(layout.reconciles, true);
});

test('单条与全等长时极差为零并正常显示', () => {
  const single = rangeStripLayout(ON, [line(90)], BBOX, 360, 300);
  assert.ok(single);
  assert.equal(single.rangeKm, 0);
  assert.match(single.label, /线长极差 ≈0 km · .*–.* km · 1 条/);
  const equal = rangeStripLayout(ON, [line(90), line(90), line(90)], BBOX, 360, 300);
  assert.ok(equal);
  assert.equal(equal.rangeKm, 0);
  assert.match(equal.label, /≈0 km · .*–.* km · 3 条/);
});

test('坏点与不可测线披露且未知长度不计为零', () => {
  const layout = rangeStripLayout(ON, [
    { kind: 'major', points: '0,100 nope 180,100 360,100' },
    { kind: 'minor', points: '20,20' },
    line(72),
  ], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.skippedPoints, 1);
  assert.equal(layout.unmeasurableLines, 1);
  assert.equal(layout.validLines, 2);
  assert.ok(layout.minKm > 0);
});

test('药丸与极差公式对账、居中、pillY 和边界正确', () => {
  const layout = rangeStripLayout(ON, [line(36), line(72), line(108), line(144)], BBOX, 360, 300);
  assert.ok(layout);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.minKm <= layout.maxKm);
  assert.equal(layout.pillX * 2 + layout.pillW, 360);
  assert.equal(layout.pillY, 206);
  assert.ok(layout.pillX >= 0 && layout.pillY >= 0);
  assert.ok(layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 300);
});

test('坏 bbox、小画布、过长标签和无可测线均不画', () => {
  assert.equal(rangeStripLayout(ON, [line(100)], [0, 0, 0, 1], 360, 300), null);
  assert.equal(rangeStripLayout(ON, [line(100)], BBOX, 299, 300), null);
  assert.equal(rangeStripLayout(ON, [line(100)], BBOX, 360, 139), null);
  assert.equal(rangeStripLayout(ON, [{ points: '20,20' }], BBOX, 360, 300), null);
  assert.equal(rangeLabelFits(`线长极差 ≈1 km · ${'9'.repeat(80)}–${'8'.repeat(80)} km · 2 条`, 300, 8.33, 300 / 360), false);
  assert.equal(rangeStripLayout(ON, [line(90)], BBOX, 360, 220), null, 'pill clipped by short map');
});

test('标签格式按量级分档，极小正数不归零', () => {
  assert.match(rangeStripLabel(123.45, 12.34, 135.79, 3), /≈123 km · 12\.3–136 km · 3 条/);
  assert.match(rangeStripLabel(1e-18, 1e-18, 2e-18, 2), /≈1\.0e-18 km · 1\.0e-18–2\.0e-18 km · 2 条/);
  assert.match(rangeStripLabel(0, 1.25, 1.25, 1), /≈0 km · 1\.25–1\.25 km · 1 条/);
});

test('SVG 只绘制一次标签；预览与导出调用同源布局', () => {
  const lines = [line(36), line(72), line(108)];
  assert.equal(rangeStripSvg({}, lines, BBOX, 360, 300, '#FFFFFF'), '');
  const svg = rangeStripSvg(ON, lines, BBOX, 360, 300, '#FFFFFF');
  assert.match(svg, /线长极差 ≈.* km · .*–.* km · .* 条/);
  assert.equal((svg.match(/线长极差 ≈/g) || []).length, 1);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/rangeStrip'"));
  assert.ok(screen.includes('rangeStripLayout({ rangeStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{rangeStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('stddevStripSvg(state') < exporter.indexOf('rangeStripSvg(state'));
});

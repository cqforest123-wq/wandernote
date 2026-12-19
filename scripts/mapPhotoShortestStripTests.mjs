// 最短线条条的选择、布局与预览/导出同源守卫。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-shortest-strip-'));
for (const name of ['lengthStrip', 'shortestStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'shortestStrip.mjs'));
const { measureLineLengths } = await import(path.join(temporary, 'lengthStrip.mjs'));
const bbox = [0, 0, 1, 1];
const line = (points, kind = 'major') => ({ points, kind });
const state = { shortestStrip: 'on' };

test('默认关闭、规范化与摘要', () => {
  assert.deepEqual(strip.SHORTEST_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(strip.DEFAULT_SHORTEST_STRIP, 'off');
  assert.equal(strip.normalizeShortestStrip('unknown'), 'off');
  assert.match(strip.shortestStripSummary({}), /隐藏/);
  assert.match(strip.shortestStripSummary(state), /显示/);
  assert.equal(strip.shortestStripLayout({}, [line('0,180 50,180')], bbox, 360, 400), null);
});

test('选取最短正长度线，且并列保留先出现的线', () => {
  const firstTie = line('0,180 40,180', 'minor');
  const longer = line('0,180 100,180', 'major');
  const secondTie = line('0,180 40,180', 'coast');
  const selected = strip.measureShortestLine([longer, firstTie, secondTie], bbox, 360, 400);
  assert.equal(selected.line, firstTie);
  assert.equal(selected.kind, 'minor');
  assert.ok(selected.lengthKm > 0);
});

test('零长与不可测线不参与最短值，并披露不可测数量', () => {
  const valid = line('0,180 60,180');
  const result = strip.shortestStripLayout(state, [
    line('20,180 20,180'), { points: 'bad,1 2,2' }, { points: '1,1' }, valid,
  ], bbox, 360, 400);
  assert.equal(result.best.line, valid);
  assert.equal(result.unmeasurableLines, 3);
  const layout = strip.shortestStripLayout(state, [line('20,180 20,180'), { points: 'x,1 2,2' }, valid], bbox, 360, 400);
  assert.ok(layout && layout.reconciles);
  assert.equal(layout.unmeasurableLines, 2);
  assert.match(layout.label, /不可测2/);
});

test('无可测线显示无数据且数值为 null', () => {
  const layout = strip.shortestStripLayout(state, [line('3,3 3,3'), { points: 'bad' }], bbox, 360, 400);
  assert.ok(layout && layout.reconciles);
  assert.equal(layout.lengthKm, null);
  assert.equal(layout.best, null);
  assert.match(layout.label, /最短线条 无数据/);
});

test('最短结果不大于总长及每条可测线，标签披露数值和种类', () => {
  const lines = [line('0,180 30,180', 'contour'), line('0,180 90,180', 'major')];
  const layout = strip.shortestStripLayout(state, lines, bbox, 360, 400);
  const measured = measureLineLengths(lines, bbox, 360, 400);
  assert.ok(layout && layout.reconciles);
  assert.ok(layout.lengthKm > 0 && layout.lengthKm <= measured.total);
  assert.ok(lines.every((item) => layout.lengthKm <= measureLineLengths([item], bbox, 360, 400).total));
  assert.match(layout.label, /最短线条 ≈ .* km · 等高线/);
});

test('极小正值不会格式化成零', () => {
  const label = strip.shortestStripLabel({ lengthKm: 1e-18, kind: 'other' });
  assert.match(label, /1\.0e-18 km/);
  assert.doesNotMatch(label, /≈ 0 km/);
});

test('pillY、居中及边界自检，几何不合规时不绘制', () => {
  const layout = strip.shortestStripLayout(state, [line('0,180 40,180')], bbox, 360, 400);
  assert.equal(layout.pillY, 324);
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360);
  assert.ok(layout.pillY + layout.pillH <= 400);
  assert.ok(Math.abs(layout.pillX * 2 + layout.pillW - 360) < 0.02);
  assert.equal(strip.shortestStripLayout(state, [line('0,180 40,180')], [0, 0, 0, 1], 360, 400), null);
  assert.equal(strip.shortestStripLayout(state, [line('0,180 40,180')], bbox, 299, 400), null);
  assert.equal(strip.shortestStripLayout(state, [line('0,180 40,180')], bbox, 360, 139), null);
  assert.equal(strip.shortestStripLayout(state, [line('0,180 40,180')], bbox, 360, 330), null);
});

test('预览和 SVG/PDF/HTML 导出共用模块及状态', () => {
  const svg = strip.shortestStripSvg(state, [line('0,180 40,180')], bbox, 360, 400, '#FFFFFF');
  assert.match(svg, /最短线条/);
  assert.equal(strip.shortestStripSvg({}, [line('0,180 40,180')], bbox, 360, 400, '#FFFFFF'), '');
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/shortestStrip'"));
  assert.ok(screen.includes('shortestStripLayout({ shortestStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.equal((exporter.match(/\$\{shortestStripSvg\(/g) || []).length, 1);
  assert.ok(exporter.indexOf('trimmedMeanStripSvg(state') < exporter.indexOf('shortestStripSvg(state'));
  assert.ok(exporter.includes("from './shortestStrip'"));
});

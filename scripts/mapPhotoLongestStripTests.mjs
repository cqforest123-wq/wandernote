// 地图照片最长线条条纯逻辑与同源守卫。运行：node scripts/mapPhotoLongestStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-longest-strip-'));
for (const name of ['lengthStrip', 'longestStrip']) {
  let src = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  src = src.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(tmp, `${name}.mjs`), src);
}
const m = await import(path.join(tmp, 'longestStrip.mjs'));
const { LONGEST_STRIP_OPTIONS, DEFAULT_LONGEST_STRIP, normalizeLongestStrip, longestStripSummary,
  measureLongestLine, longestStripLayout, longestStripSvg } = m;
const ON = { longestStrip: 'on' }; const BBOX = [0, 0, 1, 1];
test('选项默认隐藏与 summary', () => {
  assert.deepEqual(LONGEST_STRIP_OPTIONS.map((x) => x.id), ['off', 'on']);
  assert.equal(DEFAULT_LONGEST_STRIP, 'off'); assert.equal(normalizeLongestStrip('?'), 'off');
  assert.match(longestStripSummary({}), /隐藏/); assert.match(longestStripSummary(ON), /显示/);
});
test('手算示例选中最长线及其种类', () => {
  const lines = [{ kind: 'major', points: '0,100 90,100' }, { kind: 'minor', points: '0,100 360,100' }];
  const best = measureLongestLine(lines, BBOX, 360, 200);
  assert.equal(best.kind, 'minor'); assert.ok(Math.abs(best.lengthKm - 6371 * Math.PI / 180) < .02);
  const layout = longestStripLayout(ON, lines, BBOX, 360, 300);
  assert.equal(layout.reconciles, true); assert.ok(layout.label.includes('次干道')); assert.match(layout.label, /≈ .* km/);
});
test('并列保留先出现的一条', () => {
  const best = measureLongestLine([{ kind: 'major', points: '0,100 180,100' }, { kind: 'minor', points: '180,100 360,100' }], BBOX, 360, 200);
  assert.equal(best.kind, 'major');
});
test('空、无效、零长、隐藏样式线不显示', () => {
  assert.equal(longestStripLayout(ON, [], BBOX, 360, 300), null);
  assert.equal(longestStripLayout(ON, [{ kind: 'major', points: 'bad,bad 1,1' }], BBOX, 360, 300), null);
  assert.equal(longestStripLayout(ON, [{ kind: 'major', points: '1,1 1,1' }], BBOX, 360, 300), null);
});
test('等比缩放与画布边界对账', () => {
  const a = longestStripLayout(ON, [{ kind: 'major', points: '0,100 360,100' }], BBOX, 360, 300);
  const b = longestStripLayout(ON, [{ kind: 'major', points: '0,200 720,200' }], BBOX, 720, 600);
  assert.equal(a.label, b.label);
  assert.ok(Math.abs(b.pillX / a.pillX - 2) < .02); assert.ok(Math.abs(b.pillY / a.pillY - 2) < .02);
  assert.equal(a.reconciles, true); assert.equal(b.reconciles, true);
});
test('底色双向反选', () => {
  const lines = [{ kind: 'major', points: '0,100 360,100' }];
  assert.ok(longestStripSvg(ON, lines, BBOX, 360, 300, '#FFFFFF').includes('fill="#000000"'));
  assert.ok(longestStripSvg(ON, lines, BBOX, 360, 300, '#111111').includes('fill="#FFFFFF"'));
});
test('预览与导出同源、状态传递且导出片段只拼接一次', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/longestStrip'"));
  assert.ok(screen.includes('longestStripLayout({ longestStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('legendStrip, lengthStrip, longestStrip, densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './longestStrip'"));
  assert.equal((exporter.match(/\$\{longestStripSvg\(/g) || []).length, 1);
});

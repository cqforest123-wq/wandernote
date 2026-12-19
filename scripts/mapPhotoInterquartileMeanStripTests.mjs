// Run with node scripts/mapPhotoInterquartileMeanStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-iqm-'));
for (const name of ['lengthStrip', 'interquartileMeanStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'interquartileMeanStrip.mjs'));
const bbox = [0, 0, 1, 1];
const line = (start, end) => ({ kind: 'major', points: `${start},180 ${end},180` });
const values = (xs) => xs.map((x, i) => line(i * 10, i * 10 + x));
const on = { interquartileMeanStrip: 'on' };
const layout = (items) => strip.interquartileMeanStripLayout(on, items, bbox, 3000, 9000);

test('默认关闭且有效长度手算 IQM 正确', () => {
  assert.equal(strip.DEFAULT_INTERQUARTILE_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeInterquartileMeanStrip('bad'), 'off');
  assert.equal(strip.interquartileMeanStripLayout({}, values([1, 2, 3, 4]), bbox, 3000, 9000), null);
  const result = layout(values([1, 2, 3, 4]));
  const expected = (result.lengths[1] + result.lengths[2]) / 2;
  assert.ok(Math.abs(result.iqmKm - expected) < expected * 1e-12);
  assert.equal(result.trimmedEachSide, 1);
  assert.equal(result.retainedLines, 2);
});

test('对称样本 IQM 等于中位数和均值', () => {
  const result = layout(values([1, 2, 3, 4, 5, 6]));
  const mean = result.lengths.reduce((s, v) => s + v, 0) / result.lengths.length;
  const median = (result.lengths[2] + result.lengths[3]) / 2;
  assert.ok(Math.abs(result.iqmKm - median) < median * 1e-12);
  assert.ok(Math.abs(result.iqmKm - mean) < mean * 1e-12);
});

test('最低和最高极端离群值修剪后不影响 IQM', () => {
  const base = layout(values([2, 3, 4, 5]));
  const withOutliers = layout(values([0.01, 2, 3, 4, 5, 999]));
  assert.ok(Math.abs(base.iqmKm - withOutliers.iqmKm) < base.iqmKm * 1e-12);
});

test('n 小于 4 明确报告样本不足且不伪造普通平均', () => {
  const result = layout(values([2, 7, 9]));
  assert.equal(result.iqmKm, null);
  assert.match(result.reason, /少于4条/);
  assert.match(result.label, /IQM无数据（样本不足）/);
  assert.equal(result.reconciles, true);
});

test('未知与无效线分别披露并与输入总数对账', () => {
  const result = layout([line(0, 5), { points: '' }, { points: 'bad,1 2,2' }, { points: 42 }, line(40, 45), line(60, 65), line(80, 85)]);
  assert.equal(result.validLines, 4);
  assert.equal(result.unknownLines, 1);
  assert.equal(result.invalidLines, 2);
  assert.equal(result.validLines + result.unknownLines + result.invalidLines, result.totalLines);
  assert.equal(result.reconciles, true);
  assert.match(result.label, /有效4 未知1 无效2/);
});

test('空样本和全无效样本 null 并有原因', () => {
  for (const items of [[], [{ points: '1,1' }]]) {
    const result = layout(items);
    assert.equal(result.iqmKm, null);
    assert.ok(result.reason);
    assert.match(result.label, /无数据/);
  }
});

test('预览布局和 SVG 导出同源，屏幕与 exporter 均登记唯一条带', () => {
  const items = values([1, 2, 3, 4, 5, 6]);
  const result = layout(items);
  const svg = strip.interquartileMeanStripSvg(on, items, bbox, 3000, 9000, '#FFF');
  assert.match(svg, /map-photo-interquartile-mean-strip/);
  assert.ok(svg.includes(result.label));
  assert.equal(result.pillY, 6150);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const p2 = fs.readFileSync(path.join(root, 'scripts/mapPhotoP2Tests.mjs'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/interquartileMeanStrip'"));
  assert.ok(screen.includes('interquartileMeanStripLayout({ interquartileMeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './interquartileMeanStrip'"));
  assert.equal((exporter.match(/\$\{interquartileMeanStripSvg\(/g) || []).length, 1);
  assert.ok(p2.includes("'pearsonSkewnessStrip', 'interquartileMeanStrip'"));
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

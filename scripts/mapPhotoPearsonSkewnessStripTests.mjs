// Run with /usr/local/bin/node scripts/mapPhotoPearsonSkewnessStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-pearson-'));
const fixLib = (source) => source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
for (const name of ['lengthStrip', 'pearsonSkewnessStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'pearsonSkewnessStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { pearsonSkewnessStrip: 'on' };
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 900).total;
const layout = (values) => strip.pearsonSkewnessStripLayout(ON, values.map(line), BBOX, 360, 900);

test('对称、右偏和左偏样本符合 Pearson 第二偏度手算方向', () => {
  assert.equal(strip.summarizePearsonSkewnessLengths([1, 2, 3, 4, 5]).pearson, 0);
  const right = strip.summarizePearsonSkewnessLengths([1, 2, 2, 2, 8]);
  const left = strip.summarizePearsonSkewnessLengths([1, 7, 7, 7, 8]);
  assert.ok(right.pearson > 0);
  assert.ok(left.pearson < 0);
  for (const sample of [[1, 2, 2, 2, 8], [1, 7, 7, 7, 8]]) {
    const result = strip.summarizePearsonSkewnessLengths(sample);
    const mean = sample.reduce((sum, value) => sum + value, 0) / sample.length;
    const median = sample[2];
    const sigma = Math.sqrt(sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / sample.length);
    assert.ok(close(result.pearson, 3 * (mean - median) / sigma));
  }
});

test('零标准差和不足两条有效线返回 null 并说明原因', () => {
  const equal = strip.summarizePearsonSkewnessLengths([4, 4, 4]);
  assert.equal(equal.pearson, null);
  assert.match(equal.undefinedReason, /标准差为 0/);
  const insufficient = strip.summarizePearsonSkewnessLengths([5, null]);
  assert.equal(insufficient.pearson, null);
  assert.match(insufficient.undefinedReason, /不足/);
});

test('未知和无效分开披露，计数与总条数一致', () => {
  const result = strip.summarizePearsonSkewnessLengths([1, 3, null, undefined, 0, -2, NaN, Infinity, '4']);
  assert.equal(result.validLines, 2);
  assert.equal(result.unknownLines, 2);
  assert.equal(result.invalidLines, 5);
  assert.equal(result.totalLines, 9);
  assert.equal(result.validLines + result.unknownLines + result.invalidLines, result.totalLines);
  assert.equal(result.reconciles, true);
});

test('系数满足理论边界 |S|≤3', () => {
  for (const values of [[1, 1, 1, 100], [1, 2, 2, 2, 8], [1, 7, 7, 7, 8], [1, 10]]) {
    const result = strip.summarizePearsonSkewnessLengths(values);
    if (result.pearson !== null) assert.ok(Math.abs(result.pearson) <= 3);
  }
});

test('预览、SVG 导出共用同一布局，默认关闭且注册接入正确', () => {
  const preview = layout([1, 3, 8]);
  assert.ok(preview);
  assert.equal(preview.reconciles, true);
  assert.equal(preview.pillY, 672);
  assert.equal(strip.pearsonSkewnessStripLayout({}, [line(1), line(3)], BBOX, 360, 900), null);
  const svg = strip.pearsonSkewnessStripSvg(ON, [line(1), line(3), line(8)], BBOX, 360, 900, '#FFFFFF');
  assert.ok(svg.includes(preview.label));
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/pearsonSkewnessStrip'"));
  assert.ok(screen.includes('pearsonSkewnessStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('pearsonSkewnessStrip: (state) => pearsonSkewnessStripLayout(state,'));
  assert.ok(exporter.includes("from './pearsonSkewnessStrip'"));
  assert.equal((exporter.match(/=> pearsonSkewnessStripSvg\(/g) || []).length, 1);
});

test('反投影长度布局同样披露无效折线且计数对账', () => {
  const result = strip.pearsonSkewnessStripLayout(ON, [line(2), line(4), { kind: 'major', points: '5,5' }], BBOX, 360, 900);
  assert.ok(result);
  assert.equal(result.validLines + result.unknownLines + result.invalidLines, result.totalLines);
  assert.match(result.label, /无效 1 条|1无效/);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

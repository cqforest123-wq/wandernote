// Run with node scripts/mapPhotoCubicMeanStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-cubic-mean-'));
for (const name of ['lengthStrip', 'cubicMeanStrip', 'rmsStrip', 'averageStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'cubicMeanStrip.mjs'));
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { cubicMeanStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 900).total;
const layout = (lines) => strip.cubicMeanStripLayout(ON, lines, BBOX, 360, 900);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('等长样本与单样本返回原长度', () => {
  const one = measured(5);
  assert.ok(close(layout([line(5)]).cubicMeanKm, one));
  assert.ok(close(layout([line(5), line(5), line(5)]).cubicMeanKm, one));
});

test('未知、无效分开计数且与输入总条数对账', () => {
  const s = strip.summarizeCubicMeanLengths([1, null, undefined, 0, -2, NaN, '3', 4]);
  assert.equal(s.validLines, 2);
  assert.equal(s.unknownLines, 2);
  assert.equal(s.invalidLines, 4);
  assert.equal(s.validLines + s.unknownLines + s.invalidLines, s.totalLines);
  assert.equal(s.reconciles, true);
});

test('无有效样本为 null，并披露原因', () => {
  const s = strip.summarizeCubicMeanLengths([null, 0, -1]);
  assert.equal(s.cubicMeanKm, null);
  assert.equal(s.undefinedReason, '无有效线长');
  assert.match(layout([null, { kind: 'major', points: '5,5' }]).label, /无数据/);
});

test('三次均值不小于算术均值和 RMS，且不大于最大值', () => {
  const values = [1, 3, 8].map(measured);
  const arithmetic = values.reduce((sum, x) => sum + x, 0) / values.length;
  const rms = Math.sqrt(values.reduce((sum, x) => sum + x * x, 0) / values.length);
  const result = layout([1, 3, 8].map(line));
  assert.ok(result.cubicMeanKm >= arithmetic);
  assert.ok(result.cubicMeanKm >= rms);
  assert.ok(result.cubicMeanKm <= Math.max(...values));
});

test('预览 layout 与 SVG 导出复用同一汇总和药丸坐标', () => {
  const lines = [line(1), line(3), line(8)];
  const result = layout(lines);
  const svg = strip.cubicMeanStripSvg(ON, lines, BBOX, 360, 900, '#FFFFFF');
  assert.equal(result.pillY, 760);
  assert.match(svg, new RegExp(`y="${result.pillY}"`));
  assert.ok(svg.includes(result.label));
  assert.equal(strip.cubicMeanStripLayout({}, lines, BBOX, 360, 900), null);
});

test('screen 与 exporter 均登记并共用同一 SVG 函数', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /cubicMeanStripLayout/);
  assert.match(screen, /interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng/);
  assert.match(exporter, /import \{ cubicMeanStripSvg \} from '\.\/cubicMeanStrip'/);
  assert.match(exporter, /cubicMeanStripSvg\(state,/);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

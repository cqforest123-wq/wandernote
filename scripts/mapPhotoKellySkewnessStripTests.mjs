// Run with node scripts/mapPhotoKellySkewnessStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-kelly-skewness-'));
for (const name of ['lengthStrip', 'quartileStrip', 'kellySkewnessStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'kellySkewnessStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { kellySkewnessStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

 test('对称、右偏和左偏样本方向正确', () => {
  assert.equal(strip.summarizeKellySkewnessLengths([1, 2, 3, 4, 5]).kelly, 0);
  assert.ok(strip.summarizeKellySkewnessLengths([1, 2, 3, 4, 10]).kelly > 0);
  assert.ok(strip.summarizeKellySkewnessLengths([1, 7, 8, 9, 10]).kelly < 0);
});

test('|K| 的理论边界可达且不会越界', () => {
  const rightBoundary = strip.summarizeKellySkewnessLengths([1, 1, 1, 1, 1, 1, 1, 1, 1, 100]);
  const leftBoundary = strip.summarizeKellySkewnessLengths([1, 100, 100, 100, 100, 100, 100, 100, 100, 100]);
  assert.ok(Math.abs(rightBoundary.kelly - 1) < 1e-12);
  assert.ok(Math.abs(leftBoundary.kelly + 1) < 1e-12);
  assert.ok(Math.abs(rightBoundary.kelly) <= 1 && Math.abs(leftBoundary.kelly) <= 1);
});

test('P90 等于 P10 时返回 null 并披露原因', () => {
  const summary = strip.summarizeKellySkewnessLengths([5, 5, 5]);
  assert.equal(summary.kelly, null);
  assert.match(summary.undefinedReason, /P90 等于 P10/);
});

test('未知、无效计数披露且总数对账', () => {
  const summary = strip.summarizeKellySkewnessLengths([1, null, undefined, 0, -2, NaN, '3', 4]);
  assert.equal(summary.validLines, 2);
  assert.equal(summary.unknownLines, 2);
  assert.equal(summary.invalidLines, 4);
  assert.equal(summary.nonPositiveLines, 2);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
});

test('预览 layout 和 SVG 共用标签与范围边界校验', () => {
  const lines = [line(1), line(2), line(3), line(4), line(10)];
  const layout = strip.kellySkewnessStripLayout(ON, lines, BBOX, 360, 900);
  const svg = strip.kellySkewnessStripSvg(ON, lines, BBOX, 360, 900, '#FFFFFF');
  assert.ok(layout);
  assert.ok(Math.abs(layout.kelly) <= 1);
  assert.ok(svg.includes(layout.label));
  assert.ok(svg.includes(`y="${layout.pillY}"`));
  assert.equal(layout.pillY, 782);
  assert.equal(strip.kellySkewnessStripLayout({}, lines, BBOX, 360, 900), null);
});

test('有效样本不足时 layout 披露 null 原因，不伪造零', () => {
  const layout = strip.kellySkewnessStripLayout(ON, [line(1)], BBOX, 360, 900);
  assert.equal(layout.kelly, null);
  assert.match(layout.label, /样本不足/);
});

test('界面、状态、导出注册及旧脚本清单已更新', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.match(screen, /P10\/P50\/P90/);
  assert.match(exporter, /kellySkewnessStripSvg\(state,/);
  assert.match(readme, /Bowley.*Pearson/s);
});

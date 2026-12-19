// Run with node scripts/mapPhotoDecileRatioStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-decile-ratio-'));
for (const name of ['lengthStrip', 'quartileStrip', 'decileRatioStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'decileRatioStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { decileRatioStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等差样本按 type-7 插值计算 P10、P90 与十分位比', () => {
  const summary = strip.summarizeDecileRatioLengths([1, 2, 3, 4, 5]);
  assert.equal(summary.p10Km, 1.4);
  assert.equal(summary.p90Km, 4.6);
  assert.ok(Math.abs(summary.ratio - 4.6 / 1.4) < 1e-12);
});

test('全部相等时 R=1', () => {
  const summary = strip.summarizeDecileRatioLengths([7, 7, 7, 7]);
  assert.equal(summary.ratio, 1);
});

test('有效样本不足两条时返回 null 并说明原因', () => {
  const summary = strip.summarizeDecileRatioLengths([3]);
  assert.equal(summary.ratio, null);
  assert.match(summary.undefinedReason, /不足两条/);
});

test('未知、无效与非正线长分开披露并与总条数对账', () => {
  const summary = strip.summarizeDecileRatioLengths([1, null, undefined, 0, -2, NaN, '3', 4]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [2, 2, 4, 2, 8]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
});

test('预览布局和导出 SVG 使用相同标签与位置，默认关闭', () => {
  const lines = [line(1), line(2), line(3), line(4), line(5)];
  const layout = strip.decileRatioStripLayout(ON, lines, BBOX, 360, 900);
  const svg = strip.decileRatioStripSvg(ON, lines, BBOX, 360, 900, '#FFFFFF');
  assert.ok(layout);
  assert.equal(layout.pillY, 826);
  assert.equal(layout.reconciles, true);
  assert.match(layout.label, /十分位比 P90\/P10 ×/);
  assert.ok(svg.includes(layout.label));
  assert.ok(svg.includes(`y="${layout.pillY}"`));
  assert.equal(strip.decileRatioStripLayout({}, lines, BBOX, 360, 900), null);
  assert.equal(strip.decileRatioStripLayout(ON, [line(1)], BBOX, 360, 900).ratio, null);
});

test('屏幕和 exporter 注册同一条带，pillY 接在 Heronian 后 22u', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /decileRatioStripLayout/);
  assert.match(screen, /heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng/);
  assert.ok(screen.includes('decileRatioStrip: (state) => decileRatioStripLayout(state,'));
  assert.match(exporter, /decileRatioStripSvg\(state,/);
  assert.match(readme, /R=P90\/P10.*type-7/);
});

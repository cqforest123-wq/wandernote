// Run with node scripts/mapPhotoHooverStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-hoover-'));
for (const name of ['lengthStrip', 'hooverStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'hooverStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { hooverStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等长线的 Hoover 指数为 0', () => {
  const summary = strip.summarizeHooverLengths([7, 7, 7, 7]);
  assert.equal(summary.hoover, 0);
  assert.equal(summary.maximumHoover, 0.75);
  assert.equal(summary.transferLength, 0);
  assert.equal(summary.equalLength, 7);
});

test('极端集中时达到理论上界', () => {
  const summary = strip.summarizeHooverLengths([100, 0.000000000001, 0.000000000001]);
  assert.ok(Math.abs(summary.hoover - summary.maximumHoover) < 1e-12);
  assert.ok(summary.hoover >= 0 && summary.hoover <= 1 - 1 / 3);
});

test('单条线的 H 为 null 并说明没有分布意义', () => {
  const summary = strip.summarizeHooverLengths([12]);
  assert.equal(summary.hoover, null);
  assert.match(summary.undefinedReason, /单条无分布意义/);
  assert.equal(summary.equalLength, 12);
});

test('未知、无效和非正长度分开统计', () => {
  const summary = strip.summarizeHooverLengths([2, null, undefined, NaN, Infinity, '3', 0, -2]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [1, 2, 5, 2, 8]);
});

test('条数与份额和均可对账', () => {
  const summary = strip.summarizeHooverLengths([1, 3, null, 0]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.ok(Math.abs(summary.shareSum - 1) < 1e-15);
  assert.equal(summary.reconciles, true);
});

test('空集指标为 null，不冒充零', () => {
  const summary = strip.summarizeHooverLengths([]);
  assert.equal(summary.totalLength, null);
  assert.equal(summary.equalLength, null);
  assert.equal(summary.shareSum, null);
  assert.equal(summary.hoover, null);
  assert.equal(summary.transferLength, null);
  assert.match(summary.undefinedReason, /无有效线长/);
});

test('默认关闭，布局、预览与导出共用 Hoover 统计', () => {
  assert.equal(strip.DEFAULT_HOOVER_STRIP, 'off');
  const lines = [line(1), line(2), line(3), line(4)];
  const layout = strip.hooverStripLayout(ON, lines, BBOX, 360, 1000);
  const svg = strip.hooverStripSvg(ON, lines, BBOX, 360, 1000, '#FFFFFF');
  assert.ok(layout);
  assert.equal(layout.pillY, 914);
  assert.equal(layout.reconciles, true);
  assert.ok(layout.pillY > 892);
  assert.match(layout.label, /H=.*转移=.*等长=/);
  assert.ok(svg.includes(layout.label));
  assert.match(svg, /class="map-photo-hoover-strip"/);
  assert.equal(strip.hooverStripLayout({}, lines, BBOX, 360, 1000), null);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /hooverStripLayout/);
  assert.match(screen, /entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.ok(screen.includes('hooverStrip: (state) => hooverStripLayout(state,'));
  assert.match(exporter, /hooverStripSvg\(state,/);
  assert.match(readme, /Hoover.*Robin Hood/);
});

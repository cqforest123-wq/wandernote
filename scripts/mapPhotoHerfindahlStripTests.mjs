// Run with node scripts/mapPhotoHerfindahlStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-herfindahl-'));
for (const name of ['lengthStrip', 'herfindahlStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'herfindahlStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { herfindahlStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('等长样本满足 H=1/n 且 Neff=n', () => {
  const summary = strip.summarizeHerfindahlLengths([7, 7, 7, 7]);
  assert.equal(summary.herfindahl, 0.25);
  assert.equal(summary.effectiveLines, 4);
});

test('已知样本按份额平方手算集中度', () => {
  const summary = strip.summarizeHerfindahlLengths([1, 2, 3]);
  assert.ok(Math.abs(summary.herfindahl - (1 / 36 + 4 / 36 + 9 / 36)) < 1e-15);
  assert.ok(Math.abs(summary.effectiveLines - 1 / summary.herfindahl) < 1e-12);
});

test('单条线 H=1 且 Neff=1', () => {
  const summary = strip.summarizeHerfindahlLengths([123]);
  assert.equal(summary.herfindahl, 1);
  assert.equal(summary.effectiveLines, 1);
});

test('未知、无效与非正长度独立披露并对账', () => {
  const summary = strip.summarizeHerfindahlLengths([1, null, undefined, 0, -2, NaN, '3', 4]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [2, 2, 4, 2, 8]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.equal(summary.reconciles, true);
});

test('空集返回 null 并说明原因', () => {
  const summary = strip.summarizeHerfindahlLengths([]);
  assert.equal(summary.herfindahl, null);
  assert.equal(summary.effectiveLines, null);
  assert.match(summary.undefinedReason, /无有效线长/);
});

test('布局复算标签和几何，SVG 有 class，默认关闭不绘制', () => {
  const lines = [line(1), line(2), line(3), line(4)];
  const layout = strip.herfindahlStripLayout(ON, lines, BBOX, 360, 900);
  const svg = strip.herfindahlStripSvg(ON, lines, BBOX, 360, 900, '#FFFFFF');
  assert.ok(layout);
  assert.equal(layout.pillY, 848);
  assert.equal(layout.reconciles, true);
  assert.match(layout.label, /H=.*Neff=/);
  assert.ok(svg.includes(layout.label));
  assert.match(svg, /class="map-photo-herfindahl-strip"/);
  assert.equal(strip.herfindahlStripLayout({}, lines, BBOX, 360, 900), null);
  assert.equal(strip.herfindahlStripSvg({}, lines, BBOX, 360, 900, '#FFFFFF'), '');
});

test('屏幕和 exporter 注册条带，README 说明定义', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /herfindahlStripLayout/);
  assert.match(screen, /decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng/);
  assert.ok(screen.includes('herfindahlStrip: (state) => herfindahlStripLayout(state,'));
  assert.match(exporter, /herfindahlStripSvg\(state,/);
  assert.match(readme, /H=Σ\(li\/L\)².*Neff=1\/H/);
});

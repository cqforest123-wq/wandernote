// Run with node scripts/mapPhotoEntropyStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-entropy-'));
for (const name of ['lengthStrip', 'entropyStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'entropyStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { entropyStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('均匀分布 H=ln(n) 且归一化熵为 1', () => {
  const summary = strip.summarizeEntropyLengths([5, 5, 5, 5]);
  assert.ok(Math.abs(summary.entropy - Math.log(4)) < 1e-15);
  assert.equal(summary.normalizedEntropy, 1);
  assert.equal(summary.effectiveLines, 4);
  assert.ok(Math.abs(summary.shareSum - 1) < 1e-15);
});

test('单条线 H=0、归一化熵为 null、exp(H)=1', () => {
  const summary = strip.summarizeEntropyLengths([123]);
  assert.equal(summary.entropy, 0);
  assert.equal(summary.normalizedEntropy, null);
  assert.equal(summary.effectiveLines, 1);
});

test('两条不等份额按定义手算', () => {
  const summary = strip.summarizeEntropyLengths([1, 3]);
  const expected = -(0.25 * Math.log(0.25) + 0.75 * Math.log(0.75));
  assert.ok(Math.abs(summary.entropy - expected) < 1e-15);
  assert.ok(Math.abs(summary.normalizedEntropy - expected / Math.log(2)) < 1e-15);
  assert.ok(Math.abs(summary.effectiveLines - Math.exp(expected)) < 1e-14);
  assert.equal(summary.totalLength, 4);
});

test('未知、无效、非正分别计数且总数对账', () => {
  const summary = strip.summarizeEntropyLengths([1, null, undefined, NaN, Infinity, '3', 0, -2]);
  assert.deepEqual([summary.validLines, summary.unknownLines, summary.invalidLines, summary.nonPositiveLines, summary.totalLines], [1, 2, 5, 2, 8]);
  assert.equal(summary.validLines + summary.unknownLines + summary.invalidLines, summary.totalLines);
  assert.equal(summary.reconciles, true);
});

test('空集的全部统计指标为 null', () => {
  const summary = strip.summarizeEntropyLengths([]);
  assert.equal(summary.totalLength, null);
  assert.equal(summary.shareSum, null);
  assert.equal(summary.entropy, null);
  assert.equal(summary.normalizedEntropy, null);
  assert.equal(summary.effectiveLines, null);
  assert.match(summary.undefinedReason, /无有效线长/);
});

test('设置默认关闭，布局复核数值和几何，预览与 exporter 共用状态', () => {
  assert.equal(strip.DEFAULT_ENTROPY_STRIP, 'off');
  assert.deepEqual(strip.ENTROPY_STRIP_OPTIONS.map(({ id }) => id), ['off', 'on']);
  const lines = [line(1), line(2), line(3), line(4)];
  const layout = strip.entropyStripLayout(ON, lines, BBOX, 360, 1000);
  const svg = strip.entropyStripSvg(ON, lines, BBOX, 360, 1000, '#FFFFFF');
  assert.ok(layout);
  assert.equal(layout.pillY, 892);
  assert.equal(layout.reconciles, true);
  assert.match(layout.label, /H=.*H归一=.*exp\(H\)=/);
  assert.ok(svg.includes(layout.label));
  assert.match(svg, /class="map-photo-entropy-strip"/);
  assert.equal(strip.entropyStripLayout({}, lines, BBOX, 360, 1000), null);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /entropyStripLayout/);
  assert.match(screen, /entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/);
  assert.ok(screen.includes('entropyStrip: (state) => entropyStripLayout(state,'));
  assert.match(exporter, /entropyStripSvg\(state,/);
  assert.match(readme, /H=−Σ\(pi·ln\(pi\)\)/);
});

// Run with /usr/local/bin/node scripts/mapPhotoTrimeanStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-trimean-'));
for (const name of ['lengthStrip', 'quartileStrip', 'trimeanStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
    .replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'trimeanStrip.mjs'));
const ON = { trimeanStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (x, dx = 10) => ({ kind: 'major', points: `${x},100 ${x + dx},100` });
const resultFor = (lengths) => strip.trimeanStripLayout(
  ON, lengths.map((value, index) => line(index * 100, value * 10)), BBOX, 360, 700,
);

test('默认关闭，type-7 四分位数与三均值公式逐项复算', () => {
  assert.equal(strip.DEFAULT_TRIMEAN_STRIP, 'off');
  assert.equal(strip.normalizeTrimeanStrip('?'), 'off');
  assert.equal(strip.trimeanStripLayout({}, [line(0)], BBOX, 360, 700), null);
  const result = resultFor([1, 2, 4, 8]);
  const sorted = [...result.lengths].sort((a, b) => a - b);
  const type7 = (p) => {
    const h = p * (sorted.length - 1);
    const lo = Math.floor(h);
    return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (h - lo);
  };
  const q1 = type7(0.25);
  const median = type7(0.5);
  const q3 = type7(0.75);
  assert.equal(result.q1Km, q1);
  assert.equal(result.medianKm, median);
  assert.equal(result.q3Km, q3);
  assert.equal(result.trimeanKm, (q1 + 2 * median + q3) / 4);
  assert.ok(q1 <= median && median <= q3);
  assert.ok(result.trimeanKm >= q1 && result.trimeanKm <= q3);
  assert.equal(result.reconciles, true);
});

test('单条线三个分位数与三均值均等于线长', () => {
  const result = resultFor([7]);
  assert.equal(result.q1Km, result.lengths[0]);
  assert.equal(result.medianKm, result.lengths[0]);
  assert.equal(result.q3Km, result.lengths[0]);
  assert.equal(result.trimeanKm, result.lengths[0]);
});

test('无可测线给出 null 与无数据；未知线不作为零长度', () => {
  const empty = strip.trimeanStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.trimeanKm, null);
  assert.equal(empty.q1Km, null);
  assert.equal(empty.medianKm, null);
  assert.equal(empty.q3Km, null);
  assert.match(empty.label, /无数据/);
  const mixed = strip.trimeanStripLayout(ON, [line(0, 10), { points: 'bad,1 3,3' }], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 1);
  assert.equal(mixed.lengths.length, 1);
  assert.ok(mixed.skippedPoints > 0);
  assert.equal(mixed.trimeanKm, mixed.lengths[0]);
});

test('篡改的统计摘要不绘制', async () => {
  let source = fs.readFileSync(path.join(root, 'lib/mapPhoto/trimeanStrip.js'), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
    .replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'");
  source = source.replace(
    'const summary = measure(polylines, bbox, width, height, offsetY);',
    'const summary = { ...measure(polylines, bbox, width, height, offsetY), q1Km: 999 };',
  );
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.trimeanStripLayout(ON, [line(0, 10), line(20, 20)], BBOX, 360, 700), null);
});

test('标签披露统计数量与分位数，科学计数保留极小正值，pillY 与几何正确', () => {
  assert.match(strip.trimeanStripLabel({ trimeanKm: 1e-18, q1Km: 1e-18, medianKm: 1e-18,
    q3Km: 1e-18, validLines: 1, unmeasurableLines: 2, skippedPoints: 3 }), /1\.0e-18/);
  const result = resultFor([1, 2, 3]);
  assert.equal(result.pillY, 496);
  assert.equal(result.reconciles, true);
  // 360u 下完整标签放不下，精简档保留三均值与计数、省略分位数括号
  assert.match(result.label, /线长三均值/);
  assert.match(result.label, /不可测/);
  assert.match(result.label, /跳点/);
  const fullLabel = strip.trimeanStripLabel(result);
  assert.match(fullLabel, /Q1/);
  assert.match(fullLabel, /中位/);
  assert.match(fullLabel, /Q3/);
  assert.match(fullLabel, /可测/);
  assert.ok(result.pillW <= 360 && result.pillX >= 0);
  assert.ok(result.pillX + result.pillW <= 360 && result.pillY + result.pillH <= 700);
});

test('预览、导出 state 与 SVG 共用三均值模块', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/trimeanStrip'"));
  assert.ok(screen.includes('trimeanStripLayout({ trimeanStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './trimeanStrip'"));
  assert.equal((exporter.match(/\$\{trimeanStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

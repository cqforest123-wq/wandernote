// Run with /usr/local/bin/node scripts/mapPhotoBowleySkewnessStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-bowley-'));
const fixLib = (source) => source
  .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
  .replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'");
for (const name of ['lengthStrip', 'quartileStrip', 'bowleySkewnessStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'bowleySkewnessStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { bowleySkewnessStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 700).total;
const resultFor = (values) => strip.bowleySkewnessStripLayout(ON, values.map(line), BBOX, 360, 700);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('默认关闭，并用 type-7 分位数计算右偏 Bowley B', () => {
  assert.equal(strip.DEFAULT_BOWLEY_SKEWNESS_STRIP, 'off');
  assert.equal(strip.normalizeBowleySkewnessStrip('?'), 'off');
  assert.equal(strip.bowleySkewnessStripLayout({}, [line(10)], BBOX, 360, 700), null);
  const lengths = [1, 2, 3, 10].map(measured);
  const result = resultFor([1, 2, 3, 10]);
  const percentile = (sorted, p) => {
    const position = p * (sorted.length - 1);
    const lower = Math.floor(position);
    const fraction = position - lower;
    return sorted[lower] + (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower]) * fraction;
  };
  const q1 = percentile(lengths, 0.25);
  const median = percentile(lengths, 0.5);
  const q3 = percentile(lengths, 0.75);
  assert.ok(close(result.q1Km, q1));
  assert.ok(close(result.medianKm, median));
  assert.ok(close(result.q3Km, q3));
  assert.ok(result.bowley > 0);
  assert.equal(result.reconciles, true);
});

test('左偏为负，镜像分布为零', () => {
  assert.ok(resultFor([1, 8, 9, 10]).bowley < 0);
  const symmetric = strip.bowleySkewnessStripLayout(ON, [1, 2, 3, 4, 5].map(line), BBOX, 720, 1400);
  assert.equal(symmetric.bowley, 0);
  assert.match(symmetric.label, /B=0/);
});

test('IQR 为零时保留分位数并将 Bowley 设为 null；无可测线全 null', () => {
  const equal = resultFor([8, 8, 8]);
  assert.ok(equal.q1Km > 0);
  assert.equal(equal.q1Km, equal.medianKm);
  assert.equal(equal.medianKm, equal.q3Km);
  assert.equal(equal.bowley, null);
  assert.match(equal.label, /无数据/);
  const empty = strip.bowleySkewnessStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.q1Km, null);
  assert.equal(empty.medianKm, null);
  assert.equal(empty.q3Km, null);
  assert.equal(empty.bowley, null);
  assert.match(empty.label, /无数据/);
});

test('不可测线和跳点计数会披露，未知长度不作为零值', () => {
  const mixed = strip.bowleySkewnessStripLayout(ON, [
    line(12),
    { kind: 'major', points: 'bad,1 3,3' },
    { kind: 'major', points: '5,5' },
  ], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 2);
  assert.equal(mixed.skippedPoints, 1);
  assert.match(mixed.label, /可测 1 条|1测/);
  assert.match(mixed.label, /不可测 2 条|2不可测/);
  assert.match(mixed.label, /跳点 1|1跳点/);
});

test('极小非零偏度以科学计数保留，不归零显示', () => {
  const tiny = resultFor([1, 2, 3, 4.000001]);
  assert.notEqual(tiny.bowley, 0);
  assert.match(tiny.label, /B=\+/);
  assert.match(tiny.label, /e-/);
});

test('复算不一致时不绘制', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/bowleySkewnessStrip.js'), 'utf8'));
  source = source.replace(
    'const summary = measure(polylines, bbox, width, height, offsetY);',
    'const summary = { ...measure(polylines, bbox, width, height, offsetY), bowley: 0.123 };',
  );
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.bowleySkewnessStripLayout(ON, [line(1), line(2), line(3), line(10)], BBOX, 360, 700), null);
});

test('SVG 含标签，pillY 为 606u，屏幕与 exporter 已注册', () => {
  const result = resultFor([1, 2, 3, 10]);
  assert.equal(result.pillY, 606);
  assert.equal(result.reconciles, true);
  const svg = strip.bowleySkewnessStripSvg(ON, [1, 2, 3, 10].map(line), BBOX, 360, 700, '#FFFFFF');
  assert.match(svg, /线长四分位偏度 B=/);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/bowleySkewnessStrip'"));
  assert.ok(screen.includes('bowleySkewnessStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('bowleySkewnessStrip: (state) => bowleySkewnessStripLayout(state,'));
  assert.ok(exporter.includes("from './bowleySkewnessStrip'"));
  assert.equal((exporter.match(/=> bowleySkewnessStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

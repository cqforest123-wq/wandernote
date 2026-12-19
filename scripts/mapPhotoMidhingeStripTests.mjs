// Run with /usr/local/bin/node scripts/mapPhotoMidhingeStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-midhinge-'));
const fixLib = (source) => source
  .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
  .replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'");
for (const name of ['lengthStrip', 'quartileStrip', 'midhingeStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'midhingeStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { midhingeStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 700).total;
const resultFor = (values) => strip.midhingeStripLayout(ON, values.map(line), BBOX, 360, 700);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('默认关闭，type-7 Q1/Q3 与中列数算例正确', () => {
  assert.equal(strip.DEFAULT_MIDHINGE_STRIP, 'off');
  assert.equal(strip.normalizeMidhingeStrip('?'), 'off');
  assert.equal(strip.midhingeStripLayout({}, [line(10)], BBOX, 360, 700), null);
  const lengths = [10, 30, 70].map(measured);
  const q1 = lengths[0] + (lengths[1] - lengths[0]) * 0.5;
  const q3 = lengths[1] + (lengths[2] - lengths[1]) * 0.5;
  const result = resultFor([10, 30, 70]);
  assert.ok(close(result.q1Km, q1));
  assert.ok(close(result.q3Km, q3));
  assert.ok(close(result.midhingeKm, (q1 + q3) / 2));
  assert.equal(result.reconciles, true);
});

test('单条与全等长时 Q1、Q3 和中列数等于该长度', () => {
  for (const result of [resultFor([12]), resultFor([8, 8, 8])]) {
    assert.equal(result.q1Km, result.lengths[0]);
    assert.equal(result.q3Km, result.lengths[0]);
    assert.equal(result.midhingeKm, result.lengths[0]);
  }
});

test('无可测数据保留 null；未知长度不计零并披露各计数', () => {
  const empty = strip.midhingeStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.q1Km, null); assert.equal(empty.q3Km, null); assert.equal(empty.midhingeKm, null);
  assert.match(empty.label, /无数据/);
  const mixed = strip.midhingeStripLayout(ON,
    [line(12), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 2); assert.equal(mixed.skippedPoints, 1);
  assert.equal(mixed.midhingeKm, measured(12));
  assert.ok(mixed.label.includes('可测 1 条') || mixed.label.includes('1测/'));
  assert.ok(mixed.label.includes('不可测 2 条') || mixed.label.includes('/2不可测/'));
  assert.ok(mixed.label.includes('跳点 1') || mixed.label.includes('/1跳点'));
});

test('极小正值以科学计数法显示且不归零', () => {
  const tiny = resultFor([1e-18]);
  assert.ok(tiny.midhingeKm > 0);
  assert.match(tiny.label, /e-/);
});

test('篡改统计值会在布局复算中被发现', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/midhingeStrip.js'), 'utf8'));
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);',
    'const summary = { ...measure(polylines, bbox, width, height, offsetY), midhingeKm: 99 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.midhingeStripLayout(ON, [line(1), line(2)], BBOX, 360, 700), null);
});

test('标签和 pillY=562u 药丸几何一致', () => {
  const result = resultFor([10, 30, 70]);
  assert.match(result.label, /线长中列数/);
  assert.equal(result.pillY, 562);
  assert.equal(result.reconciles, true);
  assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360);
  assert.ok(result.pillY + result.pillH <= 700);
});

test('预览、导出和状态序列注册一致', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/midhingeStrip'"));
  assert.ok(screen.includes('midhingeStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('midhingeStrip: (state) => midhingeStripLayout(state,'));
  assert.ok(exporter.includes("from './midhingeStrip'"));
  assert.equal((exporter.match(/=> midhingeStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

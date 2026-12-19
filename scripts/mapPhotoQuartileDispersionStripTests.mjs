// Run with /usr/local/bin/node scripts/mapPhotoQuartileDispersionStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-qcd-'));
const fixLib = (source) => source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'").replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'");
for (const name of ['lengthStrip', 'quartileStrip', 'quartileDispersionStrip']) fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'quartileDispersionStrip.mjs'));
const BBOX = [0, 0, 1, 1]; const ON = { quartileDispersionStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 700).total;
const resultFor = (values) => strip.quartileDispersionStripLayout(ON, values.map(line), BBOX, 360, 700);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('默认关闭；已知样本按 type-7 手算 Q1、Q3 和 QCD', () => {
  assert.equal(strip.DEFAULT_QUARTILE_DISPERSION_STRIP, 'off');
  assert.equal(strip.normalizeQuartileDispersionStrip('?'), 'off');
  assert.equal(strip.quartileDispersionStripLayout({}, [line(10)], BBOX, 360, 700), null);
  const lengths = [10, 30, 70].map(measured); const q1 = lengths[0] + (lengths[1] - lengths[0]) * 0.5;
  const q3 = lengths[1] + (lengths[2] - lengths[1]) * 0.5; const expected = (q3 - q1) / (q3 + q1);
  const result = resultFor([10, 30, 70]);
  assert.ok(close(result.q1Km, q1)); assert.ok(close(result.q3Km, q3)); assert.ok(close(result.qcd, expected));
  assert.ok(result.qcd >= 0 && result.qcd < 1); assert.equal(result.reconciles, true);
});
test('全等长和单条线 QCD=0', () => {
  assert.equal(resultFor([12]).qcd, 0);
  assert.equal(resultFor([8, 8, 8]).qcd, 0);
});
test('无数据时 q1/q3/qcd 为 null；不可测线不作零并披露计数', () => {
  const empty = strip.quartileDispersionStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.q1Km, null); assert.equal(empty.q3Km, null); assert.equal(empty.qcd, null); assert.match(empty.label, /无数据/);
  const mixed = strip.quartileDispersionStripLayout(ON, [line(12), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1); assert.equal(mixed.unmeasurableLines, 2); assert.equal(mixed.skippedPoints, 1);
  assert.equal(mixed.qcd, 0); assert.match(mixed.label, /可测 1 条|1测/); assert.match(mixed.label, /不可测 2 条|2不可测/); assert.match(mixed.label, /跳点 1|1跳点/);
});
test('篡改 QCD 会被逐项复算发现', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/quartileDispersionStrip.js'), 'utf8'));
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);', 'const summary = { ...measure(polylines, bbox, width, height, offsetY), qcd: 0.123 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.quartileDispersionStripLayout(ON, [line(1), line(2)], BBOX, 360, 700), null);
});
test('极小正值不归零，标签保留百分比精度', () => {
  const tiny = resultFor([1, 1 + 1e-10, 1 + 1e-8]);
  assert.ok(tiny.qcd > 0); assert.match(tiny.label, /QCD=.*%/);
});
test('标签紧凑且 pillY=584u 几何通过校验；预览和导出注册一致', () => {
  const result = resultFor([10, 30, 70]);
  assert.equal(result.pillY, 584); assert.equal(result.reconciles, true); assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360);
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8'); const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/quartileDispersionStrip'"));
  assert.ok(screen.includes('quartileDispersionStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin')); assert.ok(screen.includes('quartileDispersionStrip: (state) => quartileDispersionStripLayout(state,'));
  assert.ok(exporter.includes("from './quartileDispersionStrip'")); assert.equal((exporter.match(/=> quartileDispersionStripSvg\(/g) || []).length, 1);
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

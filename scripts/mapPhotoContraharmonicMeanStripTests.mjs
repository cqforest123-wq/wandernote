// Run with /usr/local/bin/node scripts/mapPhotoContraharmonicMeanStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-contraharmonic-'));
const fixLib = (source) => source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
for (const name of ['lengthStrip', 'contraharmonicMeanStrip']) {
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), fixLib(fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')));
}
const lengthStrip = await import(path.join(temporary, 'lengthStrip.mjs'));
const strip = await import(path.join(temporary, 'contraharmonicMeanStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { contraharmonicMeanStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
const measured = (x) => lengthStrip.measureLineLengths([line(x)], BBOX, 360, 700).total;
const resultFor = (values) => strip.contraharmonicMeanStripLayout(ON, values.map(line), BBOX, 360, 700);
const close = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 1e-12, Number.MIN_VALUE);

test('默认关闭；按 Σ长度²/Σ长度计算且不大于最大值', () => {
  assert.equal(strip.DEFAULT_CONTRAHARMONIC_MEAN_STRIP, 'off');
  assert.equal(strip.normalizeContraharmonicMeanStrip('?'), 'off');
  assert.equal(strip.contraharmonicMeanStripLayout({}, [line(10)], BBOX, 360, 700), null);
  const lengths = [measured(10), measured(30), measured(70)];
  const expected = lengths.reduce((sum, value) => sum + (value / Math.max(...lengths)) ** 2, 0)
    / lengths.reduce((sum, value) => sum + value / Math.max(...lengths), 0) * Math.max(...lengths);
  const result = resultFor([10, 30, 70]);
  assert.ok(close(result.contraharmonicMeanKm, expected));
  assert.ok(result.lengths.reduce((sum, value) => sum + value, 0) / 3 <= result.contraharmonicMeanKm);
  assert.ok(result.contraharmonicMeanKm <= result.maxKm);
  assert.equal(result.reconciles, true);
});

test('等长与单条返回原长度', () => {
  assert.equal(resultFor([9, 9, 9]).contraharmonicMeanKm, measured(9));
  assert.equal(resultFor([25]).contraharmonicMeanKm, measured(25));
});

test('无可测数据为 null；未知长度不计零且计数准确', () => {
  const empty = strip.contraharmonicMeanStripLayout(ON, [], BBOX, 360, 700);
  assert.equal(empty.contraharmonicMeanKm, null);
  assert.equal(empty.minKm, null);
  assert.equal(empty.maxKm, null);
  assert.match(empty.label, /无数据/);
  const mixed = strip.contraharmonicMeanStripLayout(ON,
    [line(12), { kind: 'major', points: 'bad,1 3,3' }, { kind: 'major', points: '5,5' }], BBOX, 360, 700);
  assert.equal(mixed.validLines, 1);
  assert.equal(mixed.unmeasurableLines, 2);
  assert.equal(mixed.skippedPoints, 1);
  assert.equal(mixed.contraharmonicMeanKm, measured(12));
  assert.match(mixed.label, /可测1/);
  assert.match(mixed.label, /不可测2/);
  assert.match(mixed.label, /跳点1/);
});

test('极小正长度使用科学计数法显示且不归零', () => {
  const tiny = resultFor([1e-18]);
  assert.ok(tiny.contraharmonicMeanKm > 0);
  assert.match(tiny.label, /e-/);
});

test('篡改统计字段会被复算发现并停止绘制', async () => {
  let source = fixLib(fs.readFileSync(path.join(root, 'lib/mapPhoto/contraharmonicMeanStrip.js'), 'utf8'));
  source = source.replace('const summary = measure(polylines, bbox, width, height, offsetY);',
    'const summary = { ...measure(polylines, bbox, width, height, offsetY), contraharmonicMeanKm: 99 };');
  fs.writeFileSync(path.join(temporary, 'tampered.mjs'), source);
  const tampered = await import(path.join(temporary, 'tampered.mjs'));
  assert.equal(tampered.contraharmonicMeanStripLayout(ON, [line(1), line(2)], BBOX, 360, 700), null);
});

test('标签、药丸 pillY 与几何可对账', () => {
  const result = resultFor([10, 30, 70]);
  assert.match(result.label, /线长反调和平均/);
  assert.match(result.label, /可测3/);
  assert.equal(result.pillY, 540);
  assert.equal(result.reconciles, true);
  assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360);
  assert.ok(result.pillY + result.pillH <= 700);
});

test('预览 state、设置节与 exporter 注册一致', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/contraharmonicMeanStrip'"));
  assert.ok(screen.includes('contraharmonicMeanStripLayout(state, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(screen.includes('contraharmonicMeanStrip: (state) => contraharmonicMeanStripLayout(state,'));
  assert.ok(exporter.includes("from './contraharmonicMeanStrip'"));
  assert.equal((exporter.match(/=> contraharmonicMeanStripSvg\(/g) || []).length, 1);
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

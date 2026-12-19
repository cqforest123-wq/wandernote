// 地图照片线条总长条纯逻辑与同源守卫。
// Run: node scripts/mapPhotoLengthStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-length-strip-'));
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'utf8');
fs.writeFileSync(path.join(tmp, 'lengthStrip.mjs'), src);
const {
  LENGTH_STRIP_OPTIONS, DEFAULT_LENGTH_STRIP, normalizeLengthStrip,
  lengthStripSummary, measureLineLengths, lengthStripLabel,
  lengthStripLayout, lengthPillBg, lengthStripSvg,
} = await import(path.join(tmp, 'lengthStrip.mjs'));
const ON = { lengthStrip: 'on' };
const BBOX = [0, 0, 1, 1];

test('选项、默认隐藏与 summary', () => {
  assert.deepEqual(LENGTH_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(DEFAULT_LENGTH_STRIP, 'off');
  assert.equal(normalizeLengthStrip('invalid'), 'off');
  assert.match(lengthStripSummary({}), /隐藏/);
  assert.match(lengthStripSummary(ON), /显示/);
});

test('赤道附近一度水平线与一度南北线的手算长度对账', () => {
  // bbox 经度/纬度各一度，画布 360×200。水平线跨完整一度经度，
  // 位于画布中线（赤道附近），手算 111.195*cos(0°)≈111.195 km；
  // 竖线跨完整一度纬度，手算球面子午线 R*pi/180≈111.195 km。
  const lines = [
    { kind: 'major', points: '0,100 360,100' },
    { kind: 'minor', points: '180,0 180,200' },
  ];
  const measured = measureLineLengths(lines, BBOX, 360, 200);
  const oneDegree = 6371 * Math.PI / 180;
  assert.ok(Math.abs(measured.major - oneDegree) < 0.02, `${measured.major} vs ${oneDegree}`);
  assert.ok(Math.abs(measured.minor - oneDegree) < 0.02, `${measured.minor} vs ${oneDegree}`);
  assert.ok(Math.abs(measured.total - measured.major - measured.minor) < 1e-9);
  const layout = lengthStripLayout(ON, lines, BBOX, 360, 300);
  assert.equal(layout.reconciles, true);
  assert.match(layout.label, /线长 ≈/);
  for (const part of ['主干道', '次干道']) assert.ok(layout.label.includes(part));
});

test('五类长度分别统计，未知 kind 归其他，零类不进标签', () => {
  const lines = ['major', 'minor', 'coast', 'contour', 'unknown'].map((kind) => ({
    kind, points: '0,100 360,100',
  }));
  const measured = measureLineLengths(lines, BBOX, 360, 200);
  for (const kind of ['major', 'minor', 'coast', 'contour', 'other']) {
    assert.ok(measured[kind] > 0, `${kind} should have a length`);
  }
  const sum = measured.major + measured.minor + measured.coast + measured.contour + measured.other;
  assert.ok(Math.abs(sum - measured.total) < 1e-9);
  const label = lengthStripLabel(measured);
  for (const name of ['主干道', '次干道', '海岸线', '等高线', '其他']) assert.ok(label.includes(name));
  assert.ok(!lengthStripLabel({ ...measured, coast: 0 }).includes('海岸线'));
});

test('无效点跳过并计数，少于两点的线不计长度', () => {
  const lines = [
    { kind: 'major', points: '0,100 180,100 bad,20 360,100' },
    { kind: 'minor', points: 'NaN,0 1,1' },
  ];
  const measured = measureLineLengths(lines, BBOX, 360, 200);
  assert.equal(measured.skippedPoints, 2);
  assert.ok(measured.major > 0);
  // The invalid vertex breaks the line; the second valid pair contributes
  // length, but no synthetic bridge is made across the invalid coordinate.
  assert.ok(Math.abs(measured.major - (6371 * Math.PI / 180 / 2)) < 0.02);
  assert.equal(measured.minor, 0);
});

test('空、全无效、bbox 无效或画布过小时不画', () => {
  assert.equal(lengthStripLayout(ON, [], BBOX, 360, 300), null);
  assert.equal(lengthStripSvg(ON, [], BBOX, 360, 300, '#fff'), '');
  const invalid = [{ kind: 'major', points: 'x,y 3,NaN' }];
  assert.equal(lengthStripLayout(ON, invalid, BBOX, 360, 300), null);
  assert.equal(lengthStripSvg(ON, invalid, BBOX, 360, 300, '#fff'), '');
  assert.equal(lengthStripLayout(ON, [{ points: '0,0 1,1' }], [0, 90, 1, 91], 360, 300), null);
  const lines = [{ kind: 'major', points: '0,100 360,100' }];
  assert.equal(lengthStripLayout(ON, lines, BBOX, 299, 300), null);
  assert.equal(lengthStripLayout(ON, lines, BBOX, 360, 139), null);
});

test('标签放不下时整条不画', () => {
  const lines = ['major', 'minor', 'coast', 'contour', 'other'].map((kind) => ({
    kind, points: '0,100 360,100',
  }));
  assert.equal(lengthStripLayout(ON, lines, BBOX, 300, 300), null);
});

test('等比缩放使药丸位置与字号成比例', () => {
  const a = lengthStripLayout(ON, [{ kind: 'major', points: '0,150 360,150' }], BBOX, 360, 300);
  const b = lengthStripLayout(ON, [{ kind: 'major', points: '0,300 720,300' }], BBOX, 720, 600);
  assert.equal(a.label, b.label);
  assert.ok(Math.abs(b.pillX / a.pillX - 2) < 0.02);
  assert.ok(Math.abs(b.pillY / a.pillY - 2) < 0.02);
  assert.ok(Math.abs(b.fontSize / a.fontSize - 2) < 0.02);
  assert.equal(a.reconciles, true);
  assert.equal(b.reconciles, true);
});

test('相机平移 offsetY 扣掉后再反投影，长度不变', () => {
  const plain = measureLineLengths([{ kind: 'major', points: '0,100 360,100' }], BBOX, 360, 200, 0);
  const shifted = measureLineLengths([{ kind: 'major', points: '0,130 360,130' }], BBOX, 360, 200, 30);
  assert.ok(Math.abs(plain.major - shifted.major) < 1e-9);
});

test('药丸底色随文字明暗双向反选', () => {
  assert.equal(lengthPillBg('#FFFFFF'), '#000000');
  assert.equal(lengthPillBg('#111111'), '#FFFFFF');
});

test('预览、导出引用同一模块并传入相同折线与 bbox', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/lengthStrip'"));
  assert.ok(screen.includes('lengthStripLayout({ lengthStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(screen.includes('legendStrip, lengthStrip, longestStrip, densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './lengthStrip'"));
  assert.ok(exporter.includes('lengthStripSvg(state, state.polylines, state.bbox || preset.data?.properties?.bbox, mapWidth, mapHeight, textColor, state.mapOffsetY || 0)'));
});

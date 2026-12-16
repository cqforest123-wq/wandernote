// WanderNote map photo RMS strip checks. Run with /usr/local/bin/node scripts/mapPhotoRmsStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-rms-'));
for (const name of ['lengthStrip', 'rmsStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8').replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'rmsStrip.mjs'));
const ON = { rmsStrip: 'on' }; const BBOX = [0, 0, 1, 1];
const line = (x, end = x + 10) => ({ kind: 'major', points: `${x},180 ${end},180` });

test('默认关闭、未知状态回落且摘要为简体中文', () => {
  assert.deepEqual(strip.RMS_STRIP_OPTIONS.map((v) => v.id), ['off', 'on']);
  assert.equal(strip.DEFAULT_RMS_STRIP, 'off');
  assert.equal(strip.normalizeRmsStrip('?'), 'off');
  assert.match(strip.rmsStripSummary({}), /隐藏线长均方根/);
  assert.equal(strip.rmsStripLayout({}, [line(0)], BBOX, 360, 600), null);
});
test('RMS 按 max 缩放公式逐项复算，介于算术平均和最大值间', () => {
  const result = strip.rmsStripLayout(ON, [line(0, 10), line(20, 40), line(50, 80)], BBOX, 360, 600);
  const max = Math.max(...result.lengths);
  const expected = max * Math.sqrt(result.lengths.reduce((sum, v) => sum + (v / max) ** 2, 0) / result.lengths.length);
  assert.ok(Math.abs(result.rmsKm - expected) <= expected * 1e-12);
  assert.ok(result.arithmeticMeanKm <= result.rmsKm && result.rmsKm <= result.maxKm);
  assert.equal(result.reconciles, true);
});
test('单条与等长线保持原长度', () => {
  const single = strip.rmsStripLayout(ON, [line(0)], BBOX, 360, 600);
  const same = strip.rmsStripLayout(ON, [line(0), line(0)], BBOX, 360, 600);
  assert.ok(Math.abs(single.rmsKm - single.lengths[0]) <= single.lengths[0] * 1e-12);
  assert.ok(Math.abs(same.rmsKm - same.lengths[0]) <= same.lengths[0] * 1e-12);
});
test('未知、零长线排除并披露不可测线和跳过点', () => {
  const r = strip.rmsStripLayout(ON, [{ points: '5,180 5,180' }, { points: 'x,1 2,2' }, line(20)], BBOX, 360, 600);
  assert.equal(r.validLines, 1); assert.equal(r.unmeasurableLines, 2);
  assert.match(r.label, /可测 1 条/); assert.match(r.label, /不可测2/);
  assert.ok(r.skippedPoints >= 0);
});
test('无可测线显示无数据且统计为 null', () => {
  const r = strip.rmsStripLayout(ON, [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }], BBOX, 360, 600);
  assert.equal(r.rmsKm, null); assert.equal(r.minKm, null); assert.equal(r.maxKm, null);
  assert.match(r.label, /无数据/);
});
test('极小正值不格式化成零', () => {
  assert.match(strip.rmsStripLabel({ rmsKm: 1e-18, validLines: 1, unmeasurableLines: 0 }), /1\.0e-18 km/);
});
test('药丸居中、数值条数一致且 pillY 为 386u', () => {
  const r = strip.rmsStripLayout(ON, [line(0), line(30)], BBOX, 360, 600);
  assert.ok(Math.abs(r.pillX * 2 + r.pillW - 360) < 0.02);
  assert.ok(r.pillX >= 0 && r.pillX + r.pillW <= 360 && r.pillY + r.pillH <= 600);
  assert.equal(r.pillY, 386); assert.match(r.label, new RegExp(`可测 ${r.validLines} 条`));
});
test('无效 bbox、小画布和放不下的标签整条不画', () => {
  assert.equal(strip.rmsStripLayout(ON, [line(0)], [0, 0, 0, 1], 360, 600), null);
  assert.equal(strip.rmsStripLayout(ON, [line(0)], BBOX, 299, 600), null);
  assert.equal(strip.rmsStripLayout(ON, [line(0)], BBOX, 360, 139), null);
  assert.equal(strip.rmsStripLayout(ON, [line(0)], BBOX, 360, 390), null);
});
test('屏幕、SVG/PDF/HTML exporter 同源接线', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/rmsStrip'"));
  assert.ok(screen.includes('rmsStripLayout({ rmsStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './rmsStrip'"));
  assert.equal((exporter.match(/\$\{rmsStripSvg\(/g) || []).length, 1);
  assert.match(strip.rmsStripSvg(ON, [line(0)], BBOX, 360, 600, '#FFF'), /线长均方根 ≈/);
  assert.equal(strip.rmsStripSvg({}, [line(0)], BBOX, 360, 600, '#FFF'), '');
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

// WanderNote map photo CV strip checks. Run with node scripts/mapPhotoCvStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-cv-'));
for (const name of ['lengthStrip', 'cvStrip']) {
  let source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8');
  source = source.replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'cvStrip.mjs'));
const ON = { cvStrip: 'on' }; const BBOX = [0, 0, 1, 1];
const line = (x, dx = 10) => ({ kind: 'major', points: `${x},100 ${x + dx},100` });

test('默认关闭且选项正规化', () => {
  assert.equal(strip.DEFAULT_CV_STRIP, 'off');
  assert.equal(strip.normalizeCvStrip('?'), 'off');
  assert.match(strip.cvStripSummary({}), /隐藏线长变异系数/);
  assert.equal(strip.cvStripLayout({}, [line(0)], BBOX, 360, 1124), null);
});
test('已知长度比例按总体标准差除以算术平均', () => {
  const r = strip.cvStripLayout(ON, [line(0, 10), line(20, 20), line(50, 30)], BBOX, 360, 1124);
  assert.ok(r);
  assert.ok(Math.abs(r.cv - Math.sqrt(2 / 3) / 2) < 1e-10);
  assert.ok(Math.abs(r.stddevKm / r.meanKm - r.cv) < 1e-12);
});
test('全等长 CV 为 0', () => assert.ok(strip.cvStripLayout(ON, [line(10), line(30), line(50)], BBOX, 360, 1124).cv < 1e-12));
test('单条 CV 为 0', () => assert.equal(strip.cvStripLayout(ON, [line(10)], BBOX, 360, 1124).cv, 0));
test('无可测数据返回 null 统计并标注无数据', () => {
  const r = strip.cvStripLayout(ON, [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }], BBOX, 360, 1124);
  assert.equal(r.cv, null); assert.equal(r.meanKm, null); assert.equal(r.stddevKm, null);
  assert.match(r.label, /无数据/); assert.match(r.label, /不可测2/);
});
test('不可测折线与跳点如实披露', () => {
  const r = strip.cvStripLayout(ON, [line(0), line(30), { points: 'x,2 20,20' }], BBOX, 360, 1124);
  assert.equal(r.validLines, 2); assert.equal(r.unmeasurableLines, 1); assert.ok(r.skippedPoints >= 1);
  assert.match(r.label, /可测 2 条 · 不可测1 · 跳点\d+/);
});
test('极小正值格式化不会归零', () => assert.match(strip.cvStripLabel({ cv: 1e-18, meanKm: 1e-18, stddevKm: 1e-36, validLines: 2, unmeasurableLines: 0, skippedPoints: 0 }), /1\.0e-18/));
test('reconciles、胶囊几何和边界核验，pillY 接在 McLoone 下方', () => {
  const r = strip.cvStripLayout(ON, [line(0), line(30)], BBOX, 360, 1124);
  assert.equal(r.reconciles, true); assert.equal(r.pillY, 1100);
  assert.ok(r.pillX >= 0 && r.pillX + r.pillW <= 360 && r.pillY + r.pillH <= 1124);
});
test('SVG 与预览共用布局模块，默认关闭输出空串', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/cvStrip'"));
  assert.ok(screen.includes('cvStripLayout({ cvStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './cvStrip'"));
  assert.equal((exporter.match(/\$\{cvStripSvg\(/g) || []).length, 1);
  assert.match(strip.cvStripSvg(ON, [line(0), line(30)], BBOX, 360, 1124, '#FFF'), /线长变异系数 CV=/);
  assert.equal(strip.cvStripSvg({}, [line(0)], BBOX, 360, 1124, '#FFF'), '');
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

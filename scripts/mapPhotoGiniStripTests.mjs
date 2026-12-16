// WanderNote map photo Gini strip checks. Run with node scripts/mapPhotoGiniStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-gini-'));
for (const name of ['lengthStrip', 'giniStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'giniStrip.mjs'));
const ON = { giniStrip: 'on' };
const BBOX = [0, 0, 1, 1];
const line = (x, end = x + 10) => ({ kind: 'major', points: `${x},180 ${end},180` });

test('默认关闭，未知状态回落，摘要为简体中文', () => {
  assert.deepEqual(strip.GINI_STRIP_OPTIONS.map((option) => option.id), ['off', 'on']);
  assert.equal(strip.DEFAULT_GINI_STRIP, 'off');
  assert.equal(strip.normalizeGiniStrip('?'), 'off');
  assert.match(strip.giniStripSummary({}), /隐藏线长基尼系数/);
  assert.equal(strip.giniStripLayout({}, [line(0)], BBOX, 360, 600), null);
});

test('公式逐项复算，排序、单条与全等长的系数为零', () => {
  const varied = strip.giniStripLayout(ON, [line(50, 80), line(0, 10), line(20, 40)], BBOX, 360, 600);
  const sorted = [...varied.lengths].sort((a, b) => a - b);
  const n = sorted.length;
  const expected = (2 * sorted.reduce((sum, value, index) => sum + (index + 1) * value, 0))
    / (n * sorted.reduce((sum, value) => sum + value, 0)) - (n + 1) / n;
  assert.ok(Math.abs(varied.gini - expected) <= 1e-12);
  assert.ok(varied.gini >= 0 && varied.gini <= (n - 1) / n);
  assert.equal(varied.reconciles, true);
  assert.equal(strip.giniStripLayout(ON, [line(0)], BBOX, 360, 600).gini, 0);
  assert.equal(strip.giniStripLayout(ON, [line(0), line(20)], BBOX, 360, 600).gini, 0);
});

test('不可测线不计为零，标签披露可测、不可测和跳点数', () => {
  const result = strip.giniStripLayout(ON,
    [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }, line(20)], BBOX, 360, 600);
  assert.equal(result.validLines, 1);
  assert.equal(result.unmeasurableLines, 2);
  assert.match(result.label, /可测 1 条/);
  assert.match(result.label, /不可测2/);
  assert.match(result.label, /跳点\d+/);
});

test('无可测线显示无数据且系数为 null', () => {
  const result = strip.giniStripLayout(ON, [{ points: 'x,1 2,2' }, { points: '3,3 3,3' }], BBOX, 360, 600);
  assert.equal(result.gini, null);
  assert.match(result.label, /无数据/);
});

test('极小正值格式化不归零', () => {
  assert.match(strip.giniStripLabel({ gini: 1e-18, validLines: 2, unmeasurableLines: 0 }), /1\.0e-18/);
});

test('药丸居中、标签计数一致且 pillY 为 408u', () => {
  const result = strip.giniStripLayout(ON, [line(0), line(30)], BBOX, 360, 600);
  assert.ok(Math.abs(result.pillX * 2 + result.pillW - 360) < 0.02);
  assert.ok(result.pillX >= 0 && result.pillX + result.pillW <= 360);
  assert.ok(result.pillY + result.pillH <= 600);
  assert.equal(result.pillY, 408);
  assert.match(result.label, new RegExp(`可测 ${result.validLines} 条`));
});

test('无效 bbox、小画布或标签放不下时不绘制', () => {
  assert.equal(strip.giniStripLayout(ON, [line(0)], [0, 0, 0, 1], 360, 600), null);
  assert.equal(strip.giniStripLayout(ON, [line(0)], BBOX, 299, 600), null);
  assert.equal(strip.giniStripLayout(ON, [line(0)], BBOX, 360, 139), null);
  assert.equal(strip.giniStripLayout(ON, [line(0)], BBOX, 360, 410), null);
});

test('预览和 SVG/PDF/HTML exporter 使用同一模块', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/giniStrip'"));
  assert.ok(screen.includes('giniStripLayout({ giniStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './giniStrip'"));
  assert.equal((exporter.match(/\$\{giniStripSvg\(/g) || []).length, 1);
  assert.match(strip.giniStripSvg(ON, [line(0), line(20)], BBOX, 360, 600, '#FFF'), /线长基尼系数 G=/);
  assert.equal(strip.giniStripSvg({}, [line(0)], BBOX, 360, 600, '#FFF'), '');
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

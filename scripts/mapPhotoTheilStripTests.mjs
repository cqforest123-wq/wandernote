// Run with /usr/local/bin/node scripts/mapPhotoTheilStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-theil-'));
for (const name of ['lengthStrip', 'theilStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8').replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'theilStrip.mjs'));
const on = { theilStrip: 'on' }; const bbox = [0, 0, 1, 1];
const line = (x, end) => ({ kind: 'major', points: `${x},180 ${end},180` });
test('默认关闭并使用简体中文', () => { assert.equal(strip.DEFAULT_THEIL_STRIP, 'off'); assert.equal(strip.normalizeTheilStrip('??'), 'off'); assert.match(strip.theilStripSummary({}), /隐藏/); assert.equal(strip.theilStripLayout({}, [line(0, 5)], bbox, 360, 600), null); });
test('对称长度分布、尺度无关和全等边界', () => {
  const a = strip.theilStripLayout(on, [line(0, 10), line(30, 50)], bbox, 360, 600);
  const b = strip.theilStripLayout(on, [line(0, 20), line(30, 70)], bbox, 360, 600);
  assert.ok(a.theilT > 0); assert.ok(Math.abs(a.theilT - b.theilT) < 1e-10); assert.equal(a.reconciles, true);
  const equal = strip.theilStripLayout(on, [line(0, 10), line(20, 30)], bbox, 360, 600); assert.equal(equal.theilT, 0);
});
test('未知、无效、非正线分开披露且有效加各类对账总数', () => {
  const result = strip.theilStripLayout(on, [line(0, 10), { points: 'x,1 2,2' }, { points: '1,1' }, { points: ' ' }, { points: '5,5 5,5' }], bbox, 360, 600);
  assert.equal(result.validLines, 1); assert.equal(result.invalidLines, 3); assert.equal(result.unknownLines, 1); assert.equal(result.nonpositiveLines, 1);
  assert.equal(result.validLines + result.unknownLines + result.invalidLines, result.totalLines);
  for (const word of ['有效1', '未知1', '无效3', '非正1']) assert.ok(result.label.includes(word));
});
test('不足样本和零分母返回 null 并说明原因', () => {
  const result = strip.theilStripLayout(on, [line(0, 10)], bbox, 360, 600); assert.equal(result.theilT, null); assert.match(result.reason, /少于 2/); assert.match(result.label, /无数据/);
  const empty = strip.theilStripLayout(on, [], bbox, 360, 600); assert.equal(empty.theilT, null); assert.match(empty.reason, /无正长度/);
});
test('预览与 SVG/PDF/HTML 通过同一模块和布局结果', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8'); const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/theilStrip'")); assert.ok(screen.includes('theilStripLayout({ theilStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './theilStrip'")); assert.equal((exporter.match(/\$\{theilStripSvg\(/g) || []).length, 1);
  const svg = strip.theilStripSvg(on, [line(0, 10), line(20, 40)], bbox, 360, 600, '#FFF'); assert.match(svg, /map-photo-theil-strip/);
  assert.equal(strip.theilStripSvg({}, [line(0, 10)], bbox, 360, 600, '#FFF'), '');
});
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

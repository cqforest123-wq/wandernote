// Run with /usr/local/bin/node scripts/mapPhotoAtkinsonStripTests.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-atkinson-'));
for (const name of ['lengthStrip', 'atkinsonStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8')
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'atkinsonStrip.mjs'));
const on = { atkinsonStrip: 'on' };
const bbox = [0, 0, 1, 1];
const line = (start, end) => ({ kind: 'major', points: `${start},180 ${end},180` });

test('默认关闭并使用简体中文', () => {
  assert.equal(strip.DEFAULT_ATKINSON_STRIP, 'off');
  assert.equal(strip.normalizeAtkinsonStrip('??'), 'off');
  assert.match(strip.atkinsonStripSummary({}), /隐藏/);
  assert.equal(strip.atkinsonStripLayout({}, [line(0, 5)], bbox, 360, 900), null);
  assert.equal(strip.atkinsonStripSvg({}, [line(0, 5)], bbox, 360, 900, '#FFF'), '');
});

test('全等长度为零，1:3 手算值正确', () => {
  const equal = strip.atkinsonStripLayout(on, [line(0, 10), line(20, 30)], bbox, 360, 900);
  assert.equal(equal.atkinson, 0);
  const result = strip.atkinsonStripLayout(on, [line(0, 10), line(20, 50)], bbox, 360, 900);
  assert.ok(Math.abs(result.atkinson - (1 - Math.sqrt(3) / 2)) < 1e-10);
  assert.equal(result.reconciles, true);
});

test('未知、无效、非正分别披露且总数对账', () => {
  const result = strip.atkinsonStripLayout(on, [
    line(0, 10), line(20, 50), { points: 'x,1 2,2' }, { points: '1,1' },
    { points: ' ' }, { points: '5,5 5,5' },
  ], bbox, 360, 900);
  assert.equal(result.validLines, 2);
  assert.equal(result.invalidLines, 3);
  assert.equal(result.unknownLines, 1);
  assert.equal(result.nonpositiveLines, 1);
  assert.equal(result.validLines + result.unknownLines + result.invalidLines, result.totalLines);
  for (const word of ['有效2', '未知1', '无效3', '非正1']) assert.ok(result.label.includes(word));
});

test('有效样本少于两条返回 null 并披露原因', () => {
  const result = strip.atkinsonStripLayout(on, [line(0, 10)], bbox, 360, 900);
  assert.equal(result.atkinson, null);
  assert.match(result.reason, /少于 2/);
  assert.match(result.label, /无数据/);
});

test('预览布局和 SVG 导出共享同一标签', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/atkinsonStrip'"));
  assert.ok(screen.includes('atkinsonStripLayout({ atkinsonStrip }, polylines, bbox, layoutW, mapHeightPx, mapOffsetY)'));
  assert.ok(exporter.includes("from './atkinsonStrip'"));
  assert.equal((exporter.match(/\$\{atkinsonStripSvg\(/g) || []).length, 1);
  const lines = [line(0, 10), line(20, 50)];
  const layout = strip.atkinsonStripLayout(on, lines, bbox, 360, 900);
  const svg = strip.atkinsonStripSvg(on, lines, bbox, 360, 900, '#FFF');
  assert.match(svg, /map-photo-atkinson-strip/);
  assert.ok(svg.includes(layout.label));
});

test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

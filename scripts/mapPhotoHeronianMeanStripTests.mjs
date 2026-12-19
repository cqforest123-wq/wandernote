// Run with node scripts/mapPhotoHeronianMeanStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-heronian-'));
for (const name of ['lengthStrip', 'heronianMeanStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8').replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'heronianMeanStrip.mjs'));
const BBOX = [0, 0, 1, 1];
const ON = { heronianMeanStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });

test('对称样本三种均值相等，偏重长线时 Heronian 位于几何与算术均值之间', () => {
  const same = strip.summarizeHeronianMeanLengths([4, 4, 4]);
  assert.equal(same.heronianMeanKm, 4);
  const varied = strip.summarizeHeronianMeanLengths([1, 1, 9]);
  assert.ok(varied.geometricMeanKm < varied.heronianMeanKm);
  assert.ok(varied.heronianMeanKm < varied.arithmeticMeanKm);
});

test('空样本返回 null 并说明原因', () => {
  const summary = strip.summarizeHeronianMeanLengths([]);
  assert.equal(summary.heronianMeanKm, null);
  assert.match(summary.undefinedReason, /没有有效正线长/);
});

test('极端有限正长度缩放后仍返回有限均值', () => {
  const s = strip.summarizeHeronianMeanLengths([Number.MIN_VALUE, Number.MAX_VALUE]);
  assert.ok(Number.isFinite(s.heronianMeanKm));
  assert.ok(s.heronianMeanKm > 0);
});

test('未知、无效、非正单独披露并与总条数对账', () => {
  const s = strip.summarizeHeronianMeanLengths([1, null, undefined, 0, -2, NaN, '3', 4]);
  assert.deepEqual([s.validLines, s.unknownLines, s.invalidLines, s.nonPositiveLines, s.totalLines], [2, 2, 4, 2, 8]);
  assert.equal(s.validLines + s.unknownLines + s.invalidLines, s.totalLines);
});

test('预览布局和导出 SVG 标签、位置相同，默认关闭且边界受检', () => {
  const lines = [line(1), line(4), line(9)];
  const layout = strip.heronianMeanStripLayout(ON, lines, BBOX, 360, 900);
  const svg = strip.heronianMeanStripSvg(ON, lines, BBOX, 360, 900, '#FFFFFF');
  assert.ok(layout); assert.equal(layout.pillY, 804); assert.equal(layout.reconciles, true);
  assert.ok(svg.includes(layout.label)); assert.ok(svg.includes(`y="${layout.pillY}"`));
  assert.ok(layout.pillX >= 0 && layout.pillX + layout.pillW <= 360 && layout.pillY + layout.pillH <= 900);
  assert.equal(strip.heronianMeanStripLayout({}, lines, BBOX, 360, 900), null);
  assert.equal(strip.heronianMeanStripLayout(ON, lines, BBOX, 299, 900), null);
  const noData = strip.heronianMeanStripLayout(ON, [], BBOX, 360, 900);
  assert.equal(noData.heronianMeanKm, null); assert.match(noData.label, /没有有效正线长/);
});

test('屏幕与 SVG/PDF/HTML exporter 使用同一条带注册，文档说明反调和同式', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'lib/mapPhoto/README.md'), 'utf8');
  assert.match(screen, /heronianMeanStripLayout/); assert.match(screen, /kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng/);
  assert.match(exporter, /heronianMeanStripSvg\(state,/);
  assert.match(readme, /反调和平均.*Σx²\/Σx.*p=2 Lehmer/s);
});

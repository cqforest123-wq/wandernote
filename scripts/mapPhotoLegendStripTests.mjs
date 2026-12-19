// 地图照片线条图例条纯逻辑与同源守卫。
// Run: node scripts/mapPhotoLegendStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-legend-strip-'));
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/legendStrip.js'), 'utf8');
fs.writeFileSync(path.join(tmp, 'legendStrip.mjs'), src);
const {
  LEGEND_STRIP_OPTIONS, DEFAULT_LEGEND_STRIP, normalizeLegendStrip,
  legendStripSummary, countLineKinds, legendStripLabel, legendStripLayout,
  legendPillBg, legendStripSvg,
} = await import(path.join(tmp, 'legendStrip.mjs'));
const ON = { legendStrip: 'on' };

test('选项、默认隐藏与 normalize 兜底', () => {
  assert.deepEqual(LEGEND_STRIP_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_LEGEND_STRIP, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeLegendStrip(id), 'off');
  assert.equal(normalizeLegendStrip('on'), 'on');
  assert.match(legendStripSummary({}), /隐藏/);
  assert.match(legendStripSummary(ON), /显示/);
  assert.equal(legendStripLayout({}, [{ kind: 'major' }], 360, 300), null);
});

test('五类计数按实际折线条数手算并对账', () => {
  const lines = [
    { kind: 'major' }, { kind: 'major' }, { kind: 'minor' },
    { kind: 'coast' }, { kind: 'contour' }, { kind: 'contour' },
  ];
  const counts = countLineKinds(lines);
  assert.deepEqual(counts, { total: 6, major: 2, minor: 1, coast: 1, contour: 2, other: 0 });
  const layout = legendStripLayout(ON, lines, 500, 300);
  assert.equal(layout.reconciles, true);
  assert.equal(counts.major + counts.minor + counts.coast + counts.contour + counts.other, lines.length);
});

test('未知及缺失 kind 计入其他，非数组按空输入', () => {
  assert.deepEqual(countLineKinds([{ kind: 'road' }, {}, null]), {
    total: 3, major: 0, minor: 0, coast: 0, contour: 0, other: 3,
  });
  assert.deepEqual(countLineKinds(null), { total: 0, major: 0, minor: 0, coast: 0, contour: 0, other: 0 });
});

test('零类别省略，空输入不画', () => {
  const lines = [{ kind: 'major' }, { kind: 'other' }];
  assert.equal(legendStripLabel(countLineKinds(lines)), '线条 2 · 主干道 1 · 其他 1');
  assert.equal(legendStripLayout(ON, [], 360, 300), null);
  assert.equal(legendStripSvg(ON, [], 360, 300, '#fff'), '');
});

test('标签包含 total 和所有非零类别计数', () => {
  const counts = countLineKinds([{ kind: 'minor' }, { kind: 'contour' }, { kind: 'x' }]);
  const label = legendStripLabel(counts);
  for (const part of ['线条 3', '次干道 1', '等高线 1', '其他 1']) assert.ok(label.includes(part));
  assert.ok(!label.includes('主干道'));
});

test('画布过窄、过矮或标签放不下时整条不画', () => {
  const lines = [
    ...Array.from({ length: 10000 }, () => ({ kind: 'major' })),
    ...Array.from({ length: 10000 }, () => ({ kind: 'minor' })),
    ...Array.from({ length: 10000 }, () => ({ kind: 'coast' })),
    ...Array.from({ length: 10000 }, () => ({ kind: 'contour' })),
    ...Array.from({ length: 10000 }, () => ({ kind: 'other' })),
  ];
  assert.equal(legendStripLayout(ON, [{ kind: 'major' }], 299, 300), null);
  assert.equal(legendStripLayout(ON, [{ kind: 'major' }], 360, 139), null);
  assert.equal(legendStripLayout(ON, lines, 300, 300), null);
});

test('等比缩放保持文案并按比例缩放几何', () => {
  const lines = [{ kind: 'major' }, { kind: 'contour' }];
  const a = legendStripLayout(ON, lines, 360, 300);
  const b = legendStripLayout(ON, lines, 720, 600);
  assert.equal(a.label, b.label);
  assert.equal(a.pillY, 30);
  assert.ok(Math.abs(b.pillW / a.pillW - 2) < 0.02);
  assert.ok(Math.abs(b.fontSize / a.fontSize - 2) < 0.02);
  assert.ok(Math.abs(b.pillY / a.pillY - 2) < 0.02);
  assert.equal(b.reconciles, true);
});

test('SVG 底色按文字明暗双向反选', () => {
  const lines = [{ kind: 'coast' }];
  assert.ok(legendStripSvg(ON, lines, 360, 300, '#FFFFFF').includes('fill="#000000"'));
  assert.ok(legendStripSvg(ON, lines, 360, 300, '#111111').includes('fill="#FFFFFF"'));
});

test('预览与导出引用同一模块，导出统计 state.polylines', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes("from '../../lib/mapPhoto/legendStrip'"));
  assert.ok(screen.includes('legendStripLayout({ legendStrip }, polylines, layoutW, mapHeightPx)'));
  assert.ok(screen.includes('legendStrip, lengthStrip, longestStrip, densityStrip, averageStrip, medianStrip, quartileStrip, stddevStrip, rangeStrip, p90Strip, p10Strip, iqrStrip, madStrip, trimmedMeanStrip, shortestStrip, geometricMeanStrip, harmonicMeanStrip, rmsStrip, giniStrip, theilStrip, atkinsonStrip, hodgesLehmannStrip, cvStrip, skewnessStrip, kurtosisStrip, trimeanStrip, winsorizedMeanStrip, contraharmonicMeanStrip, midhingeStrip, quartileDispersionStrip, bowleySkewnessStrip, midrangeStrip, meanAbsoluteDeviationStrip, pearsonSkewnessStrip, interquartileMeanStrip, cubicMeanStrip, kellySkewnessStrip, heronianMeanStrip, decileRatioStrip, herfindahlStrip, weightedMedianStrip, entropyStrip, hooverStrip, palmaStrip, bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin'));
  assert.ok(exporter.includes("from './legendStrip'"));
  assert.ok(exporter.includes('legendStripSvg(state, state.polylines, mapWidth, mapHeight, textColor)'));
});

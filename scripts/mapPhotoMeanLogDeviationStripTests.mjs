// Run with node --test scripts/mapPhotoMeanLogDeviationStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'map-photo-mld-'));
for (const name of ['lengthStrip', 'meanLogDeviationStrip']) {
  const source = fs.readFileSync(path.join(root, `lib/mapPhoto/${name}.js`), 'utf8').replaceAll(/from '\.\/([^']+)'/g, "from './$1.mjs'");
  fs.writeFileSync(path.join(temporary, `${name}.mjs`), source);
}
const strip = await import(path.join(temporary, 'meanLogDeviationStrip.mjs'));
const BBOX = [0, 0, 1, 1]; const ON = { meanLogDeviationStrip: 'on' };
const line = (x) => ({ kind: 'major', points: `0,180 ${x},180` });
test('等长为零', () => assert.equal(strip.summarizeMeanLogDeviationLengths([4, 4, 4]).meanLogDeviation, 0));
test('[1,4] 手算 MLD=ln(2.5)-ln(2)', () => assert.ok(Math.abs(strip.summarizeMeanLogDeviationLengths([1, 4]).meanLogDeviation - (Math.log(2.5) - Math.log(2))) < 1e-12));
test('尺度不变，极端量级下对数差避免缩放下溢', () => { assert.ok(Math.abs(strip.summarizeMeanLogDeviationLengths([1, 3, 8]).meanLogDeviation - strip.summarizeMeanLogDeviationLengths([1000, 3000, 8000]).meanLogDeviation) < 1e-12); const s=strip.summarizeMeanLogDeviationLengths([Number.MIN_VALUE, Number.MAX_VALUE]); assert.ok(Number.isFinite(s.meanLogDeviation)); assert.ok(s.meanLogDeviation > 0); });
test('n<2 或空集返回 null 并说明原因', () => { const a=strip.summarizeMeanLogDeviationLengths([3]); const b=strip.summarizeMeanLogDeviationLengths([]); assert.equal(a.meanLogDeviation,null); assert.match(a.undefinedReason,/单条/); assert.equal(b.meanLogDeviation,null); assert.match(b.undefinedReason,/无有效线长/); });
test('未知、无效、非正分别计数并对账', () => { const s=strip.summarizeMeanLogDeviationLengths([2,null,undefined,NaN,Infinity,0,-1]); assert.deepEqual([s.validLines,s.unknownLines,s.invalidLines,s.nonPositiveLines,s.totalLines],[1,2,4,2,7]); assert.equal(s.reconciles,true); });
test('默认关闭；布局与 SVG 同源且明显异常不绘制', () => { const lines=Array.from({length:8},(_,i)=>line(i+1)); const layout=strip.meanLogDeviationStripLayout(ON,lines,BBOX,360,1100); assert.equal(strip.DEFAULT_MEAN_LOG_DEVIATION_STRIP,'off'); assert.ok(layout); assert.equal(layout.pillY,982); assert.equal(layout.reconciles,true); assert.ok(strip.meanLogDeviationStripSvg(ON,lines,BBOX,360,1100,'#fff').includes(layout.label)); assert.equal(strip.meanLogDeviationStripLayout({},lines,BBOX,360,1100),null); assert.equal(strip.meanLogDeviationStripLayout(ON,[line(1),line(2)],BBOX,360,982),null); const screen=fs.readFileSync(path.join(root,'screens/MapPhoto/MapPhotoScreen.js'),'utf8'); const exporter=fs.readFileSync(path.join(root,'lib/mapPhoto/exporter.js'),'utf8'); assert.match(screen,/meanLogDeviationStripLayout/); assert.match(screen,/bonferroniStrip, meanLogDeviationStrip, lSkewnessStrip, lKurtosisStrip, lCvStrip, mcLooneStrip, pinLatLng: pin/); assert.match(exporter,/meanLogDeviationStripSvg\(state,/); });
test('长线比例改变时短线影响更明显', () => { const low=strip.summarizeMeanLogDeviationLengths([1,2,3]).meanLogDeviation; const high=strip.summarizeMeanLogDeviationLengths([0.2,2,3]).meanLogDeviation; assert.ok(high>low); });
test.after(() => fs.rmSync(temporary, { recursive: true, force: true }));

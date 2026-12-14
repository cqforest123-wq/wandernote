// Map Photo extent strip tests (2026-12-15, round 30 batch 5).
// Run: node scripts/mapPhotoExtentStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-extent-strip-'));
{
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/extentStrip.js'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'extentStrip.mjs'), src);
}
const {
  EXTENT_STRIP_OPTIONS, DEFAULT_EXTENT_STRIP, normalizeExtentStrip,
  extentStripSummary, formatKm, extentKm, extentLabel,
  extentStripLayout, extentStripSvg,
} = await import(path.join(tmp, 'extentStrip.mjs'));

const ON = { extentStrip: 'on' };
const CQ = [106.4, 29.45, 106.7, 29.68]; // Chongqing-ish bbox

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(EXTENT_STRIP_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_EXTENT_STRIP, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizeExtentStrip(id), 'off');
  assert.equal(normalizeExtentStrip('on'), 'on');
  assert.match(extentStripSummary({}), /隐藏/);
  assert.match(extentStripSummary(ON), /显示/);
  assert.equal(extentStripLayout({}, CQ, 360, 300), null);
  assert.equal(extentStripSvg({}, CQ, 360, 300, '#FFF'), '');
});

test('extent math: hand-checked Chongqing bbox, reconciles', () => {
  const ext = extentKm(CQ);
  // width: 0.3 deg lng * 111.32 * cos(29.565 deg) = 29.04 km
  assert.ok(Math.abs(ext.widthKm - 29.04) < 0.05, `width ${ext.widthKm}`);
  // height: 0.23 deg lat * 110.574 = 25.43 km
  assert.ok(Math.abs(ext.heightKm - 25.43) < 0.01, `height ${ext.heightKm}`);
  assert.ok(Math.abs(ext.areaKm2 - ext.widthKm * ext.heightKm) < 1e-9);
  assert.equal(extentLabel(CQ), '图幅 ≈ 29.0 × 25.4 km · 约 739 km²');
  const l = extentStripLayout(ON, CQ, 360, 300);
  assert.equal(l.reconciles, true);
  assert.equal(l.label, extentLabel(CQ));
  assert.ok(Math.abs(l.pillX * 2 + l.pillW - 360) < 0.02, 'pill centred');
  assert.ok(l.pillY + l.pillH <= 300 && l.pillX >= 0);
});

test('latitude correction: same lng span is narrower near poles', () => {
  const eq = extentKm([0, -0.5, 1, 0.5]);
  const hi = extentKm([0, 59.5, 1, 60.5]);
  assert.ok(Math.abs(eq.widthKm - 111.32) < 0.01);
  assert.ok(hi.widthKm < eq.widthKm * 0.55, `60N width ${hi.widthKm}`);
  assert.ok(Math.abs(hi.heightKm - eq.heightKm) < 1e-9);
});

test('formatKm: precision steps, invalid empty', () => {
  assert.equal(formatKm(739.4), '739');
  assert.equal(formatKm(29.05), '29.1');
  assert.equal(formatKm(3.14159), '3.14');
  for (const bad of [0, -1, NaN, Infinity, 'x']) assert.equal(formatKm(bad), '');
});

test('invalid bbox or small canvas draws nothing', () => {
  for (const bad of [null, [], [1, 2, 1, 3], [1, 3, 2, 3], [0, 91, 1, 92], [0, 0, 200, 1], ['a', 0, 1, 1]]) {
    assert.equal(extentKm(bad), null);
    assert.equal(extentLabel(bad), '');
    assert.equal(extentStripLayout(ON, bad, 360, 300), null);
    assert.equal(extentStripSvg(ON, bad, 360, 300, '#FFFFFF'), '');
  }
  assert.equal(extentStripLayout(ON, CQ, 200, 300), null, 'too narrow');
  assert.equal(extentStripLayout(ON, CQ, 360, 100), null, 'too short');
});

test('scaling: pill grows with canvas, label unchanged', () => {
  const a = extentStripLayout(ON, CQ, 360, 300);
  const b = extentStripLayout(ON, CQ, 720, 600);
  assert.equal(a.label, b.label);
  assert.ok(Math.abs(b.pillW / a.pillW - 2) < 0.02);
  assert.ok(Math.abs(b.fontSize / a.fontSize - 2) < 0.02);
  assert.equal(b.reconciles, true);
});

test('svg: same label, contrast pill both ways', () => {
  const light = extentStripSvg(ON, CQ, 360, 300, '#FFFFFF');
  assert.ok(light.includes(extentLabel(CQ)));
  assert.ok(light.includes('fill="#000000"'), 'dark pill under light text');
  const dark = extentStripSvg(ON, CQ, 360, 300, '#111111');
  assert.ok(dark.includes('fill="#FFFFFF"'), 'light pill under dark text');
  assert.ok(dark.includes('text-anchor="middle"'));
});

test('preview/export same-source guard', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes('extentStripLayout({ extentStrip }, bbox, layoutW, mapHeightPx)'));
  assert.ok(screen.includes('extentStrip,'));
  assert.ok(exporter.includes("from './extentStrip'"));
  assert.ok(exporter.includes('extentStripSvg(state, state.bbox'));
});

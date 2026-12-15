// Map Photo pin strip tests (2026-12-15, round 31 batch 5).
// Run: node scripts/mapPhotoPinStripTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-pin-strip-'));
{
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/pinStrip.js'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'pinStrip.mjs'), src);
}
const {
  PIN_STRIP_OPTIONS, DEFAULT_PIN_STRIP, normalizePinStrip,
  pinStripSummary, formatPinCoord, formatPinKm, windName,
  pinFromCentre, pinStripLabel, pinStripLayout, pinStripSvg,
} = await import(path.join(tmp, 'pinStrip.mjs'));

const ON = { pinStrip: 'on' };
const CQ = [106.4, 29.45, 106.7, 29.68]; // centre 29.565, 106.55
const NE_PIN = { lat: 29.65, lng: 106.65 };

test('options and default: hidden unless explicitly shown', () => {
  assert.deepEqual(PIN_STRIP_OPTIONS.map((o) => o.id), ['off', 'on']);
  assert.equal(DEFAULT_PIN_STRIP, 'off');
  for (const id of [undefined, null, '', 'yes', 42]) assert.equal(normalizePinStrip(id), 'off');
  assert.equal(normalizePinStrip('on'), 'on');
  assert.match(pinStripSummary({}), /隐藏/);
  assert.match(pinStripSummary(ON), /显示/);
  assert.equal(pinStripLayout({}, NE_PIN, CQ, 360, 300), null);
  assert.equal(pinStripSvg({}, NE_PIN, CQ, 360, 300, '#FFF'), '');
});

test('pin math: hand-checked NE pin, reconciles', () => {
  const p = pinFromCentre(NE_PIN, CQ);
  // dLat 0.085 deg ~ 9.45 km, dLng 0.10 deg * 111.32 * cos(29.6) ~ 9.68 km
  // haversine distance ~ 13.5 km, bearing ~ 46 deg (NE)
  assert.ok(Math.abs(p.distanceKm - 13.5) < 0.3, `dist ${p.distanceKm}`);
  assert.ok(Math.abs(p.bearingDeg - 46) < 3, `bearing ${p.bearingDeg}`);
  assert.equal(windName(p.bearingDeg), '东北');
  const l = pinStripLayout(ON, NE_PIN, CQ, 360, 300);
  assert.equal(l.reconciles, true);
  assert.ok(l.label.includes('29.6500°N 106.6500°E'));
  assert.ok(l.label.includes('距中心'));
  assert.ok(l.label.includes('东北'));
  assert.ok(l.pillY < 20, 'pill at top');
});

test('centre pin: near-centre wording, no fake direction', () => {
  const label = pinStripLabel({ lat: 29.565, lng: 106.55 }, CQ);
  assert.ok(label.includes('图幅中心附近'));
  assert.ok(!label.includes('距中心'));
  const l = pinStripLayout(ON, { lat: 29.565, lng: 106.55 }, CQ, 360, 300);
  assert.equal(l.reconciles, true);
  assert.ok(l.distanceKm < 0.05);
});

test('due north pin and wind boundaries', () => {
  const p = pinFromCentre({ lat: 29.665, lng: 106.55 }, CQ);
  assert.ok(Math.abs(p.distanceKm - 11.12) < 0.1, `dist ${p.distanceKm}`);
  assert.equal(windName(p.bearingDeg), '正北');
  assert.equal(windName(0), '正北');
  assert.equal(windName(22.4), '正北');
  assert.equal(windName(22.6), '东北');
  assert.equal(windName(90), '正东');
  assert.equal(windName(180), '正南');
  assert.equal(windName(270), '正西');
  assert.equal(windName(359), '正北');
  assert.equal(windName(-45), '西北');
  assert.equal(windName(NaN), '');
});

test('coord and km formatting, hemispheres', () => {
  assert.equal(formatPinCoord(-33.8688, 151.2093), '33.8688°S 151.2093°E');
  assert.equal(formatPinCoord(49.2827, -123.1207), '49.2827°N 123.1207°W');
  assert.equal(formatPinCoord(NaN, 0), '');
  assert.equal(formatPinKm(0.5), '0.50');
  assert.equal(formatPinKm(9.99), '9.99');
  assert.equal(formatPinKm(13.54), '13.5');
  assert.equal(formatPinKm(123.4), '123');
  assert.equal(formatPinKm(-1), '');
});

test('invalid or outside pin draws nothing', () => {
  assert.equal(pinFromCentre({ lat: 30.5, lng: 106.55 }, CQ), null); // north of bbox
  assert.equal(pinFromCentre({ lat: 29.565, lng: 107.5 }, CQ), null); // east of bbox
  assert.equal(pinFromCentre(null, CQ), null);
  assert.equal(pinFromCentre({ lat: 'x', lng: 106.55 }, CQ), null);
  assert.equal(pinFromCentre(NE_PIN, null), null);
  assert.equal(pinFromCentre(NE_PIN, [106.7, 29.68, 106.4, 29.45]), null);
  assert.equal(pinStripLayout(ON, { lat: 30.5, lng: 106.55 }, CQ, 360, 300), null);
  assert.equal(pinStripLayout(ON, NE_PIN, CQ, 200, 300), null); // too narrow
  assert.equal(pinStripLayout(ON, NE_PIN, CQ, 360, 100), null); // too short
  assert.equal(pinStripLabel(null, CQ), '');
});

test('scaling: double canvas doubles pill and font, same label', () => {
  const a = pinStripLayout(ON, NE_PIN, CQ, 360, 300);
  const b = pinStripLayout(ON, NE_PIN, CQ, 720, 600);
  assert.equal(a.label, b.label);
  assert.ok(Math.abs(b.pillW / a.pillW - 2) < 0.02);
  assert.ok(Math.abs(b.fontSize / a.fontSize - 2) < 0.02);
  assert.equal(b.reconciles, true);
});

test('svg: same label, contrast pill both ways', () => {
  const light = pinStripSvg(ON, NE_PIN, CQ, 360, 300, '#FFFFFF');
  assert.ok(light.includes(pinStripLabel(NE_PIN, CQ)));
  assert.ok(light.includes('fill="#000000"'), 'dark pill under light text');
  const dark = pinStripSvg(ON, NE_PIN, CQ, 360, 300, '#111111');
  assert.ok(dark.includes('fill="#FFFFFF"'), 'light pill under dark text');
  assert.ok(dark.includes('text-anchor="middle"'));
});

test('preview/export same-source guard', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(screen.includes('pinStripLayout({ pinStrip }, pin, bbox, layoutW, mapHeightPx)'));
  assert.ok(screen.includes('pinStrip,'));
  assert.ok(screen.includes('pinLatLng: pin'));
  assert.ok(exporter.includes("from './pinStrip'"));
  assert.ok(exporter.includes('pinStripSvg(state, state.pinLatLng'));
});

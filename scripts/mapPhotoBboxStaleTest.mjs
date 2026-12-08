// mapResponder stale-bbox regression test (2026-12-08).
// Bug: mapResponder is created once with useRef, so its handlers called the
// first render's movePinToPx, which closes over the first render's bbox.
// After switching preset (city), dragging the pin still unprojected with
// the OLD bbox, so the pin landed in the old city's coordinates.
// Fix: the responder delegates to a ref holding the latest movePinToPx
// (same pattern as overlayPanResponder in the same file).
// Run on the build machine:
//   node scripts/mapPhotoBboxStaleTest.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-bbox-test-'));
const copyAsMjs = (src, dest) => {
  fs.writeFileSync(path.join(tmp, dest), fs.readFileSync(src, 'utf8'));
};
copyAsMjs(path.join(root, 'lib/mapPhoto/projection.js'), 'projection.mjs');
copyAsMjs(path.join(root, 'lib/mapPhoto/data/shenzhen-dapeng.js'), 'shenzhen-dapeng.mjs');
copyAsMjs(path.join(root, 'lib/mapPhoto/data/paris.js'), 'paris.mjs');
const { unproject } = await import(path.join(tmp, 'projection.mjs'));
const shenzhen = (await import(path.join(tmp, 'shenzhen-dapeng.mjs'))).default;
const paris = (await import(path.join(tmp, 'paris.mjs'))).default;
const oldBbox = shenzhen.properties.bbox; // [114.32, 22.48, 114.56, 22.62]
const newBbox = paris.properties.bbox; // [2.2722, 48.7966, 2.4322, 48.9166]

// Screen geometry used for the oracle (any width/height works; the point is
// the same screen tap must map to the NEW city after a preset switch).
const W = 390;
const H = 300;
const CX = W / 2;
const CY = H / 2;

test('same screen point maps to different cities under old vs new bbox (real data)', () => {
  const oldCity = unproject(CX, CY, oldBbox, W, H);
  const newCity = unproject(CX, CY, newBbox, W, H);
  // Map centre must be the new city after a switch: Paris ~2.35, ~48.86.
  assert.ok(Math.abs(newCity.lng - 2.3522) < 0.001, `paris centre lng ${newCity.lng}`);
  assert.ok(newCity.lat > 48.8 && newCity.lat < 48.92, `paris centre lat ${newCity.lat}`);
  // Under the stale bbox the same tap lands in Shenzhen, ~112 degrees away.
  assert.ok(Math.abs(oldCity.lng - 114.44) < 0.001, `shenzhen centre lng ${oldCity.lng}`);
  assert.ok(Math.abs(newCity.lng - oldCity.lng) > 100, 'old vs new bbox must disagree by a city-scale margin');
});

test('stale-closure model reproduces the bug (first-render capture)', () => {
  // Model of the pre-fix code. Each React render creates a FRESH const bbox
  // binding, so the first render's movePinToPx keeps the first bbox forever;
  // useRef keeps that first handler. (A shared `let` would NOT reproduce it.)
  const bboxRender1 = oldBbox;
  const movePinToPxRender1 = (x, y) => unproject(x, y, bboxRender1, W, H);
  const staleResponder = { onResponderRelease: (x, y) => movePinToPxRender1(x, y) };
  const bboxRender2 = newBbox; // applyPreset('paris') -> new render, new binding
  void bboxRender2;
  const got = staleResponder.onResponderRelease(CX, CY);
  assert.ok(Math.abs(got.lng - 114.44) < 0.001, `stale responder still returns Shenzhen lng ${got.lng}`);
});

test('ref-delegation model returns the new bbox after a preset switch', () => {
  // Model of the fixed code: responder calls movePinRef.current, refreshed each render.
  const bboxRender1 = oldBbox;
  const movePinRef = { current: null };
  movePinRef.current = (x, y) => unproject(x, y, bboxRender1, W, H); // render 1
  const responder = { onResponderRelease: (x, y) => movePinRef.current(x, y) };
  const bboxRender2 = newBbox; // applyPreset('paris')
  movePinRef.current = (x, y) => unproject(x, y, bboxRender2, W, H); // render 2
  const got = responder.onResponderRelease(CX, CY);
  const want = unproject(CX, CY, newBbox, W, H);
  assert.ok(Math.abs(got.lng - want.lng) < 1e-9 && Math.abs(got.lat - want.lat) < 1e-9,
    `fixed responder must return Paris coords, got ${got.lng},${got.lat}`);
});

test('component source guard: mapResponder delegates via movePinRef, not a stale closure', () => {
  const src = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const start = src.indexOf('const mapResponder = useRef({');
  assert.ok(start >= 0, 'mapResponder block not found');
  const block = src.slice(start, src.indexOf('}).current;', start));
  assert.ok(!block.includes('movePinToPx('), 'mapResponder must not call movePinToPx directly (stale closure)');
  assert.ok(block.includes('movePinRef.current'), 'mapResponder must delegate to movePinRef.current');
});

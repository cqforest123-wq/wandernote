// Map Photo highlight-poster collage tests (2026-12-13 batch).
// Run on the build machine:  node scripts/mapPhotoCollageTests.mjs
// Covers lib/mapPhoto/collage.js: layout normalization, cell geometry
// (inside the area, no overlap, gaps honoured), pick planning
// (dedupe/cap), readiness status and the batch-export note. The
// preview rendering + export wiring live in MapPhotoScreen.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-collage-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/collage.js'), path.join(tmp, 'collage.mjs'));
const {
  COLLAGE_LAYOUTS, normalizeCollageLayout, collageCount, collageCells,
  planCollage, collageStatus, collageBatchNote,
} = await import(path.join(tmp, 'collage.mjs'));

const asset = (n) => ({ uri: `file:///p${n}.jpg`, width: 4000, height: 3000 });

test('layouts: counts and unknown falls back to single', () => {
  assert.deepEqual(COLLAGE_LAYOUTS.map((l) => l.count), [1, 2, 3, 4]);
  assert.equal(normalizeCollageLayout('trio'), 'trio');
  assert.equal(normalizeCollageLayout('nope'), 'single');
  assert.equal(normalizeCollageLayout(undefined), 'single');
  assert.equal(collageCount('quad'), 4);
  assert.equal(collageCount('bogus'), 1);
});

test('cells: count matches layout, inside area, no overlap', () => {
  for (const [w, h] of [[390, 370], [390, 520], [390, 200]]) {
    for (const layout of ['duo', 'trio', 'quad']) {
      const cells = collageCells(layout, w, h, 4);
      assert.equal(cells.length, collageCount(layout), `${layout} ${w}x${h}`);
      for (const c of cells) {
        assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w + 0.01 && c.y + c.h <= h + 0.01,
          `${layout} cell inside ${w}x${h}: ${JSON.stringify(c)}`);
        assert.ok(c.w > 0 && c.h > 0);
      }
      for (let i = 0; i < cells.length; i += 1) {
        for (let j = i + 1; j < cells.length; j += 1) {
          const a = cells[i]; const b = cells[j];
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          assert.equal(overlap, false, `${layout} cells ${i}/${j} overlap`);
        }
      }
    }
  }
});

test('cells: duo direction follows area aspect, single is full area', () => {
  const portrait = collageCells('duo', 390, 520, 4);
  assert.equal(portrait[1].x, 0);
  assert.ok(portrait[1].y > 0, 'portrait duo stacks');
  const landscape = collageCells('duo', 390, 200, 4);
  assert.equal(landscape[1].y, 0);
  assert.ok(landscape[1].x > 0, 'landscape duo side by side');
  assert.deepEqual(collageCells('single', 390, 370), [{ x: 0, y: 0, w: 390, h: 370 }]);
  assert.deepEqual(collageCells('quad', 0, 0), [{ x: 0, y: 0, w: 0, h: 0 }]);
});

test('planCollage: order, dedupe, cap at layout count', () => {
  const { items, dropped } = planCollage([asset(2), asset(1), asset(2), { width: 1 }, asset(3), asset(4)], 'trio');
  assert.deepEqual(items.map((i) => i.uri), ['file:///p2.jpg', 'file:///p1.jpg', 'file:///p3.jpg']);
  assert.equal(dropped, 3);
  assert.equal(planCollage(null, 'duo').items.length, 0);
  assert.equal(planCollage([asset(1), asset(2)], 'single').items.length, 1);
});

test('collageStatus: missing photos block, ready when full, single always ready', () => {
  const missing = collageStatus('quad', [asset(1), asset(2)]);
  assert.equal(missing.ready, false);
  assert.equal(missing.missing, 2);
  assert.match(missing.text, /还差 2 张/);
  const ready = collageStatus('duo', [asset(1), asset(2), asset(3)]);
  assert.equal(ready.ready, true);
  assert.equal(ready.have, 2);
  assert.match(ready.text, /PDF \/ SVG 仍是单张/);
  assert.equal(collageStatus('single', []).ready, true);
  assert.equal(collageStatus('bogus', []).ready, true);
});

test('collageBatchNote: only when a collage is active', () => {
  assert.equal(collageBatchNote('single'), '');
  assert.match(collageBatchNote('trio'), /三图拼贴已暂时收起/);
});

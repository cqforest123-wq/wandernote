// Map Photo pending-request ("采集待办") tests.
// Run on the build machine:  node scripts/mapPhotoPendingTests.mjs
// Covers lib/mapPhoto/pendingRequests.js: coordinate validation,
// 0.01-deg dedup, corrupt-entry tolerance, and export shaping.
// The build machine script mirrors the same rules in Python
// (scripts/test_build_requested_regions.py).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-pending-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/pendingRequests.js'), path.join(tmp, 'pendingRequests.mjs'));
const {
  validateCenter, pendingRequestKey, bboxForPendingRequest,
  normalizePendingRequests, buildRequestsExport,
} = await import(path.join(tmp, 'pendingRequests.mjs'));

test('validateCenter: good centres pass, bad ones explain why', () => {
  assert.equal(validateCenter({ lat: 29.56, lng: 106.55 }).ok, true);
  assert.equal(validateCenter({ lat: -33.92, lng: 18.42 }).ok, true);
  assert.equal(validateCenter(null).ok, false);
  assert.equal(validateCenter({ lat: 'x', lng: 1 }).ok, false);
  assert.equal(validateCenter({ lat: NaN, lng: 1 }).ok, false);
  assert.equal(validateCenter({ lat: 91, lng: 1 }).ok, false);
  assert.equal(validateCenter({ lat: 1, lng: 181 }).ok, false);
  // Window would spill past the pole / antimeridian.
  assert.equal(validateCenter({ lat: 89.99, lng: 1 }).ok, false);
  assert.equal(validateCenter({ lat: 1, lng: 179.99 }).ok, false);
});

test('key + bbox: 0.01 dedup key, 0.16x0.12 window', () => {
  assert.equal(pendingRequestKey({ lat: 29.563, lng: 106.554 }), '29.56,106.55');
  const bbox = bboxForPendingRequest({ lat: 30, lng: 100 });
  assert.deepEqual(bbox.map((v) => +v.toFixed(4)), [99.92, 29.94, 100.08, 30.06]);
});

test('normalize: drops invalid, dedupes near-identical, normalises fields', () => {
  const { requests, dropped, duplicates } = normalizePendingRequests([
    { center: { lat: 29.563, lng: 106.554 }, label: '重庆', requestedAt: 1 },
    { center: { lat: 29.561, lng: 106.552 }, label: 'dup' }, // same 0.01 key
    { center: { lat: 999, lng: 0 }, label: 'bad' },
    null,
    { center: { lat: 48.85, lng: 2.35 } },
  ]);
  assert.equal(requests.length, 2);
  assert.equal(duplicates, 1);
  assert.equal(dropped.length, 2);
  assert.equal(requests[0].id, '29.56,106.55');
  assert.equal(requests[1].label, '');
  assert.equal(requests[1].requestedAt, null);
});

test('normalize: non-array input is an empty list, never a throw', () => {
  assert.deepEqual(normalizePendingRequests(undefined).requests, []);
  assert.deepEqual(normalizePendingRequests('junk').requests, []);
});

test('buildRequestsExport: versioned doc, skipped counts reported', () => {
  const { doc, dropped, duplicates } = buildRequestsExport([
    { center: { lat: 29.56, lng: 106.55 }, label: 'A' },
    { center: { lat: 29.56, lng: 106.55 }, label: 'A2' },
    { center: { lat: -999, lng: 0 } },
  ], '2026-12-13T00:00:00.000Z');
  assert.equal(doc.version, 1);
  assert.equal(doc.exportedAt, '2026-12-13T00:00:00.000Z');
  assert.equal(doc.requests.length, 1);
  assert.equal(duplicates, 1);
  assert.equal(dropped.length, 1);
});

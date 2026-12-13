// Map Photo batch-export tests (2026-12-13 batch).
// Run on the build machine:  node scripts/mapPhotoBatchTests.mjs
// Covers lib/mapPhoto/batchExport.js: pick planning (dedupe/cap),
// batch file names, up-front disk estimate, sequential runner with
// per-photo failure isolation + cancellation, and the summary text.
// The per-photo worker (preview swap + capture + exportGuard checks)
// is wired in screens/MapPhoto/MapPhotoScreen.js and faked here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-batch-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/batchExport.js'), path.join(tmp, 'batchExport.mjs'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/exportGuard.js'), path.join(tmp, 'exportGuard.mjs'));
const {
  MAX_BATCH_PHOTOS, planBatch, batchFileName, batchRequiredFreeBytes,
  runBatch, summarizeBatch, formatBatchSummary,
} = await import(path.join(tmp, 'batchExport.mjs'));
const { estimatePngBytes, requiredFreeBytes, formatBytes, diskCheck } =
  await import(path.join(tmp, 'exportGuard.mjs'));

const asset = (n) => ({ uri: `file:///p${n}.jpg`, width: 4000, height: 3000, fileName: `p${n}.jpg` });

test('planBatch: order kept, indexes assigned, dims carried', () => {
  const { items, dropped } = planBatch([asset(3), asset(1), asset(2)]);
  assert.equal(dropped, 0);
  assert.deepEqual(items.map((i) => i.uri), ['file:///p3.jpg', 'file:///p1.jpg', 'file:///p2.jpg']);
  assert.deepEqual(items.map((i) => i.index), [0, 1, 2]);
  assert.equal(items[0].width, 4000);
});

test('planBatch: duplicates and uri-less entries dropped and counted', () => {
  const { items, dropped } = planBatch([asset(1), asset(1), { width: 1 }, null, asset(2)]);
  assert.equal(items.length, 2);
  assert.equal(dropped, 3);
});

test('planBatch: capped at MAX, overflow counted as dropped', () => {
  const many = Array.from({ length: MAX_BATCH_PHOTOS + 5 }, (_, i) => asset(i));
  const { items, dropped } = planBatch(many);
  assert.equal(items.length, MAX_BATCH_PHOTOS);
  assert.equal(dropped, 5);
  assert.equal(planBatch([]).items.length, 0);
  assert.equal(planBatch(null).items.length, 0);
});

test('batchFileName: zero-padded, sorts together', () => {
  assert.equal(batchFileName('2026-12-13', 0, 3), 'map-photo-2026-12-13-01.png');
  assert.equal(batchFileName('2026-12-13', 19, 20), 'map-photo-2026-12-13-20.png');
  assert.equal(batchFileName('s', 4, 100), 'map-photo-s-005.png');
});

test('batchRequiredFreeBytes: saved copies accumulate + one working set', () => {
  const est = estimatePngBytes(2880, 3840);
  const req = requiredFreeBytes(2880, 3840);
  assert.equal(batchRequiredFreeBytes(est, req, 1), est + req);
  assert.equal(batchRequiredFreeBytes(est, req, 10), est * 10 + req);
  assert.equal(batchRequiredFreeBytes(est, req, 0), 0);
  // A phone that passes the single-export check can still be short
  // for a batch - that is the point of checking up front.
  const free = req + est * 2;
  assert.equal(diskCheck(free, req).ok, true);
  assert.equal(diskCheck(free, batchRequiredFreeBytes(est, req, 10)).ok, false);
});

test('runBatch: sequential, progress before/after each, results pass through', async () => {
  const { items } = planBatch([asset(1), asset(2), asset(3)]);
  const order = [];
  const progress = [];
  const results = await runBatch(items, async (item) => {
    order.push(item.index);
    return { savedUri: `out-${item.index}.png`, levelLabel: '4K', fileSize: 100 };
  }, { onProgress: (p) => progress.push({ ...p }) });
  assert.deepEqual(order, [0, 1, 2]);
  assert.equal(results.every((r) => r.ok), true);
  assert.equal(results[1].savedUri, 'out-1.png');
  assert.equal(progress[0].current, 0);
  assert.equal(progress[progress.length - 1].done, 3);
  assert.equal(progress[progress.length - 1].ok, 3);
});

test('runBatch: one failure does not stop the batch', async () => {
  const { items } = planBatch([asset(1), asset(2), asset(3)]);
  const results = await runBatch(items, async (item) => {
    if (item.index === 1) throw new Error('保存的文件是空的（0 字节）');
    return { levelLabel: '2K', fileSize: 50 };
  });
  assert.deepEqual(results.map((r) => r.ok), [true, false, true]);
  assert.match(results[1].error, /0 字节/);
  const s = summarizeBatch(results);
  assert.equal(s.ok, 2);
  assert.equal(s.failed.length, 1);
  assert.equal(s.failed[0].index, 1);
  assert.equal(s.totalBytes, 100);
  assert.deepEqual(s.levels, { '2K': 2 });
});

test('runBatch: cancel skips the rest, skipped is not failed', async () => {
  const { items } = planBatch([asset(1), asset(2), asset(3), asset(4)]);
  let calls = 0;
  const results = await runBatch(items, async () => {
    calls += 1;
    return { levelLabel: '4K', fileSize: 10 };
  }, { shouldStop: () => calls >= 2 });
  assert.equal(calls, 2);
  assert.deepEqual(results.map((r) => r.ok), [true, true, false, false]);
  assert.equal(results[2].skipped, true);
  const s = summarizeBatch(results);
  assert.equal(s.ok, 2);
  assert.equal(s.skipped, 2);
  assert.equal(s.failed.length, 0);
});

test('formatBatchSummary: counts, levels, bytes, named failures', () => {
  const results = [
    { index: 0, ok: true, levelLabel: '4K', fileSize: 12 * 1024 * 1024 },
    { index: 1, ok: false, error: '空间不够' },
    { index: 2, ok: true, levelLabel: '2K', fileSize: 4 * 1024 * 1024 },
    { index: 3, ok: false, skipped: true, error: '已取消，未导出' },
  ];
  const text = formatBatchSummary(summarizeBatch(results), formatBytes);
  assert.match(text, /成功 2 \/ 共 4 张/);
  assert.match(text, /4K 1 张/);
  assert.match(text, /2K 1 张/);
  assert.match(text, /16\.0 MB/);
  assert.match(text, /跳过 1 张/);
  assert.match(text, /第 2 张失败：空间不够/);
});

test('summarizeBatch: silently clamped captures counted, not overclaimed', () => {
  const results = [
    { index: 0, ok: true, levelLabel: '4K', level: { target: { w: 2880 } }, actualSize: { w: 1206, h: 1608 }, fileSize: 10 },
    { index: 1, ok: true, levelLabel: '4K', level: { target: { w: 2880 } }, actualSize: { w: 2880, h: 3840 }, fileSize: 10 },
    { index: 2, ok: true, levelLabel: '2K', fileSize: 10 },
  ];
  const s = summarizeBatch(results);
  assert.equal(s.clamped, 1);
  const text = formatBatchSummary(s, formatBytes);
  assert.match(text, /导出档位：4K 2 张，2K 1 张/);
  assert.match(text, /其中 1 张实际尺寸低于目标档位/);
});

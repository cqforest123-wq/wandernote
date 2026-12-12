// Map Photo export-guard tests (2026-12-12 batch).
// Run on the build machine:  node scripts/mapPhotoExportGuardTests.mjs
// Covers lib/mapPhoto/exportGuard.js: PNG size estimate, disk pre-check,
// capture timeout + level fallback, Photos permission decisions, and
// saved-file verification. All pure logic with injected fakes - the real
// expo APIs are wired in screens/MapPhoto/MapPhotoScreen.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-export-guard-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/exportGuard.js'), path.join(tmp, 'exportGuard.mjs'));
const {
  estimatePngBytes, requiredFreeBytes, formatBytes, diskCheck, diskShortMessage,
  withTimeout, captureWithFallback, photosPermissionDecision, verifySavedFile,
} = await import(path.join(tmp, 'exportGuard.mjs'));

test('estimate: 4K 3:4 in a sane range, invalid dims give 0', () => {
  const est = estimatePngBytes(2880, 3840);
  assert.ok(est > 10 * 1024 * 1024 && est < 20 * 1024 * 1024, `est=${est}`);
  assert.equal(estimatePngBytes(0, 100), 0);
  assert.equal(estimatePngBytes(NaN, 100), 0);
  assert.equal(requiredFreeBytes(2880, 3840), est * 2);
});

test('diskCheck: enough / short / unknown never blocks', () => {
  assert.equal(diskCheck(500 * 1024 * 1024, 30 * 1024 * 1024).ok, true);
  const short = diskCheck(10 * 1024 * 1024, 30 * 1024 * 1024);
  assert.equal(short.ok, false);
  assert.match(diskShortMessage(short), /空间不够/);
  assert.match(diskShortMessage(short), /PDF \/ SVG/);
  assert.equal(diskCheck(null, 30 * 1024 * 1024).ok, true);
  assert.equal(diskCheck(NaN, 30 * 1024 * 1024).ok, true);
  assert.equal(diskCheck(0, 0).ok, true);
});

test('formatBytes: MB/GB/unknown', () => {
  assert.equal(formatBytes(1536 * 1024), '1.5 MB');
  assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.5 GB');
  assert.equal(formatBytes(null), '未知');
});

test('withTimeout: resolves fast, rejects slow with label', async () => {
  assert.equal(await withTimeout(async () => 'ok', 1000, 'x'), 'ok');
  await assert.rejects(
    withTimeout(() => new Promise((r) => setTimeout(r, 200)), 30, '4K 抓取'),
    /4K 抓取超时/,
  );
  await assert.rejects(withTimeout(async () => { throw new Error('boom'); }, 1000, 'x'), /boom/);
});

const LEVELS = [
  { label: '4K', target: { w: 2880, h: 3840 }, pixelRatio: 9 },
  { label: '2K', target: { w: 1440, h: 1920 }, pixelRatio: 4.5 },
  { label: '3 倍', target: { w: 960, h: 1280 }, pixelRatio: 3 },
];

test('captureWithFallback: first success wins, no attempts recorded', async () => {
  const r = await captureWithFallback(LEVELS, async (lv) => `mem://${lv.label}.png`, 1000);
  assert.equal(r.level.label, '4K');
  assert.equal(r.attempts.length, 0);
});

test('captureWithFallback: hung 4K times out and falls to 2K', async () => {
  const r = await captureWithFallback(LEVELS, async (lv) => {
    if (lv.label === '4K') return new Promise((res) => setTimeout(() => res('late'), 300));
    return `mem://${lv.label}.png`;
  }, 40);
  assert.equal(r.level.label, '2K');
  assert.equal(r.attempts.length, 1);
  assert.match(r.attempts[0].error, /超时/);
});

test('captureWithFallback: all levels fail -> throws with attempts', async () => {
  await assert.rejects(
    captureWithFallback(LEVELS, async () => { throw new Error('no mem'); }, 1000),
    (e) => e.attempts.length === 3 && /no mem/.test(e.message),
  );
  await assert.rejects(
    captureWithFallback(LEVELS, async () => null, 1000),
    /没有返回文件/,
  );
});

test('photosPermissionDecision: granted/limited save, denials explain', () => {
  assert.equal(photosPermissionDecision({ granted: true }).canSave, true);
  assert.equal(photosPermissionDecision({ granted: false, accessPrivileges: 'limited' }).canSave, true);
  const perm = photosPermissionDecision({ granted: false, canAskAgain: false });
  assert.equal(perm.canSave, false);
  assert.match(perm.note, /系统设置/);
  const soft = photosPermissionDecision({ granted: false, canAskAgain: true });
  assert.equal(soft.canSave, false);
  assert.doesNotMatch(soft.note, /系统设置/);
  assert.equal(photosPermissionDecision(null).canSave, false);
});

test('verifySavedFile: exists+size ok, missing/zero rejected', () => {
  assert.deepEqual(verifySavedFile({ exists: true, size: 123 }), { ok: true, size: 123 });
  assert.equal(verifySavedFile({ exists: false, size: 0 }).ok, false);
  assert.equal(verifySavedFile({ exists: true, size: 0 }).ok, false);
  assert.equal(verifySavedFile(null).ok, false);
});

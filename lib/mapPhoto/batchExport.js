// Batch PNG export planning + runner for Map Photo (2026-12-13 batch).
// Pure logic, no expo imports: the screen injects the real per-photo
// worker (swap preview photo -> wait for render -> captureWithFallback
// -> disk/verify/Photos guards from exportGuard.js) so sequencing,
// failure isolation, cancellation and the summary are testable in Node.
//
// Why: single export already had every guard; batch must not become a
// second, weaker pipeline. runBatch therefore only sequences the same
// worker the single-export button uses, one photo at a time (capture
// reads the on-screen preview, and parallel 4K captures would blow the
// memory budget the fallback levels exist to protect). A failed photo
// is recorded and the batch continues; nothing here claims a photo
// succeeded - that verdict stays with the worker's verifySavedFile.

// One batch is capped so a stray "select all" cannot queue hundreds of
// 4K captures (each is tens of MB and seconds of memory pressure).
export const MAX_BATCH_PHOTOS = 20;

// Turn ImagePicker assets into a batch plan: keep picker order, drop
// entries without a uri, drop exact duplicate uris (same photo picked
// twice would export the identical frame twice), cap at MAX. Returns
// { items, dropped } where dropped counts everything not planned, so
// the UI can say so instead of silently exporting fewer.
export function planBatch(assets, max = MAX_BATCH_PHOTOS) {
  const items = [];
  const seen = new Set();
  let dropped = 0;
  for (const a of assets || []) {
    if (!a?.uri || seen.has(a.uri)) { dropped += 1; continue; }
    if (items.length >= max) { dropped += 1; continue; }
    seen.add(a.uri);
    items.push({
      index: items.length,
      uri: a.uri,
      width: a.width || 0,
      height: a.height || 0,
      fileName: a.fileName || '',
    });
  }
  return { items, dropped };
}

// map-photo-<stamp>-01.png .. -20.png: same stamp for the whole batch
// so the files sort together in the export dir / Photos.
export function batchFileName(stamp, index, total) {
  const width = Math.max(2, String(total).length);
  return `map-photo-${stamp}-${String(index + 1).padStart(width, '0')}.png`;
}

// Free space a batch needs up front: every saved PNG stays on disk
// (export dir + Photos copy), plus the single-export working set
// (tmp capture + copy coexisting) for the photo in flight.
// estimateOne/requiredOne come from exportGuard so the per-photo
// numbers can never drift from the single-export guard.
export function batchRequiredFreeBytes(estimateOne, requiredOne, count) {
  if (!Number.isFinite(count) || count <= 0) return 0;
  return estimateOne * count + requiredOne;
}

// Run worker(item) sequentially. onProgress({done,total,ok,failed,
// current}) fires before each item and after each settles.
// shouldStop() is polled between items: remaining items are recorded
// as skipped, never as failures. Worker results pass through; a throw
// becomes { ok:false, error } for that item only.
export async function runBatch(items, worker, opts = {}) {
  const results = [];
  const total = items.length;
  let ok = 0;
  let failed = 0;
  const report = (current) => {
    if (opts.onProgress) {
      opts.onProgress({ done: results.length, total, ok, failed, current });
    }
  };
  for (const item of items) {
    if (opts.shouldStop && opts.shouldStop()) {
      results.push({ index: item.index, ok: false, skipped: true, error: '已取消，未导出' });
      continue;
    }
    report(item.index);
    try {
      const r = await worker(item);
      ok += 1;
      results.push({ index: item.index, ok: true, ...r });
    } catch (e) {
      failed += 1;
      results.push({ index: item.index, ok: false, error: e?.message || String(e) });
    }
    report(item.index);
  }
  return results;
}

export function summarizeBatch(results) {
  const summary = {
    total: results.length,
    ok: 0,
    failed: [],
    skipped: 0,
    totalBytes: 0,
    levels: {},
    clamped: 0,
  };
  for (const r of results) {
    if (r.ok) {
      summary.ok += 1;
      if (Number.isFinite(r.fileSize)) summary.totalBytes += r.fileSize;
      if (r.levelLabel) summary.levels[r.levelLabel] = (summary.levels[r.levelLabel] || 0) + 1;
      // The OS can silently clamp the capture pixelRatio (simulator
      // 4K -> 3x); the level label alone would overclaim, same honesty
      // rule as the single-export actual-size text.
      if (r.actualSize && r.level?.target && r.actualSize.w < r.level.target.w) summary.clamped += 1;
    } else if (r.skipped) {
      summary.skipped += 1;
    } else {
      summary.failed.push({ index: r.index, error: r.error || '未知错误' });
    }
  }
  return summary;
}

// Honest one-block summary for the status line. formatBytes is injected
// from exportGuard. Failed photos are named by their 1-based position
// in the pick order with the worker's reason; skipped (cancelled) are
// counted separately from failures.
export function formatBatchSummary(summary, formatBytes) {
  const lines = [`批量导出完成：成功 ${summary.ok} / 共 ${summary.total} 张`];
  const levelParts = Object.entries(summary.levels).map(([label, n]) => `${label} ${n} 张`);
  if (levelParts.length) lines.push(`导出档位：${levelParts.join('，')}`);
  if (summary.clamped) lines.push(`其中 ${summary.clamped} 张实际尺寸低于目标档位（系统限制了抓取倍率）`);
  if (summary.totalBytes > 0) lines.push(`文件合计约 ${formatBytes(summary.totalBytes)}`);
  if (summary.skipped) lines.push(`取消后跳过 ${summary.skipped} 张（未导出）`);
  for (const f of summary.failed) {
    lines.push(`第 ${f.index + 1} 张失败：${f.error}`);
  }
  return lines.join('\n');
}

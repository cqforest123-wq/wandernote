// Export pre-checks and failure fallbacks for Map Photo (2026-12-12 batch).
// Pure logic, no expo imports: the screen injects the real APIs
// (FileSystem.getFreeDiskStorageAsync / getInfoAsync, view-shot captureRef,
// MediaLibrary permission response) so every branch is testable in Node.
//
// Why: the remaining real-device-only risks are all in export - a 4K PNG
// on a nearly full phone, a capture that hangs under memory pressure and
// leaves the button disabled forever, a permanently denied Photos
// permission with no guidance, and a "saved" message for a zero-byte
// file. Each guard below turns one of those into an honest message or an
// automatic fallback instead of a silent failure.

// Conservative PNG size estimate. A photo + line-art composite at quality 1
// lands around 0.5-1.2 bytes/pixel; use the top of that range plus slack
// so the disk pre-check errs on the side of warning early.
export function estimatePngBytes(w, h) {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 0;
  return Math.ceil(w * h * 1.2) + 1024 * 1024;
}

// Bytes that must be free before starting: the tmp capture, the copy in
// the app export dir, and the Photos save can coexist briefly.
export function requiredFreeBytes(w, h) {
  return estimatePngBytes(w, h) * 2;
}

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '未知';
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${Math.round(n)} B`;
}

// freeBytes null/undefined/NaN means the platform could not tell us -
// never block an export on a failed check.
export function diskCheck(freeBytes, neededBytes) {
  if (!Number.isFinite(freeBytes) || freeBytes < 0) return { ok: true, unknown: true };
  if (!Number.isFinite(neededBytes) || neededBytes <= 0) return { ok: true, unknown: false };
  return { ok: freeBytes >= neededBytes, unknown: false, freeBytes, neededBytes };
}

export function diskShortMessage(check) {
  return `手机剩余空间约 ${formatBytes(check.freeBytes)}，这次导出预计需要约 ${formatBytes(check.neededBytes)}，空间不够。清一点空间再试，或改用下面的 PDF / SVG 导出（文件小很多）。`;
}

// Race a promise factory against a timeout. The factory form lets the
// fallback loop start each attempt only when its turn comes.
export function withTimeout(factory, ms, label) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`${label || '操作'}超时（${Math.round(ms / 1000)} 秒没完成，可能是内存吃紧）`));
    }, ms);
    Promise.resolve()
      .then(factory)
      .then(
        (v) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(e);
        },
      );
  });
}

// Try capture levels in order (4K -> 2K -> 3x), each with its own timeout,
// so a hung 4K capture falls back instead of wedging the export button.
// capture(level) must resolve to a uri string. Returns
// { uri, level, attempts } where attempts records every failure.
export async function captureWithFallback(levels, capture, timeoutMs = 30000) {
  const attempts = [];
  for (const level of levels) {
    try {
      const uri = await withTimeout(() => capture(level), timeoutMs, `${level.label} 抓取`);
      if (!uri) throw new Error('抓取没有返回文件');
      return { uri, level, attempts };
    } catch (e) {
      attempts.push({ label: level.label, error: e?.message || String(e) });
    }
  }
  const last = attempts[attempts.length - 1];
  const err = new Error(last ? last.error : '抓取失败');
  err.attempts = attempts;
  throw err;
}

// Map an expo-media-library PermissionResponse to a save decision + the
// honest note shown in the export status. Write-only permission is enough
// to save; 'limited' still allows adding. A permanent denial
// (canAskAgain false) needs Settings guidance, not another prompt.
export function photosPermissionDecision(perm) {
  if (!perm) return { canSave: false, note: '（没拿到相册权限，只存到 App 本地目录）' };
  if (perm.granted || perm.accessPrivileges === 'limited' || perm.accessPrivileges === 'all') {
    return { canSave: true, note: '，已存到系统相册' };
  }
  if (perm.canAskAgain === false) {
    return {
      canSave: false,
      note: '（相册权限已被拒绝且不再弹窗，只存到 App 本地目录；要存相册请到系统设置里允许 WanderNote 添加照片）',
    };
  }
  return { canSave: false, note: '（未给相册权限，只存到 App 本地目录）' };
}

// A saved file only counts when it exists and is non-empty; a zero-byte
// copy must not be reported as success.
export function verifySavedFile(info) {
  if (!info || info.exists !== true) return { ok: false, reason: '文件不存在' };
  if (!Number.isFinite(info.size) || info.size <= 0) return { ok: false, reason: '文件是空的（0 字节）' };
  return { ok: true, size: info.size };
}

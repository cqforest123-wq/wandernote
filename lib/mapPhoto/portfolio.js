// Map Photo portfolio (2026-12-14 batch): the exported works that
// already live in the app-local wandernote-map-photo/ folder, listed
// so they can be re-shared or deleted without re-exporting.
// Pure logic, no React Native imports, so node tests can cover it.
// The screen does the file IO (readDirectory / getInfo / delete /
// Share); this module only classifies file names, sorts, totals and
// reconciles. Counts reconcile: total = sum of per-kind counts, and
// totalBytes = sum of per-kind bytes (unknown sizes count as 0 bytes
// and are disclosed separately, never invented).

export const PORTFOLIO_KINDS = ['png', 'pdf', 'svg', 'html'];
export const PORTFOLIO_KIND_LABEL = {
  png: 'PNG 图片', pdf: 'PDF', svg: 'SVG', html: 'HTML',
};
// How many rows the screen renders; the summary always counts all.
export const PORTFOLIO_DISPLAY_LIMIT = 60;

// Only files this feature exported count as works: map-photo-<stamp>
// .png/.pdf/.svg/.html (batch PNGs add a -NN suffix before .png).
// map-requests-export.json shares the folder but is a build-machine
// hand-off, not a work, and anything else is left alone entirely.
export function classifyExportName(name) {
  const base = String(name == null ? '' : name).split('/').pop();
  const m = /^map-photo-.+\.(png|pdf|svg|html)$/i.exec(base || '');
  return m ? m[1].toLowerCase() : null;
}

// The stamp embedded in the file name is an ISO time with ':' and '.'
// replaced by '-' (2026-12-14T03-20-30-123Z, batch adds -01 before
// the extension). Parse it back for display; mtime stays the sort key
// because copied files keep their name but not their mtime.
export function parseExportStamp(name) {
  const base = String(name == null ? '' : name).split('/').pop() || '';
  const m = /^map-photo-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})/.exec(base);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function cleanSize(size) {
  return Number.isFinite(size) && size > 0 ? Math.round(size) : null;
}

// entries: [{ name, size, modificationTime }] straight from the file
// system (size/modificationTime may be missing). Non-works and
// duplicate names are dropped and counted, never silently merged.
export function buildPortfolio(entries) {
  const seen = new Set();
  const works = [];
  let ignored = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const name = entry && typeof entry.name === 'string' ? entry.name.split('/').pop() : '';
    const kind = classifyExportName(name);
    if (!kind || seen.has(name)) { ignored += 1; continue; }
    seen.add(name);
    const stamp = parseExportStamp(name);
    const mtime = Number.isFinite(entry.modificationTime) && entry.modificationTime > 0
      ? entry.modificationTime : null;
    works.push({
      name,
      kind,
      size: cleanSize(entry.size),
      // Sort/display time: real mtime first, embedded stamp as the
      // fallback, null when neither is known (sorted last).
      time: mtime != null ? mtime * (mtime < 1e12 ? 1000 : 1)
        : (stamp ? stamp.getTime() : null),
      stampTime: stamp ? stamp.getTime() : null,
    });
  }
  works.sort((a, b) => {
    if (a.time == null && b.time == null) return b.name.localeCompare(a.name);
    if (a.time == null) return 1;
    if (b.time == null) return -1;
    return b.time - a.time || b.name.localeCompare(a.name);
  });
  const byKind = {};
  for (const kind of PORTFOLIO_KINDS) byKind[kind] = { count: 0, bytes: 0 };
  let totalBytes = 0;
  let unknownSize = 0;
  for (const work of works) {
    byKind[work.kind].count += 1;
    if (work.size == null) unknownSize += 1;
    else { byKind[work.kind].bytes += work.size; totalBytes += work.size; }
  }
  const kindCount = PORTFOLIO_KINDS.reduce((n, k) => n + byKind[k].count, 0);
  const kindBytes = PORTFOLIO_KINDS.reduce((n, k) => n + byKind[k].bytes, 0);
  return {
    works,
    total: works.length,
    totalBytes,
    byKind,
    unknownSize,
    ignored,
    reconciles: kindCount === works.length && kindBytes === totalBytes,
  };
}

// Local-time display for a work; unknown time says so instead of
// printing epoch or today.
export function formatPortfolioTime(time) {
  if (!Number.isFinite(time)) return '时间未知';
  const d = new Date(time);
  if (Number.isNaN(d.getTime())) return '时间未知';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// One-line summary with the reconciliation built in: per-kind counts
// only for kinds that exist, unknown sizes disclosed.
export function portfolioSummaryText(portfolio, formatBytes) {
  if (!portfolio || !portfolio.total) return '作品集是空的：导出 PNG / PDF / SVG / HTML 后会出现在这里。';
  const parts = PORTFOLIO_KINDS
    .filter((k) => portfolio.byKind[k].count > 0)
    .map((k) => `${PORTFOLIO_KIND_LABEL[k]} ${portfolio.byKind[k].count} 件`);
  const size = typeof formatBytes === 'function'
    ? formatBytes(portfolio.totalBytes) : `${portfolio.totalBytes} B`;
  const unknown = portfolio.unknownSize
    ? `（${portfolio.unknownSize} 件大小未知，未计入）` : '';
  return `共 ${portfolio.total} 件（${parts.join(' · ')}），合计 ${size}${unknown}。`;
}

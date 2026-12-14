// Map Photo portfolio tests (2026-12-14 batch).
// Run on the build machine:  node scripts/mapPhotoPortfolioTests.mjs
// Covers lib/mapPhoto/portfolio.js: file-name classification (works
// vs the requests hand-off vs foreign files), stamp parsing, sort,
// per-kind totals and the reconciliation invariant.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-portfolio-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/portfolio.js'), path.join(tmp, 'portfolio.mjs'));
const {
  PORTFOLIO_DISPLAY_LIMIT, classifyExportName, parseExportStamp,
  buildPortfolio, formatPortfolioTime, portfolioSummaryText,
} = await import(path.join(tmp, 'portfolio.mjs'));

test('classifies only exported works, requests JSON is not a work', () => {
  assert.equal(classifyExportName('map-photo-2026-12-14T03-20-30-123Z.png'), 'png');
  assert.equal(classifyExportName('map-photo-2026-12-14T03-20-30-123Z-01.png'), 'png');
  assert.equal(classifyExportName('map-photo-2026-12-14T03-20-30-123Z.pdf'), 'pdf');
  assert.equal(classifyExportName('map-photo-2026-12-14T03-20-30-123Z.svg'), 'svg');
  assert.equal(classifyExportName('map-photo-2026-12-14T03-20-30-123Z.HTML'), 'html');
  assert.equal(classifyExportName('map-requests-export.json'), null);
  assert.equal(classifyExportName('IMG_0001.png'), null);
  assert.equal(classifyExportName('map-photo-notes.txt'), null);
  assert.equal(classifyExportName(''), null);
  assert.equal(classifyExportName(null), null);
  assert.equal(classifyExportName('/docs/wandernote-map-photo/map-photo-a.png'), 'png');
});

test('parses the embedded stamp, batch suffix included', () => {
  const d = parseExportStamp('map-photo-2026-12-14T03-20-30-123Z-07.png');
  assert.equal(d.toISOString(), '2026-12-14T03:20:30.000Z');
  assert.equal(parseExportStamp('map-photo-final.png'), null);
  assert.equal(parseExportStamp('other.png'), null);
});

test('totals reconcile across kinds, foreign and duplicate files ignored', () => {
  const p = buildPortfolio([
    { name: 'map-photo-2026-12-14T01-00-00-000Z.png', size: 3000000, modificationTime: 100 },
    { name: 'map-photo-2026-12-14T02-00-00-000Z-01.png', size: 2000000, modificationTime: 200 },
    { name: 'map-photo-2026-12-14T02-00-00-000Z.pdf', size: 500000, modificationTime: 300 },
    { name: 'map-photo-2026-12-14T02-00-00-000Z.svg', size: 40000, modificationTime: 400 },
    { name: 'map-photo-2026-12-14T02-00-00-000Z.html', size: 60000, modificationTime: 500 },
    { name: 'map-requests-export.json', size: 1234, modificationTime: 600 },
    { name: 'random.png', size: 999, modificationTime: 700 },
    { name: 'map-photo-2026-12-14T01-00-00-000Z.png', size: 1, modificationTime: 800 },
  ]);
  assert.equal(p.total, 5);
  assert.equal(p.ignored, 3);
  assert.equal(p.totalBytes, 5600000);
  assert.deepEqual(
    Object.fromEntries(Object.entries(p.byKind).map(([k, v]) => [k, v.count])),
    { png: 2, pdf: 1, svg: 1, html: 1 },
  );
  assert.equal(p.byKind.png.bytes, 5000000);
  assert.equal(p.reconciles, true);
  // Newest first by mtime.
  assert.equal(p.works[0].kind, 'html');
  assert.equal(p.works[p.works.length - 1].size, 3000000);
});

test('unknown sizes are disclosed, never invented as zero-byte works', () => {
  const p = buildPortfolio([
    { name: 'map-photo-a.png', size: 1000, modificationTime: 10 },
    { name: 'map-photo-b.png', modificationTime: 20 },
    { name: 'map-photo-c.pdf', size: -5, modificationTime: 30 },
    { name: 'map-photo-d.svg', size: NaN, modificationTime: 40 },
  ]);
  assert.equal(p.total, 4);
  assert.equal(p.unknownSize, 3);
  assert.equal(p.totalBytes, 1000);
  assert.equal(p.reconciles, true);
  assert.match(portfolioSummaryText(p, (n) => `${n} B`), /3 件大小未知，未计入/);
});

test('mtime seconds and stamp fallback both sort, timeless last', () => {
  const p = buildPortfolio([
    { name: 'map-photo-2026-01-01T00-00-00-000Z.png', size: 1 },
    { name: 'map-photo-2026-06-01T00-00-00-000Z.png', size: 1 },
    { name: 'map-photo-final.png', size: 1 },
    // mtime in seconds (expo getInfo) newer than both stamps.
    { name: 'map-photo-old.png', size: 1, modificationTime: Date.UTC(2026, 11, 14) / 1000 },
  ]);
  assert.deepEqual(p.works.map((w) => w.name), [
    'map-photo-old.png',
    'map-photo-2026-06-01T00-00-00-000Z.png',
    'map-photo-2026-01-01T00-00-00-000Z.png',
    'map-photo-final.png',
  ]);
  assert.equal(p.works[3].time, null);
});

test('empty and garbage input stay empty and reconciled', () => {
  for (const input of [[], null, undefined, 'x', [null, {}, { name: 3 }]]) {
    const p = buildPortfolio(input);
    assert.equal(p.total, 0);
    assert.equal(p.totalBytes, 0);
    assert.equal(p.reconciles, true);
  }
  assert.match(portfolioSummaryText(buildPortfolio([])), /作品集是空的/);
});

test('summary text counts every kind present and only those', () => {
  const p = buildPortfolio([
    { name: 'map-photo-a.png', size: 1048576, modificationTime: 1 },
    { name: 'map-photo-b.png', size: 1048576, modificationTime: 2 },
    { name: 'map-photo-c.svg', size: 1024, modificationTime: 3 },
  ]);
  const text = portfolioSummaryText(p, (n) => `${(n / 1048576).toFixed(1)} MB`);
  assert.equal(text, '共 3 件（PNG 图片 2 件 · SVG 1 件），合计 2.0 MB。');
  assert.equal(PORTFOLIO_DISPLAY_LIMIT, 60);
});

test('time formatting is local and honest about unknown', () => {
  assert.equal(formatPortfolioTime(null), '时间未知');
  assert.equal(formatPortfolioTime(NaN), '时间未知');
  const t = new Date(2026, 11, 14, 9, 5).getTime();
  assert.equal(formatPortfolioTime(t), '2026-12-14 09:05');
});

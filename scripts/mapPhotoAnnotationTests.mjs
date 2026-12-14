// Map Photo custom annotation tests (2026-12-14, serial round 20 batch 6).
// Run on the build machine:  node scripts/mapPhotoAnnotationTests.mjs
// Covers lib/mapPhoto/annotations.js (normalize / add / remove /
// rename / layout) plus source guards that preview and export draw
// the same layout, so PNG / SVG / HTML-PDF cannot drift.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-annotations-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/annotations.js'), path.join(tmp, 'annotations.mjs'));
const {
  MAX_ANNOTATIONS, MAX_ANNOTATION_TITLE, ANNOTATION_DOT_COLOR,
  normalizeAnnotationTitle, normalizeAnnotations, addAnnotation,
  removeAnnotation, renameAnnotation, annotationLayout, annotationSummaryText,
} = await import(path.join(tmp, 'annotations.mjs'));

test('limits and dot colour are the documented ones', () => {
  assert.equal(MAX_ANNOTATIONS, 12);
  assert.equal(MAX_ANNOTATION_TITLE, 24);
  assert.equal(ANNOTATION_DOT_COLOR, '#FFC107');
});

test('normalize drops junk, clamps positions, dedupes ids, caps count', () => {
  assert.deepEqual(normalizeAnnotations(null), []);
  assert.deepEqual(normalizeAnnotations('nope'), []);
  const out = normalizeAnnotations([
    { id: 'a', title: '  观景台  ', relX: 1.4, relY: -0.2 },
    { id: 'a', title: '重复 id', relX: 0.5, relY: 0.5 },
    { title: '', relX: 0.5, relY: 0.5 },
    { title: '坏坐标', relX: NaN, relY: 0.5 },
    { title: '无 id', relX: 0.25, relY: 0.75 },
    null,
    'junk',
  ]);
  assert.deepEqual(out, [
    { id: 'a', title: '观景台', relX: 1, relY: 0 },
    { id: 'annotation-2', title: '无 id', relX: 0.25, relY: 0.75 },
  ]);
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, title: `点${i}`, relX: 0.1, relY: 0.1 }));
  assert.equal(normalizeAnnotations(many).length, MAX_ANNOTATIONS);
});

test('add reports empty title / bad position / full instead of failing mute', () => {
  assert.equal(addAnnotation([], { title: '   ', relX: 0.5, relY: 0.5 }).reason, 'empty-title');
  assert.equal(addAnnotation([], { title: 'x', relX: Infinity, relY: 0.5 }).reason, 'invalid-position');
  const full = Array.from({ length: MAX_ANNOTATIONS }, (_, i) => ({ id: `f${i}`, title: `点${i}`, relX: 0.1, relY: 0.1 }));
  const r = addAnnotation(full, { title: '多一个', relX: 0.5, relY: 0.5 });
  assert.equal(r.added, false);
  assert.equal(r.reason, 'full');
  assert.equal(r.list.length, MAX_ANNOTATIONS);
});

test('add truncates overlong titles and flags it; ids stay unique', () => {
  const long = '标'.repeat(30);
  const r1 = addAnnotation([], { title: long, relX: 0.2, relY: 0.3 });
  assert.equal(r1.added, true);
  assert.equal(r1.truncated, true);
  assert.equal(r1.list[0].title.length, MAX_ANNOTATION_TITLE);
  const r2 = addAnnotation(r1.list, { id: r1.list[0].id, title: '第二个', relX: 0.4, relY: 0.4 });
  assert.equal(r2.added, true);
  assert.notEqual(r2.list[1].id, r2.list[0].id);
  assert.equal(normalizeAnnotationTitle('  a   b  '), 'a b');
});

test('remove and rename report what actually happened', () => {
  const list = [
    { id: 'a', title: '观景台', relX: 0.2, relY: 0.2 },
    { id: 'b', title: '营地', relX: 0.8, relY: 0.8 },
  ];
  const removed = removeAnnotation(list, 'a');
  assert.equal(removed.removed, true);
  assert.deepEqual(removed.list.map((x) => x.id), ['b']);
  assert.equal(removeAnnotation(list, 'nope').removed, false);
  const renamed = renameAnnotation(list, 'b', '  湖边营地 ');
  assert.equal(renamed.renamed, true);
  assert.equal(renamed.list[1].title, '湖边营地');
  assert.equal(renameAnnotation(list, 'b', '  ').reason, 'empty-title');
  assert.equal(renameAnnotation(list, 'nope', 'x').reason, 'not-found');
});

test('layout is relative, camera-shifted, and flips labels at the right edge', () => {
  const list = [
    { id: 'l', title: '左边', relX: 0.25, relY: 0.5 },
    { id: 'r', title: '右边', relX: 0.9, relY: 0.5 },
  ];
  const at360 = annotationLayout(list, { mapWidth: 360, mapHeight: 200, mapOffsetY: 10 });
  assert.deepEqual(
    at360.map((a) => [a.x, a.y, a.labelX, a.labelY, a.anchor]),
    [[90, 110, 100, 114, 'start'], [324, 110, 314, 114, 'end']],
  );
  // Same fractions at double size land at double pixels (export scale).
  const at720 = annotationLayout(list, { mapWidth: 720, mapHeight: 400, mapOffsetY: 20 });
  assert.equal(at720[0].x, at360[0].x * 2);
  assert.equal(at720[0].y, at360[0].y * 2);
  assert.deepEqual(annotationLayout(null, { mapWidth: 360, mapHeight: 200 }), []);
  assert.equal(annotationSummaryText([]), '还没有自定义标注。');
  assert.ok(annotationSummaryText(list).includes('共 2 个'));
});

test('exporter draws annotations through the shared layout, titles escaped', () => {
  const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.ok(src.includes("from './annotations'"));
  assert.ok(src.includes('annotationLayout(state.annotations, { mapWidth, mapHeight, mapOffsetY })'));
  assert.ok(src.includes('escapeXml(a.title)'), 'user title must be escaped in SVG');
  assert.ok(src.includes('${annotationsSvg}'));
  // HTML/PDF embed buildMapSvg, so annotations ride along there too.
  assert.ok(src.includes('buildMapSvg(state, { includeMagazine: false, includeWatermark: false, includeScaleBar: false })'));
});

test('preview draws the same layout and the editor can add / delete / rename', () => {
  const src = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  assert.ok(src.includes("from '../../lib/mapPhoto/annotations'"));
  assert.ok(src.includes('annotationLayout(annotations, { mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY })'));
  assert.ok(src.includes('colorTheme, frameStyle, annotations, route, bbox, pinCoords'), 'export state carries annotations');
  assert.ok(src.includes('点地图添加'));
  assert.ok(src.includes('添加到红点处'));
  assert.ok(src.includes('removeAnnotation(annotations, a.id)'));
  assert.ok(src.includes('renameAnnotation(annotations, a.id, annotationTitle)'));
  assert.ok(src.includes('不是经纬度'), 'relative-position limit is stated honestly');
});

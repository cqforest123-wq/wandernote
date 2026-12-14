// Map Photo route track tests (2026-12-14, serial round 21 batch 5).
// Run on the build machine:  node scripts/mapPhotoRouteTests.mjs
// Covers lib/mapPhoto/route.js (hand points / import parsing /
// layout / length) plus source guards that preview and export draw
// the same layout, so PNG / SVG / HTML-PDF cannot drift.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-route-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/projection.js'), path.join(tmp, 'projection.mjs'));
const routeSrc = fs.readFileSync(path.join(root, 'lib/mapPhoto/route.js'), 'utf8')
  .replaceAll("from './projection'", "from './projection.mjs'");
fs.writeFileSync(path.join(tmp, 'route.mjs'), routeSrc);
const {
  MAX_ROUTE_POINTS, ROUTE_COLORS, normalizeRoute, addHandPoint,
  undoRoutePoint, capRoutePoints, parseRouteImport, routeLengthKm,
  routeLayout, routeSummaryText, resolveRouteColor,
} = await import(path.join(tmp, 'route.mjs'));

const BBOX = [113.8, 22.4, 114.2, 22.7]; // Shenzhen-ish window

test('normalize drops junk, clamps hand points, validates geo, needs 2+', () => {
  assert.equal(normalizeRoute(null), null);
  assert.equal(normalizeRoute({ source: 'hand', points: [{ relX: 0.5, relY: 0.5 }] }), null);
  const hand = normalizeRoute({
    source: 'hand',
    colorId: 'bogus',
    points: [{ relX: 1.4, relY: -0.2 }, { relX: NaN, relY: 0.5 }, null, { relX: 0.5, relY: 0.5 }],
  });
  assert.deepEqual(hand.points, [{ relX: 1, relY: 0 }, { relX: 0.5, relY: 0.5 }]);
  assert.equal(hand.colorId, 'orange');
  const geo = normalizeRoute({
    source: 'geo',
    points: [{ lat: 22.5, lng: 114.0 }, { lat: 999, lng: 114.0 }, { lat: 22.6, lng: 114.1 }],
  });
  assert.equal(geo.points.length, 2);
  assert.equal(resolveRouteColor(geo).value, '#FF6D00');
  assert.equal(ROUTE_COLORS.length, 5);
});

test('hand drawing: min step, cap, geo route replaced not mixed', () => {
  let r = addHandPoint(null, 0.1, 0.1);
  assert.equal(r.added, true);
  assert.equal(r.route.points.length, 1);
  r = addHandPoint(r.route, 0.101, 0.101);
  assert.equal(r.added, false);
  assert.equal(r.reason, 'too-close');
  r = addHandPoint(r.route, 0.5, 0.5);
  assert.equal(r.added, true);
  assert.equal(addHandPoint(r.route, NaN, 0.5).reason, 'invalid-position');
  const geo = { source: 'geo', points: [{ lat: 22.5, lng: 114 }, { lat: 22.6, lng: 114.1 }] };
  const replaced = addHandPoint(geo, 0.2, 0.2);
  assert.equal(replaced.replaced, true);
  assert.equal(replaced.route.source, 'hand');
  assert.equal(replaced.route.points.length, 1);
  const full = { source: 'hand', points: Array.from({ length: MAX_ROUTE_POINTS }, (_, i) => ({ relX: i / MAX_ROUTE_POINTS, relY: 0.5 })) };
  assert.equal(addHandPoint(full, 0.99, 0.99).reason, 'full');
  const undone = undoRoutePoint(r.route);
  assert.equal(undone.removed, true);
  assert.equal(undone.route.points.length, 1);
  assert.equal(undoRoutePoint(undone.route).route, null);
  assert.equal(undoRoutePoint(null).removed, false);
});

test('import parses GPX trkpt/rtept with skipped count', () => {
  const gpx = `<?xml version="1.0"?><gpx><trk><trkseg>
    <trkpt lat="22.5431" lon="114.0579"><ele>10</ele></trkpt>
    <trkpt lat="22.5500" lon="114.0600"/>
    <trkpt lat="bad" lon="114.0700"/>
    <rtept lat='22.5600' lon='114.0700'/>
  </trkseg></trk></gpx>`;
  const r = parseRouteImport(gpx, 'blue');
  assert.equal(r.format, 'gpx');
  assert.equal(r.skipped, 1);
  assert.equal(r.route.source, 'geo');
  assert.equal(r.route.colorId, 'blue');
  assert.deepEqual(r.route.points[0], { lat: 22.5431, lng: 114.0579 });
  assert.equal(r.route.points.length, 3);
});

test('import parses GeoJSON LineString / Feature and lat,lng lines', () => {
  const gj = JSON.stringify({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: [[114.0579, 22.5431], [114.07, 22.56]] },
  });
  const r1 = parseRouteImport(gj);
  assert.equal(r1.format, 'geojson');
  assert.deepEqual(r1.route.points[0], { lat: 22.5431, lng: 114.0579 });
  const r2 = parseRouteImport('22.5431,114.0579\n22.56, 114.07\njunk line\n114.08,22.57');
  assert.equal(r2.format, 'lines');
  assert.equal(r2.skipped, 1);
  assert.equal(r2.route.points.length, 3);
  // Unambiguous lng,lat line was swapped, not dropped or misread.
  assert.deepEqual(r2.route.points[2], { lat: 22.57, lng: 114.08 });
  assert.equal(parseRouteImport('   ').reason, 'empty');
  assert.equal(parseRouteImport('hello world').reason, 'unrecognized');
  assert.equal(parseRouteImport('22.5,114.0').reason, 'too-few');
});

test('long imports downsample to cap keeping first and last', () => {
  const many = Array.from({ length: 2000 }, (_, i) => ({ lat: 22 + i * 0.001, lng: 114 }));
  const capped = capRoutePoints(many);
  assert.equal(capped.points.length, MAX_ROUTE_POINTS);
  assert.equal(capped.sampledFrom, 2000);
  assert.deepEqual(capped.points[0], many[0]);
  assert.deepEqual(capped.points[MAX_ROUTE_POINTS - 1], many[1999]);
  const text = many.map((p) => `${p.lat},${p.lng}`).join('\n');
  const r = parseRouteImport(text);
  assert.equal(r.sampledFrom, 2000);
  assert.equal(r.route.points.length, MAX_ROUTE_POINTS);
});

test('layout: hand relative + camera shift; geo projected + outside counted', () => {
  const hand = { source: 'hand', colorId: 'green', points: [{ relX: 0.25, relY: 0.5 }, { relX: 0.75, relY: 0.5 }] };
  const lh = routeLayout(hand, { mapWidth: 400, mapHeight: 200, mapOffsetY: 10 });
  assert.equal(lh.pointsStr, '100.0,110.0 300.0,110.0');
  assert.equal(lh.color, '#00C853');
  assert.equal(lh.outsideCount, 0);
  assert.equal(lh.lengthKm, null);
  const geo = { source: 'geo', points: [{ lat: 22.55, lng: 114.0 }, { lat: 23.5, lng: 114.0 }] };
  const lg = routeLayout(geo, { mapWidth: 400, mapHeight: 200, mapOffsetY: 0, bbox: BBOX });
  assert.equal(lg.outsideCount, 1);
  assert.ok(Math.abs(lg.start.x - 200) < 0.01);
  assert.ok(lg.end.y < 0); // north of the window, drawn past the edge
  assert.equal(routeLayout(geo, { mapWidth: 400, mapHeight: 200 }), null); // no bbox, no invented position
  assert.equal(routeLayout(null, { mapWidth: 400, mapHeight: 200 }), null);
  assert.equal(routeLayout(hand, { mapWidth: 0, mapHeight: 200 }), null);
});

test('length is haversine for geo, null for hand; summary tells the口径', () => {
  const geo = { source: 'geo', points: [{ lat: 22.5, lng: 114.0 }, { lat: 22.6, lng: 114.0 }] };
  const km = routeLengthKm(geo);
  assert.ok(km > 11.0 && km < 11.2, `0.1 deg lat ~11.1km, got ${km}`);
  assert.equal(routeLengthKm({ source: 'hand', points: [{ relX: 0, relY: 0 }, { relX: 1, relY: 1 }] }), null);
  assert.match(routeSummaryText(null), /还没有路线/);
  assert.match(routeSummaryText({ source: 'hand', points: [{ relX: 0.1, relY: 0.1 }] }), /1 个点/);
  assert.match(routeSummaryText({ source: 'hand', points: [{ relX: 0, relY: 0 }, { relX: 1, relY: 1 }] }), /相对位置/);
  const lg = routeLayout(geo, { mapWidth: 400, mapHeight: 200, bbox: BBOX });
  assert.match(routeSummaryText(geo, lg), /WGS-84/);
  assert.match(routeSummaryText(geo, lg), /公里/);
});

test('preview and export draw the same routeLayout (source guard)', () => {
  const screen = fs.readFileSync(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
  const exporter = fs.readFileSync(path.join(root, 'lib/mapPhoto/exporter.js'), 'utf8');
  assert.match(screen, /from '..\/..\/lib\/mapPhoto\/route'/);
  assert.match(screen, /routeLayout\(route, \{ mapWidth: layoutW, mapHeight: mapHeightPx, mapOffsetY, bbox \}\)/);
  assert.match(screen, /route, bbox, pinCoords/); // exportState carries route + bbox
  assert.match(exporter, /from '.\/route'/);
  assert.match(exporter, /routeLayout\(state\.route, \{ mapWidth, mapHeight, mapOffsetY, bbox: state\.bbox/);
  assert.match(exporter, /routeSvg/);
});

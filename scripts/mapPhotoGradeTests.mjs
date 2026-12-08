// Slope-colouring tests (P1, 2026-12-08). Run on the build machine:
//   node scripts/mapPhotoGradeTests.mjs
// The lib files are ESM-flavoured .js (Metro/bundler style), so the harness
// copies grade.js + projection.js + the preset data files to a temp dir as
// .mjs and imports the copies - byte-identical except the extension and the
// one import specifier. No test-only fork of the logic lives here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-grade-test-'));
const copyAsMjs = (src, dest, fixImport) => {
  let s = fs.readFileSync(src, 'utf8');
  if (fixImport) s = s.replace("from './projection'", "from './projection.mjs'");
  fs.writeFileSync(path.join(tmp, dest), s);
};
copyAsMjs(path.join(root, 'lib/mapPhoto/grade.js'), 'grade.mjs', true);
copyAsMjs(path.join(root, 'lib/mapPhoto/projection.js'), 'projection.mjs', false);
for (const f of ['paris', 'cape-town', 'kilimanjaro', 'tokyo', 'chongqing', 'queenstown', 'masai-mara']) {
  copyAsMjs(path.join(root, `lib/mapPhoto/data/${f}.js`), `${f}.mjs`, false);
}
const grade = await import(path.join(tmp, 'grade.mjs'));
const { gradeRoads, gradeSegmentsToPolylines, classifyGrade, slopeLegendItems, slopeLegendLine } = grade;
const load = async (f) => (await import(path.join(tmp, `${f}.mjs`))).default;

test('classifyGrade thresholds', () => {
  assert.equal(classifyGrade(0), 'flat');
  assert.equal(classifyGrade(3.9), 'flat');
  assert.equal(classifyGrade(4), 'climb');
  assert.equal(classifyGrade(9.9), 'climb');
  assert.equal(classifyGrade(10), 'steepClimb');
  assert.equal(classifyGrade(-4), 'descent');
  assert.equal(classifyGrade(-10), 'steepDescent');
});

test('synthetic contours: uphill road climbs, along-contour road is flat', () => {
  // Dense contour vertices, like the real gdal_contour output (vertices
  // every ~50-100m along each line).
  const denseLine = (lat) => {
    const c = [];
    for (let x = -0.01; x <= 0.0101; x += 0.001) c.push([+x.toFixed(4), lat]);
    return c;
  };
  const synth = {
    type: 'FeatureCollection',
    properties: { bbox: [-0.01, -0.01, 0.01, 0.02] },
    features: [
      { type: 'Feature', properties: { kind: 'contour', elev: 0, index: false }, geometry: { type: 'LineString', coordinates: denseLine(0) } },
      { type: 'Feature', properties: { kind: 'contour', elev: 100, index: false }, geometry: { type: 'LineString', coordinates: denseLine(0.009) } },
      { type: 'Feature', properties: { kind: 'major', name: 'up', highway: 'primary' }, geometry: { type: 'LineString', coordinates: [[0, -0.004], [0, 0.004], [0, 0.013]] } },
      { type: 'Feature', properties: { kind: 'major', name: 'along', highway: 'primary' }, geometry: { type: 'LineString', coordinates: [[-0.008, 0.0045], [0.008, 0.0045]] } },
    ],
  };
  const g = gradeRoads(synth);
  assert.equal(g.hasContours, true);
  assert.ok(g.stats.gradedM > 1000, `synthetic graded length ${g.stats.gradedM}`);
  assert.ok(g.stats.climbM + g.stats.steepClimbM > 500, `uphill road grades climb, climb=${g.stats.climbM} steep=${g.stats.steepClimbM}`);
  assert.ok(g.stats.flatM > 500, `along-contour road grades flat, flat=${g.stats.flatM}`);
});

test('no contours: layer unavailable, never faked', () => {
  const g = gradeRoads({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { kind: 'major' }, geometry: { type: 'LineString', coordinates: [[0, 0], [0.01, 0.01]] } },
    ],
  });
  assert.equal(g.hasContours, false);
  assert.deepEqual(g.segments, []);
  assert.deepEqual(slopeLegendItems(g), { items: [], note: '' });
});

test('real presets: plains stay flat and muted, mountains show steep colour', async () => {
  const check = async (name, want) => {
    const d = await load(name);
    const g = gradeRoads(d);
    const st = g.stats;
    const flat = (st.flatM / st.gradedM) * 100;
    const steep = ((st.steepClimbM + st.steepDescentM) / st.gradedM) * 100;
    assert.ok(flat >= want.minFlat, `${name}: flat ${flat.toFixed(1)}% < ${want.minFlat}%`);
    assert.ok(steep <= want.maxSteep, `${name}: steep ${steep.toFixed(1)}% > ${want.maxSteep}%`);
    if (want.muted !== undefined) assert.equal(g.muted, want.muted, `${name}: muted`);
    if (want.minSteep !== undefined) assert.ok(steep >= want.minSteep, `${name}: steep ${steep.toFixed(1)}% < ${want.minSteep}%`);
  };
  await check('paris', { minFlat: 85, maxSteep: 1, muted: true });
  await check('tokyo', { minFlat: 95, maxSteep: 1, muted: true });
  await check('masai-mara', { minFlat: 99, maxSteep: 0.5, muted: true });
  await check('cape-town', { minFlat: 60, maxSteep: 15, minSteep: 2 });
  await check('kilimanjaro', { minFlat: 10, maxSteep: 70, minSteep: 10 });
  await check('chongqing', { minFlat: 55, maxSteep: 10, minSteep: 1 });
  await check('queenstown', { minFlat: 40, maxSteep: 30, minSteep: 5 });
});

test('screen projection: cape-town yields coloured polylines, muted tokyo all green', async () => {
  const ct = await load('cape-town');
  const g = gradeRoads(ct);
  const polys = gradeSegmentsToPolylines(g, ct.properties.bbox, 360, 182);
  assert.ok(polys.length > 100, `cape-town screen polylines ${polys.length}`);
  assert.ok(polys.every((p) => p.color && p.points.includes(',')));
  assert.ok(polys.some((p) => p.color === '#C62828' || p.color === '#1565C0'), 'cape-town has dark steep colours');
  const to = await load('tokyo');
  const polysTo = gradeSegmentsToPolylines(gradeRoads(to), to.properties.bbox, 360, 182);
  assert.ok(polysTo.every((p) => p.color === '#43A047'), 'muted tokyo is all flat green');
  const li = slopeLegendItems(g);
  assert.equal(li.items.length, 3);
  assert.equal(li.note, '');
  assert.ok(slopeLegendLine(g).includes('爬升'));
  const liTo = slopeLegendItems(gradeRoads(to));
  assert.equal(liTo.items.length, 1);
  assert.ok(liTo.note.includes('平坦'));
});

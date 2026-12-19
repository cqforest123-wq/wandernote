// Classic-title halo tests (2026-12-08). Run on the build machine:
//   node scripts/mapPhotoClassicHaloTests.mjs
// The lib files are ESM-flavoured .js (Metro/bundler style), so the harness
// copies exporter.js + render.js + projection.js + styles.js + presets.js +
// the preset data files to a temp dir as .mjs and imports the copies -
// byte-identical except the extension and the import specifiers.
// No test-only fork of the logic lives here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-halo-test-'));
const copyAsMjs = (src, dest, fix) => {
  let s = fs.readFileSync(src, 'utf8');
  if (fix) s = fix(s);
  fs.writeFileSync(path.join(tmp, dest), s);
};
const fixLib = (s) =>
  s
    .replaceAll("from './projection'", "from './projection.mjs'")
    .replaceAll("from './styles'", "from './styles.mjs'")
    .replaceAll("from './render'", "from './render.mjs'")
    .replaceAll("from './grade'", "from './grade.mjs'")
    .replaceAll("from './convert'", "from './convert.mjs'")
    .replaceAll("from './titleFont'", "from './titleFont.mjs'")
    .replaceAll("from './colorTheme'", "from './colorTheme.mjs'")
    .replaceAll("from './annotations'", "from './annotations.mjs'")
    .replaceAll("from './route'", "from './route.mjs'")
    .replaceAll("from './frame'", "from './frame.mjs'")
    .replaceAll("from './watermark'", "from './watermark.mjs'")
    .replaceAll("from './scaleBar'", "from './scaleBar.mjs'")
    .replaceAll("from './graticule'", "from './graticule.mjs'")
    .replaceAll("from './rangeRings'", "from './rangeRings.mjs'")
    .replaceAll("from './compass'", "from './compass.mjs'")
    .replaceAll("from './crosshair'", "from './crosshair.mjs'")
    .replaceAll("from './cornerCoords'", "from './cornerCoords.mjs'")
    .replaceAll("from './stripStack'", "from './stripStack.mjs'")
    .replaceAll("from './extentStrip'", "from './extentStrip.mjs'")
    .replaceAll("from './pinStrip'", "from './pinStrip.mjs'")
    .replaceAll("from './legendStrip'", "from './legendStrip.mjs'")
    .replaceAll("from './lengthStrip'", "from './lengthStrip.mjs'")
    .replaceAll("from './longestStrip'", "from './longestStrip.mjs'")
    .replaceAll("from './densityStrip'", "from './densityStrip.mjs'")
    .replaceAll("from './averageStrip'", "from './averageStrip.mjs'")
    .replaceAll("from './medianStrip'", "from './medianStrip.mjs'")
    .replaceAll("from './quartileStrip'", "from './quartileStrip.mjs'")
    .replaceAll("from './stddevStrip'", "from './stddevStrip.mjs'")
    .replaceAll("from './rangeStrip'", "from './rangeStrip.mjs'")
    .replaceAll("from './p90Strip'", "from './p90Strip.mjs'")
    .replaceAll("from './p10Strip'", "from './p10Strip.mjs'")
    .replaceAll("from './iqrStrip'", "from './iqrStrip.mjs'")
    .replaceAll("from './madStrip'", "from './madStrip.mjs'")
    .replaceAll("from './trimmedMeanStrip'", "from './trimmedMeanStrip.mjs'")
    .replaceAll("from './shortestStrip'", "from './shortestStrip.mjs'")
    .replaceAll("from './geometricMeanStrip'", "from './geometricMeanStrip.mjs'")
    .replaceAll("from './harmonicMeanStrip'", "from './harmonicMeanStrip.mjs'")
    .replaceAll("from './rmsStrip'", "from './rmsStrip.mjs'")
    .replaceAll("from './giniStrip'", "from './giniStrip.mjs'")
    .replaceAll("from './cvStrip'", "from './cvStrip.mjs'")
    .replaceAll("from './skewnessStrip'", "from './skewnessStrip.mjs'")
    .replaceAll("from './kurtosisStrip'", "from './kurtosisStrip.mjs'")
    .replaceAll("from './trimeanStrip'", "from './trimeanStrip.mjs'")
    .replaceAll("from './winsorizedMeanStrip'", "from './winsorizedMeanStrip.mjs'")
    .replaceAll("from './contraharmonicMeanStrip'", "from './contraharmonicMeanStrip.mjs'")
    .replaceAll("from './midhingeStrip'", "from './midhingeStrip.mjs'")
    .replaceAll("from './quartileDispersionStrip'", "from './quartileDispersionStrip.mjs'")
    .replaceAll("from './bowleySkewnessStrip'", "from './bowleySkewnessStrip.mjs'")
    .replaceAll("from './midrangeStrip'", "from './midrangeStrip.mjs'")
    .replaceAll("from './meanAbsoluteDeviationStrip'", "from './meanAbsoluteDeviationStrip.mjs'")
    .replaceAll("from './pearsonSkewnessStrip'", "from './pearsonSkewnessStrip.mjs'")
    .replaceAll("from './interquartileMeanStrip'", "from './interquartileMeanStrip.mjs'")
    .replaceAll("from './cubicMeanStrip'", "from './cubicMeanStrip.mjs'")
    .replaceAll("from './kellySkewnessStrip'", "from './kellySkewnessStrip.mjs'")
    .replaceAll("from './heronianMeanStrip'", "from './heronianMeanStrip.mjs'")
    .replaceAll("from './decileRatioStrip'", "from './decileRatioStrip.mjs'")
    .replaceAll("from './herfindahlStrip'", "from './herfindahlStrip.mjs'")
    .replaceAll("from './weightedMedianStrip'", "from './weightedMedianStrip.mjs'")
    .replaceAll("from './entropyStrip'", "from './entropyStrip.mjs'")
    .replaceAll("from './hooverStrip'", "from './hooverStrip.mjs'")
    .replaceAll("from './palmaStrip'", "from './palmaStrip.mjs'")
    .replaceAll("from './bonferroniStrip'", "from './bonferroniStrip.mjs'")
    .replaceAll("from './meanLogDeviationStrip'", "from './meanLogDeviationStrip.mjs'")
    .replaceAll("from './lSkewnessStrip'", "from './lSkewnessStrip.mjs'")
    .replaceAll("from './lKurtosisStrip'", "from './lKurtosisStrip.mjs'")
    .replaceAll("from './lCvStrip'", "from './lCvStrip.mjs'")
    .replaceAll("from './mcLooneStrip'", "from './mcLooneStrip.mjs'")
    .replaceAll("from './theilStrip'", "from './theilStrip.mjs'")
    .replaceAll("from './atkinsonStrip'", "from './atkinsonStrip.mjs'")
    .replaceAll("from './hodgesLehmannStrip'", "from './hodgesLehmannStrip.mjs'")
    .replaceAll("from './styles'", "from './styles.mjs'")
    .replaceAll("from './presets'", "from './presets.mjs'")
    .replaceAll(/from '\.\/data\/([^']+)\.js'/g, "from './$1.mjs'");
// expo-file-system / expo-print are only used by exportPdf / saveTextFile /
// exportSvgAndHtml (verified by grep: FileSystem./Print. appear nowhere in
// buildExportHtml / buildMapSvg / magazineTitleSvg / dataTitleSvg), and the
// 'expo-file-system/legacy' subpath does not resolve under plain node ESM.
// Stub them in the copy only, so the pure functions under test load as-is.
const fixExporter = (s) =>
  fixLib(s)
    .replace("import * as FileSystem from 'expo-file-system/legacy';", 'const FileSystem = {};')
    .replace("import * as Print from 'expo-print';", 'const Print = {};');
copyAsMjs(path.join(root, 'lib/mapPhoto/stripStack.js'), 'stripStack.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/exporter.js'), 'exporter.mjs', fixExporter);
copyAsMjs(path.join(root, 'lib/mapPhoto/render.js'), 'render.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/projection.js'), 'projection.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/styles.js'), 'styles.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/grade.js'), 'grade.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/convert.js'), 'convert.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/titleFont.js'), 'titleFont.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/colorTheme.js'), 'colorTheme.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/annotations.js'), 'annotations.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/route.js'), 'route.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/frame.js'), 'frame.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/watermark.js'), 'watermark.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/scaleBar.js'), 'scaleBar.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/graticule.js'), 'graticule.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/rangeRings.js'), 'rangeRings.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/compass.js'), 'compass.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/crosshair.js'), 'crosshair.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/cornerCoords.js'), 'cornerCoords.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/extentStrip.js'), 'extentStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/pinStrip.js'), 'pinStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/legendStrip.js'), 'legendStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/lengthStrip.js'), 'lengthStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/longestStrip.js'), 'longestStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/densityStrip.js'), 'densityStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/averageStrip.js'), 'averageStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/medianStrip.js'), 'medianStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/quartileStrip.js'), 'quartileStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/stddevStrip.js'), 'stddevStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/rangeStrip.js'), 'rangeStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/p90Strip.js'), 'p90Strip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/p10Strip.js'), 'p10Strip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/iqrStrip.js'), 'iqrStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/madStrip.js'), 'madStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/trimmedMeanStrip.js'), 'trimmedMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/shortestStrip.js'), 'shortestStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/geometricMeanStrip.js'), 'geometricMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/harmonicMeanStrip.js'), 'harmonicMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/rmsStrip.js'), 'rmsStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/giniStrip.js'), 'giniStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/cvStrip.js'), 'cvStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/skewnessStrip.js'), 'skewnessStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/kurtosisStrip.js'), 'kurtosisStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/trimeanStrip.js'), 'trimeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/winsorizedMeanStrip.js'), 'winsorizedMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/contraharmonicMeanStrip.js'), 'contraharmonicMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/midhingeStrip.js'), 'midhingeStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/quartileDispersionStrip.js'), 'quartileDispersionStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/bowleySkewnessStrip.js'), 'bowleySkewnessStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/midrangeStrip.js'), 'midrangeStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/meanAbsoluteDeviationStrip.js'), 'meanAbsoluteDeviationStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/pearsonSkewnessStrip.js'), 'pearsonSkewnessStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/interquartileMeanStrip.js'), 'interquartileMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/cubicMeanStrip.js'), 'cubicMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/quartileStrip.js'), 'quartileStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/kellySkewnessStrip.js'), 'kellySkewnessStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/heronianMeanStrip.js'), 'heronianMeanStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/decileRatioStrip.js'), 'decileRatioStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/herfindahlStrip.js'), 'herfindahlStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/weightedMedianStrip.js'), 'weightedMedianStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/entropyStrip.js'), 'entropyStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/hooverStrip.js'), 'hooverStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/palmaStrip.js'), 'palmaStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/bonferroniStrip.js'), 'bonferroniStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/meanLogDeviationStrip.js'), 'meanLogDeviationStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/lSkewnessStrip.js'), 'lSkewnessStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/lKurtosisStrip.js'), 'lKurtosisStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/lCvStrip.js'), 'lCvStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/mcLooneStrip.js'), 'mcLooneStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/theilStrip.js'), 'theilStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/atkinsonStrip.js'), 'atkinsonStrip.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/hodgesLehmannStrip.js'), 'hodgesLehmannStrip.mjs', fixLib);
// exporter.js also imports expo-file-system / expo-print (only used by the
// PNG / PDF save paths, not by buildExportHtml); link the real node_modules
// so the imports resolve exactly as Metro sees them.
fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir');
copyAsMjs(path.join(root, 'lib/mapPhoto/presets.js'), 'presets.mjs', fixLib);
for (const f of fs.readdirSync(path.join(root, 'lib/mapPhoto/data'))) {
  if (f.endsWith('.js')) copyAsMjs(path.join(root, 'lib/mapPhoto/data', f), f.replace(/\.js$/, '.mjs'), null);
}
const { buildExportHtml, buildMapSvg } = await import(path.join(tmp, 'exporter.mjs'));
const { linesToPolylines } = await import(path.join(tmp, 'render.mjs'));
const { MAP_PHOTO_PRESETS } = await import(path.join(tmp, 'presets.mjs'));

const preset = MAP_PHOTO_PRESETS.find((p) => p.id === 'shenzhen-dapeng');
const polylines = linesToPolylines(preset.data, 400, 300);
const baseState = {
  preset,
  style: 'grid',
  polylines,
  mapWidth: 400,
  mapHeight: 300,
  pinPx: { x: 250, y: 120 },
  cityEn: preset.cityEn,
  subtitle: preset.subtitle,
  locationName: preset.locationName,
  scaleKm: 5,
  scalePx: 100,
  mapHeightPct: 0.5,
  titleStyle: 'classic',
  titlePos: 'left',
  pinCoords: '22.578°N 114.468°E',
  photoDataUri: null,
  totalWidth: 400,
  totalHeight: 600,
  mapHeightPx: 300,
  posterData: { distance: '', climb: '', date: '', calories: '' },
  conversionChoice: null,
};

test('classic HTML: .title carries the same text-shadow as .sub', () => {
  const html = buildExportHtml(baseState);
  // (shadow colour is rgba(0,0,0,0.65) here, so match the literal string -
  // a [^,}] regex class would choke on the commas inside rgba()).
  const shadow = 'text-shadow:0 1px 3px rgba(0,0,0,0.65), 0 0 2px rgba(0,0,0,0.65)';
  const titleRule = html.split('.title{')[1].split('}')[0];
  const subRule = html.split('.sub{')[1].split('}')[0];
  assert.ok(titleRule.includes(shadow), 'classic .title must carry the halo');
  assert.ok(subRule.includes(shadow), '.sub halo must be unchanged');
  assert.ok(html.includes('<div class="title">SHENZHEN</div>'));
});

test('classic SVG: title drawn with halo stroke (parity fix 2026-12-13)', () => {
  const svg = buildMapSvg(baseState);
  assert.ok(svg.includes('>SHENZHEN<'), 'classic title now appears in the standalone SVG');
  assert.ok(svg.includes('paint-order=\"stroke\"'), 'classic SVG title carries the halo stroke leg');
  assert.ok(svg.includes('Wutong Mountain (943 m)'));
});

test('geometric mean strip is registered in the exporter', () => {
  const svg = buildMapSvg({ ...baseState, geometricMeanStrip: 'on', mapHeight: 580 });
  assert.match(svg, /线长几何平均 ≈ .* km · 可测 \d+ 条/);
});

test('harmonic mean strip is registered in the exporter', () => {
  const svg = buildMapSvg({ ...baseState, harmonicMeanStrip: 'on', mapHeight: 600 });
  assert.match(svg, /线长调和平均 ≈ .* km · 可测 \d+ 条/);
});

test('magazine + data templates keep their own halo rules (untouched)', () => {
  const mag = buildExportHtml({ ...baseState, titleStyle: 'magazine' });
  assert.ok(mag.split('.magSub{')[1].split('}')[0].includes('text-shadow:0 1px 3px '));
  assert.ok(mag.includes('class="magTitleRight"') || mag.includes('magTitle'));
  const data = buildExportHtml({
    ...baseState,
    titleStyle: 'data',
    posterData: { distance: '12.5', climb: '850', date: '2026-12-07', calories: '' },
  });
  assert.ok(data.split('.dataCity{')[1].split('}')[0].includes('text-shadow:0 1px 3px '));
  assert.ok(data.includes('<div class="dataCity">SHENZHEN</div>'));
});

test('RMS strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, rmsStrip: 'on', mapHeight: 640 });
  assert.match(svg, /线长均方根 ≈ .* km · 可测 \d+ 条/);
});

test('Gini strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, giniStrip: 'on', mapHeight: 680 });
  assert.match(svg, /线长基尼系数 G=.* · 可测 \d+ 条/);
});

test('CV strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, cvStrip: 'on', mapHeight: 1400 });
  assert.match(svg, /线长变异系数 CV=/);
});
test('skewness strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, skewnessStrip: 'on', mapHeight: 760 });
  assert.match(svg, /线长偏度 g=/);
});
test('kurtosis strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, kurtosisStrip: 'on', mapHeight: 780 });
  assert.match(svg, /线长峰度 κ=/);
});
test('trimean strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, trimeanStrip: 'on', mapHeight: 820 });
  assert.match(svg, /线长三均值 ≈/);
});
test('Winsorized mean strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, winsorizedMeanStrip: 'on', mapHeight: 820 });
  assert.match(svg, /Winsorized平均/);
});

test('Contraharmonic mean strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, contraharmonicMeanStrip: 'on', mapHeight: 860 });
  assert.match(svg, /线长反调和平均 ≈/);
});
test('midhinge strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, midhingeStrip: 'on', mapHeight: 900 });
  assert.match(svg, /线长中列数 ≈/);
});
test('quartile dispersion strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, quartileDispersionStrip: 'on', mapHeight: 920 });
  assert.match(svg, /线长四分位离散系数 QCD=/);
});
test('Bowley skewness strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, quartileDispersionStrip: 'on', bowleySkewnessStrip: 'on', mapHeight: 940 });
  assert.match(svg, /线长四分位偏度 B=/);
  assert.ok(svg.indexOf('线长四分位离散系数') < svg.indexOf('线长四分位偏度'));
});

test('midrange strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, bowleySkewnessStrip: 'on', midrangeStrip: 'on', mapHeight: 962 });
  assert.match(svg, /线长中程/);
  assert.ok(svg.indexOf('线长四分位偏度') < svg.indexOf('线长中程'));
});

test('AAD strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, midrangeStrip: 'on', meanAbsoluteDeviationStrip: 'on', mapHeight: 984 });
  assert.match(svg, /线长平均绝对偏差/);
  assert.ok(svg.indexOf('线长中程') < svg.indexOf('线长平均绝对偏差'));
});

test('Pearson median skewness strip follows AAD in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, meanAbsoluteDeviationStrip: 'on', pearsonSkewnessStrip: 'on', mapHeight: 1020 });
  assert.match(svg, /线长 Pearson 第二偏度 S=/);
  assert.ok(svg.indexOf('线长平均绝对偏差') < svg.indexOf('线长 Pearson 第二偏度'));
});

test('Kelly skewness strip is registered in the ClassicHalo exporter', () => {
  const svg = buildMapSvg({ ...baseState, kellySkewnessStrip: 'on', mapHeight: 900 });
  assert.match(svg, /map-photo-kelly-skewness-strip/);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

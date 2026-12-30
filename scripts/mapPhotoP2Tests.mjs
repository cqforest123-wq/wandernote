// Map Photo P2 programmatic verification (2026-12-12).
// Run on the build machine:  node scripts/mapPhotoP2Tests.mjs
// Covers the parts of the P2 checklist (lib/mapPhoto/README.md, 14 items)
// that can be checked without a phone: all 351 presets, 6 styles, scale
// bar, pin nudge math, title/pin overlap matrix, SVG/HTML export, cache
// single-current rule, downloader fallback + rate-limit fast-fail.
// Simulator UI checks (photo pick, ratio preview, PNG export size text)
// and real-device-only items (true 4K, save to Photos, memory) are
// verified separately; see the P2 report in the README.
// Harness: lib files are ESM-flavoured .js (Metro style); copy to a temp
// dir as .mjs with import specifiers fixed, byte-identical otherwise.
// expo-file-system is stubbed with an in-memory store so cache.js runs
// for real (save / prune / clear) without a device.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-p2-test-'));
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
    .replaceAll("from './presets'", "from './presets.mjs'")
    .replaceAll("from './osm'", "from './osm.mjs'")
    .replaceAll("from './cache'", "from './cache.mjs'")
    .replaceAll("from './pendingRequests'", "from './pendingRequests.mjs'")
    .replaceAll(/from '\.\/data\/([^']+)\.js'/g, "from './$1.mjs'");
// In-memory expo-file-system stub: cache.js + exporter.js file paths run
// against this store, so save/prune/clear/stats execute real code.
const FS_STUB = `
const __store = new Map();
const FileSystem = {
  documentDirectory: 'mem://docs/',
  EncodingType: { Base64: 'base64' },
  __store,
  async makeDirectoryAsync() {},
  async writeAsStringAsync(uri, text) { __store.set(uri, String(text)); },
  async readAsStringAsync(uri) {
    if (!__store.has(uri)) throw new Error('not found: ' + uri);
    return __store.get(uri);
  },
  async deleteAsync(uri) { __store.delete(uri); },
  async copyAsync({ from, to }) { __store.set(to, __store.get(from) || ''); },
};
`;
const fixFs = (s) =>
  fixLib(s)
    .replace("import * as FileSystem from 'expo-file-system/legacy';", FS_STUB)
    .replace("import * as Print from 'expo-print';", 'const Print = { async printToFileAsync() { return { uri: "mem://out.pdf" }; } };');
for (const f of fs.readdirSync(path.join(root, 'lib/mapPhoto/data'))) {
  if (f.endsWith('.js')) copyAsMjs(path.join(root, 'lib/mapPhoto/data', f), f.replace(/\.js$/, '.mjs'));
}
for (const name of ['presets', 'styles', 'projection', 'render', 'grade', 'convert', 'titleFont', 'colorTheme', 'annotations', 'route', 'frame', 'watermark', 'scaleBar', 'graticule', 'rangeRings', 'compass', 'crosshair', 'cornerCoords', 'extentStrip', 'pinStrip', 'legendStrip', 'lengthStrip', 'longestStrip', 'densityStrip', 'averageStrip', 'medianStrip', 'quartileStrip', 'stddevStrip', 'rangeStrip', 'p90Strip', 'p10Strip', 'iqrStrip', 'madStrip', 'trimmedMeanStrip', 'shortestStrip', 'geometricMeanStrip', 'harmonicMeanStrip', 'rmsStrip', 'giniStrip', 'theilStrip', 'atkinsonStrip', 'hodgesLehmannStrip', 'cvStrip', 'skewnessStrip', 'kurtosisStrip', 'trimeanStrip', 'winsorizedMeanStrip', 'contraharmonicMeanStrip', 'midhingeStrip', 'quartileDispersionStrip', 'bowleySkewnessStrip', 'midrangeStrip', 'meanAbsoluteDeviationStrip', 'pearsonSkewnessStrip', 'interquartileMeanStrip', 'cubicMeanStrip', 'kellySkewnessStrip', 'heronianMeanStrip', 'decileRatioStrip', 'herfindahlStrip', 'weightedMedianStrip', 'entropyStrip', 'hooverStrip', 'palmaStrip', 'bonferroniStrip', 'meanLogDeviationStrip', 'lSkewnessStrip', 'lKurtosisStrip', 'lCvStrip', 'mcLooneStrip', 'osm', 'pendingRequests']) {
  copyAsMjs(path.join(root, `lib/mapPhoto/${name}.js`), `${name}.mjs`, fixLib);
}
copyAsMjs(path.join(root, 'lib/mapPhoto/cache.js'), 'cache.mjs', fixFs);
copyAsMjs(path.join(root, 'lib/mapPhoto/stripStack.js'), 'stripStack.mjs', fixLib);
copyAsMjs(path.join(root, 'lib/mapPhoto/exporter.js'), 'exporter.mjs', fixFs);
copyAsMjs(path.join(root, 'lib/mapPhoto/downloader.js'), 'downloader.mjs', fixLib);

const presets = await import(path.join(tmp, 'presets.mjs'));
const styles = await import(path.join(tmp, 'styles.mjs'));
const proj = await import(path.join(tmp, 'projection.mjs'));
const render = await import(path.join(tmp, 'render.mjs'));
const osm = await import(path.join(tmp, 'osm.mjs'));
const cache = await import(path.join(tmp, 'cache.mjs'));
const exporter = await import(path.join(tmp, 'exporter.mjs'));
const downloader = await import(path.join(tmp, 'downloader.mjs'));
const pending = await import(path.join(tmp, 'pendingRequests.mjs'));

const LAYOUT_W = 402; // iPhone 18 Pro logical width used in simulator checks
const RATIOS = [
  { id: '3:4', w: 3, h: 4, mapPct: 38 },
  { id: '4:3', w: 4, h: 3, mapPct: 55 },
  { id: '1:1', w: 1, h: 1, mapPct: 45 },
];
const mapHeightFor = (ratio) => Math.round((Math.round((LAYOUT_W * ratio.h) / ratio.w) * ratio.mapPct) / 100);

test('P2-2 presets: 351 presets, pin/center inside bbox, real contours, renderable', () => {
  const list = presets.MAP_PHOTO_PRESETS;
  assert.equal(list.length, 351, `expected 351 presets, got ${list.length}`);
  assert.equal(new Set(list.map((p) => p.id)).size, 351, 'preset ids unique');
  assert.ok(list.some((p) => p.id === 'nesebar'), 'Nesebar preset registered');
  assert.ok(list.some((p) => p.id === 'tsarevo'), 'Tsarevo preset registered');
  assert.ok(list.some((p) => p.id === 'primorsko'), 'Primorsko preset registered');
  assert.ok(list.some((p) => p.id === 'kiten'), 'Kiten preset registered');
  assert.ok(list.some((p) => p.id === 'ahtopol'), 'Ahtopol preset registered');
  assert.ok(list.some((p) => p.id === 'sinemorets'), 'Sinemorets preset registered');
  assert.ok(list.some((p) => p.id === 'rezovo'), 'Rezovo preset registered');
  assert.ok(list.some((p) => p.id === 'igneada'), 'Igneada preset registered');
  assert.ok(list.some((p) => p.id === 'kiyikoy'), 'Kiyikoy preset registered');
  assert.ok(list.some((p) => p.id === 'sile'), 'Sile preset registered');
  assert.ok(list.some((p) => p.id === 'agva'), 'Agva preset registered');
  assert.ok(list.some((p) => p.id === 'kefken'), 'Kefken preset registered');
  assert.ok(list.some((p) => p.id === 'akcakoca'), 'Akcakoca preset registered');
  assert.ok(list.some((p) => p.id === 'eregli'), 'Eregli preset registered');
  assert.ok(list.some((p) => p.id === 'zonguldak'), 'Zonguldak preset registered');
  assert.ok(list.some((p) => p.id === 'bartin'), 'Bartin preset registered');
  assert.ok(list.some((p) => p.id === 'amasra'), 'Amasra preset registered');
  assert.ok(list.some((p) => p.id === 'kurucasile'), 'Kurucasile preset registered');
  assert.ok(list.some((p) => p.id === 'cide'), 'Cide preset registered');
  assert.ok(list.some((p) => p.id === 'inebolu'), 'Inebolu preset registered');
  assert.ok(list.some((p) => p.id === 'ayancik'), 'Ayancik preset registered');
  assert.ok(list.some((p) => p.id === 'sinop'), 'Sinop preset registered');
  assert.ok(list.some((p) => p.id === 'gerze'), 'Gerze preset registered');
  assert.ok(list.some((p) => p.id === 'bafra'), 'Bafra preset registered');
  assert.ok(list.some((p) => p.id === 'samsun'), 'Samsun preset registered');
  assert.ok(list.some((p) => p.id === 'carsamba'), 'Carsamba preset registered');
  assert.ok(list.some((p) => p.id === 'unye'), 'Unye preset registered');
  assert.ok(list.some((p) => p.id === 'burgas'), 'Burgas preset registered');
  assert.ok(list.some((p) => p.id === 'pomorie'), 'Pomorie preset registered');
  assert.ok(list.some((p) => p.id === 'ravenna'), 'Ravenna preset registered');
  assert.ok(list.some((p) => p.id === 'modena'), 'Modena preset registered');
  assert.ok(list.some((p) => p.id === 'parma'), 'Parma preset registered');
  assert.ok(list.some((p) => p.id === 'regensburg'), 'Regensburg preset registered');
  assert.ok(list.some((p) => p.id === 'bamberg'), 'Bamberg preset registered');
  assert.ok(list.some((p) => p.id === 'bayreuth'), 'Bayreuth preset registered');
  assert.ok(list.some((p) => p.id === 'rothenburg'), 'Rothenburg preset registered');
  assert.ok(list.some((p) => p.id === 'erlangen'), 'Erlangen preset registered');
  assert.ok(list.some((p) => p.id === 'ingolstadt'), 'Ingolstadt preset registered');
  assert.ok(list.some((p) => p.id === 'freising'), 'Freising preset registered');
  assert.ok(list.some((p) => p.id === 'ansbach'), 'Ansbach preset registered');
  assert.ok(list.some((p) => p.id === 'amberg'), 'Amberg preset registered');
  assert.ok(list.some((p) => p.id === 'passau'), 'Passau preset registered');
  assert.ok(list.some((p) => p.id === 'landshut'), 'Landshut preset registered');
  assert.ok(list.some((p) => p.id === 'rosenheim'), 'Rosenheim preset registered');
  assert.ok(list.some((p) => p.id === 'kempten'), 'Kempten preset registered');
  assert.ok(list.some((p) => p.id === 'svishtov'), 'Svishtov preset registered');
  assert.ok(list.some((p) => p.id === 'ruse'), 'Ruse preset registered');
  assert.ok(list.some((p) => p.id === 'oltenita'), 'Oltenita preset registered');
  assert.ok(list.some((p) => p.id === 'tutrakan'), 'Tutrakan preset registered');
  assert.ok(list.some((p) => p.id === 'calarasi'), 'Calarasi preset registered');
  assert.ok(list.some((p) => p.id === 'silistra'), 'Silistra preset registered');
  assert.ok(list.some((p) => p.id === 'varna'), 'Varna preset registered');
  assert.ok(list.some((p) => p.id === 'shabla'), 'Shabla preset registered');
  assert.ok(list.some((p) => p.id === 'kavarna'), 'Kavarna preset registered');
  assert.ok(list.some((p) => p.id === 'balchik'), 'Balchik preset registered');
  assert.ok(list.some((p) => p.id === 'braila'), 'Braila preset registered');
  assert.ok(list.some((p) => p.id === 'galati'), 'Galati preset registered');
  assert.ok(list.some((p) => p.id === 'tulcea'), 'Tulcea preset registered');
  assert.ok(list.some((p) => p.id === 'sulina'), 'Sulina preset registered');
  assert.ok(list.some((p) => p.id === 'reni'), 'Reni preset registered');
  assert.ok(list.some((p) => p.id === 'izmail'), 'Izmail preset registered');
  assert.ok(list.some((p) => p.id === 'kiliia'), 'Kiliia preset registered');
  assert.ok(list.some((p) => p.id === 'vylkove'), 'Vylkove preset registered');
  assert.ok(list.some((p) => p.id === 'odesa'), 'Odesa preset registered');
  assert.ok(list.some((p) => p.id === 'constanta'), 'Constanta preset registered');
  assert.ok(list.some((p) => p.id === 'mangalia'), 'Mangalia preset registered');
  assert.ok(list.some((p) => p.id === 'giurgiu'), 'Giurgiu preset registered');
  assert.ok(list.some((p) => p.id === 'fuessen'), 'Fuessen preset registered');
  assert.ok(list.some((p) => p.id === 'garmisch'), 'Garmisch preset registered');
  assert.ok(list.some((p) => p.id === 'berchtesgaden'), 'Berchtesgaden preset registered');
  assert.ok(list.some((p) => p.id === 'oberstdorf'), 'Oberstdorf preset registered');
  assert.ok(list.some((p) => p.id === 'mittenwald'), 'Mittenwald preset registered');
  assert.ok(list.some((p) => p.id === 'badtoelz'), 'Bad Toelz preset registered');
  assert.ok(list.some((p) => p.id === 'tegernsee'), 'Tegernsee preset registered');
  assert.ok(list.some((p) => p.id === 'schliersee'), 'Schliersee preset registered');
  assert.ok(list.some((p) => p.id === 'chiemsee'), 'Chiemsee preset registered');
  assert.ok(list.some((p) => p.id === 'koenigssee'), 'Koenigssee preset registered');
  assert.ok(list.some((p) => p.id === 'badreichenhall'), 'Bad Reichenhall preset registered');
  assert.ok(list.some((p) => p.id === 'traunstein'), 'Traunstein preset registered');
  assert.ok(list.some((p) => p.id === 'wasserburg'), 'Wasserburg preset registered');
  assert.ok(list.some((p) => p.id === 'burghausen'), 'Burghausen preset registered');
  assert.ok(list.some((p) => p.id === 'muehldorf'), 'Muehldorf preset registered');
  assert.ok(list.some((p) => p.id === 'altoetting'), 'Altoetting preset registered');
  assert.ok(list.some((p) => p.id === 'simbach'), 'Simbach preset registered');
  assert.ok(list.some((p) => p.id === 'pfarrkirchen'), 'Pfarrkirchen preset registered');
  assert.ok(list.some((p) => p.id === 'deggendorf'), 'Deggendorf preset registered');
  assert.ok(list.some((p) => p.id === 'straubing'), 'Straubing preset registered');
  assert.ok(list.some((p) => p.id === 'cham'), 'Cham preset registered');
  assert.ok(list.some((p) => p.id === 'weiden'), 'Weiden preset registered');
  assert.ok(list.some((p) => p.id === 'schwandorf'), 'Schwandorf preset registered');
  assert.ok(list.some((p) => p.id === 'neumarkt'), 'Neumarkt preset registered');
  assert.ok(list.some((p) => p.id === 'eichstaett'), 'Eichstaett preset registered');
  assert.ok(list.some((p) => p.id === 'donauwoerth'), 'Donauwoerth preset registered');
  assert.ok(list.some((p) => p.id === 'noerdlingen'), 'Noerdlingen preset registered');
  assert.ok(list.some((p) => p.id === 'dinkelsbuehl'), 'Dinkelsbuehl preset registered');
  assert.ok(list.some((p) => p.id === 'feuchtwangen'), 'Feuchtwangen preset registered');
  assert.ok(list.some((p) => p.id === 'schillingsfuerst'), 'Schillingsfuerst preset registered');
  assert.ok(list.some((p) => p.id === 'ochsenfurt'), 'Ochsenfurt preset registered');
  assert.ok(list.some((p) => p.id === 'kitzingen'), 'Kitzingen preset registered');
  assert.ok(list.some((p) => p.id === 'forchheim'), 'Forchheim preset registered');
  assert.ok(list.some((p) => p.id === 'pottenstein'), 'Pottenstein preset registered');
  assert.ok(list.some((p) => p.id === 'pegnitz'), 'Pegnitz preset registered');
  assert.ok(list.some((p) => p.id === 'auerbach'), 'Auerbach preset registered');
  assert.ok(list.some((p) => p.id === 'eschenbach'), 'Eschenbach preset registered');
  assert.ok(list.some((p) => p.id === 'kemnath'), 'Kemnath preset registered');
  assert.ok(list.some((p) => p.id === 'tirschenreuth'), 'Tirschenreuth preset registered');
  assert.ok(list.some((p) => p.id === 'erbendorf'), 'Erbendorf preset registered');
  assert.ok(list.some((p) => p.id === 'windischeschenbach'), 'Windischeschenbach preset registered');
  assert.ok(list.some((p) => p.id === 'neustadt'), 'Neustadt preset registered');
  assert.ok(list.some((p) => p.id === 'vohenstrauss'), 'Vohenstrauss preset registered');
  assert.ok(list.some((p) => p.id === 'nabburg'), 'Nabburg preset registered');
  assert.ok(list.some((p) => p.id === 'schwarzenfeld'), 'Schwarzenfeld preset registered');
  assert.ok(list.some((p) => p.id === 'burglengenfeld'), 'Burglengenfeld preset registered');
  assert.ok(list.some((p) => p.id === 'kallmuenz'), 'Kallmuenz preset registered');
  assert.ok(list.some((p) => p.id === 'regenstauf'), 'Regenstauf preset registered');
  assert.ok(list.some((p) => p.id === 'lappersdorf'), 'Lappersdorf preset registered');
  assert.ok(list.some((p) => p.id === 'donaustauf'), 'Donaustauf preset registered');
  assert.ok(list.some((p) => p.id === 'woerth'), 'Woerth preset registered');
  assert.ok(list.some((p) => p.id === 'bogen'), 'Bogen preset registered');
  assert.ok(list.some((p) => p.id === 'plattling'), 'Plattling preset registered');
  assert.ok(list.some((p) => p.id === 'osterhofen'), 'Osterhofen preset registered');
  assert.ok(list.some((p) => p.id === 'vilshofen'), 'Vilshofen preset registered');
  assert.ok(list.some((p) => p.id === 'hauzenberg'), 'Hauzenberg preset registered');
  assert.ok(list.some((p) => p.id === 'waldkirchen'), 'Waldkirchen preset registered');
  assert.ok(list.some((p) => p.id === 'freyung'), 'Freyung preset registered');
  assert.ok(list.some((p) => p.id === 'grafenau'), 'Grafenau preset registered');
  assert.ok(list.some((p) => p.id === 'schoenberg'), 'Schoenberg preset registered');
  assert.ok(list.some((p) => p.id === 'tittling'), 'Tittling preset registered');
  assert.ok(list.some((p) => p.id === 'eging'), 'Eging preset registered');
  assert.ok(list.some((p) => p.id === 'hutthurm'), 'Hutthurm preset registered');
  assert.ok(list.some((p) => p.id === 'salzweg'), 'Salzweg preset registered');
  assert.ok(list.some((p) => p.id === 'fuerstenzell'), 'Fuerstenzell preset registered');
  assert.ok(list.some((p) => p.id === 'ortenburg'), 'Ortenburg preset registered');
  assert.ok(list.some((p) => p.id === 'aidenbach'), 'Aidenbach preset registered');
  assert.ok(list.some((p) => p.id === 'arnstorf'), 'Arnstorf preset registered');
  assert.ok(list.some((p) => p.id === 'landauisar'), 'Landau an der Isar preset registered');
  assert.ok(list.some((p) => p.id === 'pilsting'), 'Pilsting preset registered');
  assert.ok(list.some((p) => p.id === 'dingolfing'), 'Dingolfing preset registered');
  assert.ok(list.some((p) => p.id === 'loiching'), 'Loiching preset registered');
  assert.ok(list.some((p) => p.id === 'niederaichbach'), 'Niederaichbach preset registered');
  assert.ok(list.some((p) => p.id === 'essenbach'), 'Essenbach preset registered');
  assert.ok(list.some((p) => p.id === 'ergolding'), 'Ergolding preset registered');
  assert.ok(list.some((p) => p.id === 'altdorf'), 'Altdorf preset registered');
  assert.ok(list.some((p) => p.id === 'furth'), 'Furth preset registered');
  assert.ok(list.some((p) => p.id === 'weihmichl'), 'Weihmichl preset registered');
  assert.ok(list.some((p) => p.id === 'pfeffenhausen'), 'Pfeffenhausen preset registered');
  assert.ok(list.some((p) => p.id === 'mainburg'), 'Mainburg preset registered');
  assert.ok(list.some((p) => p.id === 'wolnzach'), 'Wolnzach preset registered');
  assert.ok(list.some((p) => p.id === 'geisenfeld'), 'Geisenfeld preset registered');
  assert.ok(list.some((p) => p.id === 'reichertshofen'), 'Reichertshofen preset registered');
  assert.ok(list.some((p) => p.id === 'manching'), 'Manching preset registered');
  assert.ok(list.some((p) => p.id === 'grossmehring'), 'Grossmehring preset registered');
  assert.ok(list.some((p) => p.id === 'vohburg'), 'Vohburg preset registered');
  assert.ok(list.some((p) => p.id === 'muenchsmuenster'), 'Muenchsmuenster preset registered');
  assert.ok(list.some((p) => p.id === 'neustadtdonau'), 'Neustadt an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'kelheim'), 'Kelheim preset registered');
  assert.ok(list.some((p) => p.id === 'saaldonau'), 'Saal an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'badabbach'), 'Bad Abbach preset registered');
  assert.ok(list.some((p) => p.id === 'tegernheim'), 'Tegernheim preset registered');
  assert.ok(list.some((p) => p.id === 'bachdonau'), 'Bach an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'kirchroth'), 'Kirchroth preset registered');
  assert.ok(list.some((p) => p.id === 'parkstetten'), 'Parkstetten preset registered');
  assert.ok(list.some((p) => p.id === 'schwarzach'), 'Schwarzach preset registered');
  assert.ok(list.some((p) => p.id === 'metten'), 'Metten preset registered');
  assert.ok(list.some((p) => p.id === 'niederalteich'), 'Niederalteich preset registered');
  assert.ok(list.some((p) => p.id === 'hengersberg'), 'Hengersberg preset registered');
  assert.ok(list.some((p) => p.id === 'winzer'), 'Winzer preset registered');
  assert.ok(list.some((p) => p.id === 'hofkirchen'), 'Hofkirchen preset registered');
  assert.ok(list.some((p) => p.id === 'windorf'), 'Windorf preset registered');
  assert.ok(list.some((p) => p.id === 'otterskirchen'), 'Otterskirchen preset registered');
  assert.ok(list.some((p) => p.id === 'tiefenbach'), 'Tiefenbach preset registered');
  assert.ok(list.some((p) => p.id === 'obernzell'), 'Obernzell preset registered');
  assert.ok(list.some((p) => p.id === 'untergriesbach'), 'Untergriesbach preset registered');
  assert.ok(list.some((p) => p.id === 'gottsdorf'), 'Gottsdorf preset registered');
  assert.ok(list.some((p) => p.id === 'engelhartszell'), 'Engelhartszell preset registered');
  assert.ok(list.some((p) => p.id === 'niederranna'), 'Niederranna preset registered');
  assert.ok(list.some((p) => p.id === 'wesenufer'), 'Wesenufer preset registered');
  assert.ok(list.some((p) => p.id === 'haibach'), 'Haibach preset registered');
  assert.ok(list.some((p) => p.id === 'aschach'), 'Aschach preset registered');
  assert.ok(list.some((p) => p.id === 'feldkirchen'), 'Feldkirchen preset registered');
  assert.ok(list.some((p) => p.id === 'goldwoerth'), 'Goldwoerth preset registered');
  assert.ok(list.some((p) => p.id === 'walding'), 'Walding preset registered');
  assert.ok(list.some((p) => p.id === 'ottensheim'), 'Ottensheim preset registered');
  assert.ok(list.some((p) => p.id === 'puchenau'), 'Puchenau preset registered');
  assert.ok(list.some((p) => p.id === 'linz'), 'Linz preset registered');
  assert.ok(list.some((p) => p.id === 'steyregg'), 'Steyregg preset registered');
  assert.ok(list.some((p) => p.id === 'luftenberg'), 'Luftenberg preset registered');
  assert.ok(list.some((p) => p.id === 'st-georgen-an-der-gusen'), 'St. Georgen an der Gusen preset registered');
  assert.ok(list.some((p) => p.id === 'langenstein'), 'Langenstein preset registered');
  assert.ok(list.some((p) => p.id === 'mauthausen'), 'Mauthausen preset registered');
  assert.ok(list.some((p) => p.id === 'ried-in-der-riedmark'), 'Ried in der Riedmark preset registered');
  assert.ok(list.some((p) => p.id === 'schwertberg'), 'Schwertberg preset registered');
  assert.ok(list.some((p) => p.id === 'perg'), 'Perg preset registered');
  assert.ok(list.some((p) => p.id === 'arbing'), 'Arbing preset registered');
  assert.ok(list.some((p) => p.id === 'baumgartenberg'), 'Baumgartenberg preset registered');
  assert.ok(list.some((p) => p.id === 'saxen'), 'Saxen preset registered');
  assert.ok(list.some((p) => p.id === 'grein'), 'Grein preset registered');
  assert.ok(list.some((p) => p.id === 'st-nikola-an-der-donau'), 'St. Nikola an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'waldhausen-im-strudengau'), 'Waldhausen im Strudengau preset registered');
  assert.ok(list.some((p) => p.id === 'noechling'), 'Nöchling preset registered');
  assert.ok(list.some((p) => p.id === 'weins'), 'Weins preset registered');
  assert.ok(list.some((p) => p.id === 'hofamt-priel'), 'Hofamt Priel preset registered');
  assert.ok(list.some((p) => p.id === 'persenbeug'), 'Persenbeug preset registered');
  assert.ok(list.some((p) => p.id === 'saeusenstein'), 'Säusenstein preset registered');
  assert.ok(list.some((p) => p.id === 'marbach-an-der-donau'), 'Marbach an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'klein-poechlarn'), 'Klein-Pöchlarn preset registered');
  assert.ok(list.some((p) => p.id === 'poechlarn'), 'Pöchlarn preset registered');
  assert.ok(list.some((p) => p.id === 'krummnussbaum'), 'Krummnußbaum preset registered');
  assert.ok(list.some((p) => p.id === 'leiben'), 'Leiben preset registered');
  assert.ok(list.some((p) => p.id === 'melk'), 'Melk preset registered');
  assert.ok(list.some((p) => p.id === 'schoenbuehel-an-der-donau'), 'Schönbühel an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'aggsbach-markt'), 'Aggsbach Markt preset registered');
  assert.ok(list.some((p) => p.id === 'spitz'), 'Spitz preset registered');
  assert.ok(list.some((p) => p.id === 'weissenkirchen-in-der-wachau'), 'Weißenkirchen in der Wachau preset registered');
  assert.ok(list.some((p) => p.id === 'duernstein'), 'Dürnstein preset registered');
  assert.ok(list.some((p) => p.id === 'krems-an-der-donau'), 'Krems an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'mautern-an-der-donau'), 'Mautern an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'traismauer'), 'Traismauer preset registered');
  assert.ok(list.some((p) => p.id === 'zwentendorf-an-der-donau'), 'Zwentendorf an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'tulln-an-der-donau'), 'Tulln an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'klosterneuburg'), 'Klosterneuburg preset registered');
  assert.ok(list.some((p) => p.id === 'vienna'), 'Vienna preset registered');
  assert.ok(list.some((p) => p.id === 'schwechat'), 'Schwechat preset registered');
  assert.ok(list.some((p) => p.id === 'fischamend'), 'Fischamend preset registered');
  assert.ok(list.some((p) => p.id === 'petronell-carnuntum'), 'Petronell-Carnuntum preset registered');
  assert.ok(list.some((p) => p.id === 'bad-deutsch-altenburg'), 'Bad Deutsch-Altenburg preset registered');
  assert.ok(list.some((p) => p.id === 'hainburg-an-der-donau'), 'Hainburg an der Donau preset registered');
  assert.ok(list.some((p) => p.id === 'bratislava'), 'Bratislava preset registered');
  assert.ok(list.some((p) => p.id === 'samorin'), 'Šamorín preset registered');
  assert.ok(list.some((p) => p.id === 'dunajska-streda'), 'Dunajská Streda preset registered');
  assert.ok(list.some((p) => p.id === 'velky-meder'), 'Veľký Meder preset registered');
  assert.ok(list.some((p) => p.id === 'komarno'), 'Komárno preset registered');
  assert.ok(list.some((p) => p.id === 'sturovo'), 'Štúrovo preset registered');
  assert.ok(list.some((p) => p.id === 'esztergom'), 'Esztergom preset registered');
  assert.ok(list.some((p) => p.id === 'visegrad'), 'Visegrád preset registered');
  assert.ok(list.some((p) => p.id === 'vac'), 'Vác preset registered');
  assert.ok(list.some((p) => p.id === 'szentendre'), 'Szentendre preset registered');
  assert.ok(list.some((p) => p.id === 'budapest'), 'Budapest preset registered');
  assert.ok(list.some((p) => p.id === 'erd'), 'Érd preset registered');
  assert.ok(list.some((p) => p.id === 'szazhalombatta'), 'Százhalombatta preset registered');
  assert.ok(list.some((p) => p.id === 'ercsi'), 'Ercsi preset registered');
  assert.ok(list.some((p) => p.id === 'adony'), 'Adony preset registered');
  assert.ok(list.some((p) => p.id === 'racalmas'), 'Rácalmás preset registered');
  assert.ok(list.some((p) => p.id === 'dunaujvaros'), 'Dunaújváros preset registered');
  assert.ok(list.some((p) => p.id === 'dunafoldvar'), 'Dunaföldvár preset registered');
  assert.ok(list.some((p) => p.id === 'paks'), 'Paks preset registered');
  assert.ok(list.some((p) => p.id === 'kalocsa'), 'Kalocsa preset registered');
  assert.ok(list.some((p) => p.id === 'baja'), 'Baja preset registered');
  assert.ok(list.some((p) => p.id === 'mohacs'), 'Mohács preset registered');
  assert.ok(list.some((p) => p.id === 'batina'), 'Batina preset registered');
  assert.ok(list.some((p) => p.id === 'zmajevac'), 'Zmajevac preset registered');
  assert.ok(list.some((p) => p.id === 'suza'), 'Suza preset registered');
  assert.ok(list.some((p) => p.id === 'knezevi-vinogradi'), 'Kneževi Vinogradi preset registered');
  assert.ok(list.some((p) => p.id === 'vukovar'), 'Vukovar preset registered');
  assert.ok(list.some((p) => p.id === 'ilok'), 'Ilok preset registered');
  assert.ok(list.some((p) => p.id === 'backa-palanka'), 'Bačka Palanka preset registered');
  assert.ok(list.some((p) => p.id === 'novi-sad'), 'Novi Sad preset registered');
  assert.ok(list.some((p) => p.id === 'sremski-karlovci'), 'Sremski Karlovci preset registered');
  assert.ok(list.some((p) => p.id === 'beska'), 'Beška preset registered');
  assert.ok(list.some((p) => p.id === 'stari-slankamen'), 'Stari Slankamen preset registered');
  assert.ok(list.some((p) => p.id === 'surduk'), 'Surduk preset registered');
  assert.ok(list.some((p) => p.id === 'belegis'), 'Belegiš preset registered');
  assert.ok(list.some((p) => p.id === 'stari-banovci'), 'Stari Banovci preset registered');
  assert.ok(list.some((p) => p.id === 'novi-banovci'), 'Novi Banovci preset registered');
  assert.ok(list.some((p) => p.id === 'batajnica'), 'Batajnica preset registered');
  assert.ok(list.some((p) => p.id === 'zemun'), 'Zemun preset registered');
  assert.ok(list.some((p) => p.id === 'belgrade'), 'Belgrade preset registered');
  assert.ok(list.some((p) => p.id === 'pancevo'), 'Pančevo preset registered');
  assert.ok(list.some((p) => p.id === 'grocka'), 'Grocka preset registered');
  assert.ok(list.some((p) => p.id === 'smederevo'), 'Smederevo preset registered');
  assert.ok(list.some((p) => p.id === 'kostolac'), 'Kostolac preset registered');
  assert.ok(list.some((p) => p.id === 'veliko-gradiste'), 'Veliko Gradište preset registered');
  assert.ok(list.some((p) => p.id === 'golubac'), 'Golubac preset registered');
  assert.ok(list.some((p) => p.id === 'donji-milanovac'), 'Donji Milanovac preset registered');
  assert.ok(list.some((p) => p.id === 'kladovo'), 'Kladovo preset registered');
  assert.ok(list.some((p) => p.id === 'drobeta-turnu-severin'), 'Drobeta-Turnu Severin preset registered');
  assert.ok(list.some((p) => p.id === 'gruia'), 'Gruia preset registered');
  assert.ok(list.some((p) => p.id === 'cetate'), 'Cetate preset registered');
  assert.ok(list.some((p) => p.id === 'calafat'), 'Calafat preset registered');
  assert.ok(list.some((p) => p.id === 'vidin'), 'Vidin preset registered');
  assert.ok(list.some((p) => p.id === 'bechet'), 'Bechet preset registered');
  assert.ok(list.some((p) => p.id === 'nikopol'), 'Nikopol preset registered');
  assert.ok(list.some((p) => p.id === 'turnu-magurele'), 'Turnu Măgurele preset registered');
  assert.ok(list.some((p) => p.id === 'zimnicea'), 'Zimnicea preset registered');
  assert.ok(list.some((p) => p.id === 'lom'), 'Lom preset registered');
  assert.ok(list.some((p) => p.id === 'kozloduy'), 'Kozloduy preset registered');
  assert.ok(list.some((p) => p.id === 'oryahovo'), 'Oryahovo preset registered');
  assert.ok(list.some((p) => p.id === 'nuremberg'), 'Nuremberg preset registered');
  for (const p of list) {
    const bbox = p.data?.properties?.bbox;
    assert.ok(Array.isArray(bbox) && bbox.length === 4, `${p.id} bbox`);
    assert.ok(bbox[0] < bbox[2] && bbox[1] < bbox[3], `${p.id} bbox order`);
    assert.ok(osm.pointInBbox(p.pin.lng, p.pin.lat, bbox), `${p.id} pin inside bbox`);
    assert.ok(osm.pointInBbox(p.center.lng, p.center.lat, bbox), `${p.id} center inside bbox`);
    for (const k of ['cityEn', 'cityCn', 'subtitle', 'locationName', 'continent', 'country']) {
      assert.ok(String(p[k] || '').length > 0, `${p.id} ${k} non-empty`);
    }
    const feats = p.data.features || [];
    assert.ok(feats.length > 0, `${p.id} features`);
    const kinds = new Set(feats.map((f) => f.properties?.kind));
    if (p.id === 'sulina') assert.ok(!kinds.has('contour'), 'Sulina DEM bbox has only zero elevation, so no contour lines');
    else assert.ok(kinds.has('contour'), `${p.id} has real P4 contours`);
    const lines = render.linesToPolylines(p.data, LAYOUT_W, mapHeightFor(RATIOS[0]));
    assert.ok(lines.length > 0, `${p.id} polylines render`);
    const pinPx = proj.project(p.pin.lng, p.pin.lat, bbox, LAYOUT_W, mapHeightFor(RATIOS[0]));
    assert.ok(pinPx.x >= 0 && pinPx.x <= LAYOUT_W && pinPx.y >= 0 && pinPx.y <= mapHeightFor(RATIOS[0]),
      `${p.id} pin px inside map (${pinPx.x.toFixed(0)},${pinPx.y.toFixed(0)})`);
  }
});

test('P2-3 styles: 6 styles, default grid, filtering + backgrounds differ', () => {
  const list = styles.MAP_PHOTO_STYLES;
  assert.equal(list.length, 6);
  assert.deepEqual(list.map((s) => s.id), ['grid', 'blueprint', 'minimal', 'neon', 'vintage', 'topo']);
  assert.equal(styles.DEFAULT_MAP_PHOTO_STYLE_ID, 'grid');
  const sample = [
    { kind: 'coast', points: '0,0 1,1' },
    { kind: 'major', points: '0,0 1,1' },
    { kind: 'minor', points: '0,0 1,1' },
    { kind: 'contour', points: '0,0 1,1' },
  ];
  const kindsOf = (id) => render.filterPolylines(sample, styles.getStyle(id)).map((l) => l.kind).sort();
  assert.deepEqual(kindsOf('grid'), ['coast', 'major', 'minor'], 'grid drops contours');
  assert.deepEqual(kindsOf('topo'), ['coast', 'contour', 'major', 'minor'], 'topo keeps contours');
  assert.deepEqual(kindsOf('minimal'), ['coast', 'major'], 'minimal hides minor');
  assert.equal(styles.getStyle('grid').background, null, 'grid transparent');
  assert.equal(styles.getStyle('topo').background, null, 'topo transparent');
  for (const id of ['blueprint', 'minimal', 'neon', 'vintage']) {
    assert.ok(styles.getStyle(id).background, `${id} solid background`);
  }
  // Same preset data, every style renders lines (seconds-switch, no re-download).
  const tokyo = presets.getPreset('tokyo');
  const raw = render.linesToPolylines(tokyo.data, LAYOUT_W, mapHeightFor(RATIOS[0]));
  for (const s of list) {
    assert.ok(render.filterPolylines(raw, s).length > 0, `${s.id} renders tokyo`);
  }
});

test('P2-6 scale bar: value follows preset bbox/latitude, not hard-coded', () => {
  const kms = new Map();
  for (const p of presets.MAP_PHOTO_PRESETS) {
    const bbox = p.data.properties.bbox;
    const scale = proj.niceScaleKm(bbox, p.center.lat);
    assert.ok([1, 2, 5, 10, 20].includes(scale.km), `${p.id} nice km`);
    const px = proj.scaleBarWidthPx(scale.km, bbox, p.center.lat, LAYOUT_W);
    assert.ok(px > 0 && px <= LAYOUT_W, `${p.id} scale px sane`);
    kms.set(p.id, scale.km);
  }
  const distinct = new Set(kms.values());
  assert.ok(distinct.size >= 2, `scale varies across presets: ${[...distinct].join('/')}`);
  console.log('scale km by preset:', [...kms.entries()].map(([k, v]) => `${k}=${v}`).join(' '));
});

test('P2-4 pin nudge + projection roundtrip + coord format', () => {
  // movePinBy steps in MapPhotoScreen.js: 0.0005 deg per tap.
  const latM = 0.0005 * 111320;
  assert.ok(latM > 45 && latM < 65, `lat nudge ~50m (${latM.toFixed(0)}m)`);
  for (const lat of [22.55, 48.85, -33.92, 62.01]) {
    const lngM = 0.0005 * 111320 * Math.cos((lat * Math.PI) / 180);
    assert.ok(lngM > 20 && lngM < 65, `lng nudge at ${lat}: ${lngM.toFixed(0)}m`);
  }
  const bbox = presets.getPreset('paris').data.properties.bbox;
  const px = proj.project(2.3522, 48.8566, bbox, LAYOUT_W, 200);
  const back = proj.unproject(px.x, px.y, bbox, LAYOUT_W, 200);
  assert.ok(Math.abs(back.lng - 2.3522) < 1e-6 && Math.abs(back.lat - 48.8566) < 1e-6, 'roundtrip');
  assert.equal(proj.formatCoord(-33.9249, 18.4241), '33.9249°S 18.4241°E');
  assert.equal(proj.formatCoord(35.6595, 139.7005), '35.6595°N 139.7005°E');
});

test('P2-13 magazine/data/classic title vs pin label overlap matrix', () => {
  const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const labelBox = (l) => {
    const w = l.text.length * l.fontSize * 0.54;
    const x0 = l.anchor === 'end' ? l.x - w : l.x;
    return { x0, x1: x0 + w, y0: l.y - l.fontSize, y1: l.y + 3 };
  };
  const findings = [];
  for (const p of presets.MAP_PHOTO_PRESETS) {
    const bbox = p.data.properties.bbox;
    for (const ratio of RATIOS) {
      const mapH = mapHeightFor(ratio);
      const pinPxRaw = proj.project(p.pin.lng, p.pin.lat, bbox, LAYOUT_W, mapH);
      for (const cfg of [
        { titleStyle: 'magazine', titlePos: 'right' },
        { titleStyle: 'magazine', titlePos: 'center' },
        { titleStyle: 'magazine', titlePos: 'right', magVariant: 'minimal' },
        { titleStyle: 'magazine', titlePos: 'center', magVariant: 'minimal' },
        { titleStyle: 'magazine', titlePos: 'right', magVariant: 'vertical' },
        { titleStyle: 'magazine', titlePos: 'right', magVariant: 'stamp' },
        { titleStyle: 'data', titlePos: 'right' },
        { titleStyle: 'data', titlePos: 'right', dataVariant: 'grid' },
        { titleStyle: 'data', titlePos: 'right', dataVariant: 'big' },
        { titleStyle: 'data', titlePos: 'right', dataVariant: 'right' },
        { titleStyle: 'classic', titlePos: 'right' },
        { titleStyle: 'classic', titlePos: 'right', classicVariant: 'right' },
        { titleStyle: 'classic', titlePos: 'right', classicVariant: 'center' },
        { titleStyle: 'classic', titlePos: 'right', classicVariant: 'coord' },
      ]) {
        const posterData = { distance: '12.5', climb: '850', altitude: '3200', date: '2026-12-07', weather: '晴 -2°C', calories: '940' };
        const zone = render.titleZoneFor({
          ...cfg, cityEn: p.cityEn, subtitle: p.subtitle, posterData,
          conversion: '相当于绕重庆内环 0.2 圈', mapWidth: LAYOUT_W,
        });
        const glyphBoxes = render.titleGlyphBoxes({
          ...cfg, cityEn: p.cityEn, subtitle: p.subtitle, posterData,
          conversion: '相当于绕重庆内环 0.2 圈', mapWidth: LAYOUT_W,
        });
        const mapOffsetY = render.mapOffsetYForPin(pinPxRaw, glyphBoxes, mapH);
        const pinPx = { x: pinPxRaw.x, y: pinPxRaw.y + mapOffsetY };
        const labelBoxes = [];
        const labelZones = render.titleLabelZones({
          ...cfg, cityEn: p.cityEn, subtitle: p.subtitle, posterData,
          conversion: '相当于绕重庆内环 0.2 圈', mapWidth: LAYOUT_W,
        });
        for (const w of p.waters || []) {
          const pos = render.nudgeLabelBelowTitle(w.relX * LAYOUT_W, w.relY * mapH + mapOffsetY, w.label, labelZones);
          const hw = w.label.length * 3.5;
          labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 12, y1: pos.y + 3 });
        }
        if (p.peak) {
          const pos = render.nudgeLabelBelowTitle(p.peak.relX * LAYOUT_W, p.peak.relY * mapH + mapOffsetY, p.peak.label, labelZones);
          const hw = p.peak.label.length * 3.5;
          labelBoxes.push({ x0: pos.x - hw, x1: pos.x + hw, y0: pos.y - 12, y1: pos.y + 3 });
        }
        const pinLabel = render.pinLabelLayout(pinPx, p.locationName, LAYOUT_W, zone, 13, mapH, [...labelBoxes, ...glyphBoxes]);
        for (const l of pinLabel.lines.filter((x) => x.text)) {
          for (const g of glyphBoxes) {
            if (overlaps(labelBox(l), g)) {
              findings.push(`${p.id} ${ratio.id} ${cfg.titleStyle}/${cfg.titlePos}/${cfg.magVariant || cfg.dataVariant || cfg.classicVariant || 'classic'} pin-label "${l.text}" overlaps ${g.what}`);
            }
          }
        }
        // Pin circle (r=7 + 2 stroke) vs title glyphs: the red dot itself
        // must not cover title text (date line included for data style).
        const pinBox = { x0: pinPx.x - 9, x1: pinPx.x + 9, y0: pinPx.y - 9, y1: pinPx.y + 9 };
        for (const g of glyphBoxes) {
          if (overlaps(pinBox, g)) {
            findings.push(`${p.id} ${ratio.id} ${cfg.titleStyle}/${cfg.titlePos}/${cfg.magVariant || cfg.dataVariant || cfg.classicVariant || 'classic'} pin-circle covers ${g.what} pin=(${pinPx.x.toFixed(0)},${pinPx.y.toFixed(0)})`);
          }
        }
      }
    }
  }
  console.log('title/pin findings:\n' + (findings.length ? findings.join('\n') : '(none)'));
  assert.deepEqual(findings, [], 'no title/pin overlaps at default pin positions');
});

test('P2-11 exporter: SVG/HTML carry title, frame, coords, attribution', () => {
  const p = presets.getPreset('cape-town');
  const mapH = mapHeightFor(RATIOS[0]);
  const raw = render.linesToPolylines(p.data, LAYOUT_W, mapH);
  const base = {
    preset: p, style: styles.getStyle('grid'), polylines: raw,
    mapWidth: LAYOUT_W, mapHeight: mapH,
    pinPx: proj.project(p.pin.lng, p.pin.lat, p.data.properties.bbox, LAYOUT_W, mapH),
    cityEn: p.cityEn, subtitle: p.subtitle, locationName: p.locationName,
    scaleKm: 5, scalePx: 80, pinCoords: proj.formatCoord(p.pin.lat, p.pin.lng),
    posterData: { distance: '12.5', climb: '850', date: '2026-12-07', calories: '' },
    conversionChoice: 'auto', slope: null, photoDataUri: null,
    totalWidth: LAYOUT_W, totalHeight: Math.round((LAYOUT_W * 4) / 3), mapHeightPx: mapH,
  };
  // 使用实际导出入口验证独立 SVG 与 PDF 共用的 HTML 页面。
  const stacked = {
    ...base, mapWidth: 360, mapHeight: 182, mapHeightPx: 182, totalWidth: 360,
    polylines: Array.from({ length: 20 }, (_, i) => ({ kind: 'major', points: `0,90 ${10 + i},90` })),
    legendStrip: 'on', lengthStrip: 'on', longestStrip: 'on', densityStrip: 'on',
    averageStrip: 'on', medianStrip: 'on', quartileStrip: 'on', stddevStrip: 'on', mcLooneStrip: 'on',
  };
  for (const output of [exporter.buildMapSvg(stacked), exporter.buildExportHtml(stacked)]) {
    assert.equal(output.split('+2 条未显示').length, 2);
    assert.ok(!output.includes('map-photo-mc-loone-strip'));
  }
  assert.ok(exporter.buildMapSvg({ ...base, mapHeight: 182, mcLooneStrip: 'on' })
    .includes('map-photo-mc-loone-strip'));
  const magSvg = exporter.buildMapSvg({ ...base, titleStyle: 'magazine', titlePos: 'right' });
  assert.ok(magSvg.includes('CAPE TOWN') && magSvg.includes('Georgia'), 'magazine svg title');
  assert.ok(magSvg.includes(base.pinCoords), 'magazine svg coords');
  assert.ok(magSvg.includes('<rect x="8" y="8"'), 'magazine svg frame');
  assert.ok(magSvg.includes('OpenStreetMap contributors'), 'attribution');
  const dataSvg = exporter.buildMapSvg({ ...base, titleStyle: 'data', titlePos: 'right' });
  assert.ok(dataSvg.includes('2026-12-07'), 'data svg date line');
  const classicSvg = exporter.buildMapSvg({ ...base, titleStyle: 'classic', titlePos: 'right' });
  assert.ok(classicSvg.includes('>CAPE TOWN<') && classicSvg.includes('font-size="26"'), 'classic svg carries title (2026-12-13 parity fix)');
  assert.ok(!classicSvg.includes('<rect x="8" y="8"'), 'classic standard svg stays frameless');
  const magHtml = exporter.buildExportHtml({ ...base, titleStyle: 'magazine', titlePos: 'center' });
  assert.ok(magHtml.includes('magFrame') && magHtml.includes('CAPE TOWN'), 'magazine html');
  const classicHtml = exporter.buildExportHtml({ ...base, titleStyle: 'classic', titlePos: 'right' });
  assert.ok(classicHtml.includes('CAPE TOWN'), 'classic html title');
  const densitySvg = exporter.buildMapSvg({ ...base, densityStrip: 'on' });
  assert.match(densitySvg, /线条密度 ≈ .* km\/km²/, 'density strip uses shared measured geometry');
  assert.equal((densitySvg.match(/线条密度 ≈ /g) || []).length, 1, 'density strip is embedded once');
  const averageSvg = exporter.buildMapSvg({ ...base, averageStrip: 'on' });
  assert.match(averageSvg, /平均线长 ≈ .* km\/条 · .* 条/, 'average strip uses shared measured geometry');
  assert.equal((averageSvg.match(/平均线长 ≈ /g) || []).length, 1, 'average strip is embedded once');
  const medianSvg = exporter.buildMapSvg({ ...base, medianStrip: 'on' });
  assert.match(medianSvg, /中位线长 ≈ .* km\/条 · .* 条/, 'median strip uses shared measured geometry');
  assert.equal((medianSvg.match(/中位线长 ≈ /g) || []).length, 1, 'median strip is embedded once');
  const quartileSvg = exporter.buildMapSvg({ ...base, quartileStrip: 'on' });
  assert.match(quartileSvg, /线长四分位 Q1≈.* Q3≈.* km · .* 条/, 'quartile strip uses shared measured geometry');
  assert.equal((quartileSvg.match(/线长四分位 Q1≈/g) || []).length, 1, 'quartile strip is embedded once');
  const stddevSvg = exporter.buildMapSvg({ ...base, stddevStrip: 'on', mapHeight: 320 }); // pillY=184u needs a taller map than this ratio gives
  assert.match(stddevSvg, /线长标准差 σ≈.* km · CV .*% · .* 条/, 'stddev strip uses shared measured geometry');
  assert.equal((stddevSvg.match(/线长标准差 σ≈/g) || []).length, 1, 'stddev strip is embedded once');
  const rangeSvg = exporter.buildMapSvg({ ...base, rangeStrip: 'on', mapHeight: 320 }); // pillY=206u needs a taller map than this ratio gives
  assert.match(rangeSvg, /线长极差 ≈.* km · .*–.* km · .* 条/, 'range strip uses shared measured geometry');
  assert.equal((rangeSvg.match(/线长极差 ≈/g) || []).length, 1, 'range strip is embedded once');
  const p90Svg = exporter.buildMapSvg({ ...base, p90Strip: 'on', mapHeight: 380 }); // pillY=228u needs a taller map
  assert.match(p90Svg, /线长P90 ≈.* km · .* 条/, 'P90 strip uses shared measured geometry');
  assert.equal((p90Svg.match(/线长P90 ≈/g) || []).length, 1, 'P90 strip is embedded once');
  const p10Svg = exporter.buildMapSvg({ ...base, p10Strip: 'on', mapHeight: 420 });
  const iqrSvg = exporter.buildMapSvg({ ...base, p10Strip: 'on', iqrStrip: 'on', mapHeight: 460 });
  const madSvg = exporter.buildMapSvg({ ...base, p10Strip: 'on', iqrStrip: 'on', madStrip: 'on', mapHeight: 500 });
  const trimmedMeanSvg = exporter.buildMapSvg({ ...base, p10Strip: 'on', iqrStrip: 'on', madStrip: 'on', trimmedMeanStrip: 'on', mapHeight: 540 });
  assert.match(iqrSvg, /线长IQR ≈.* km · 可测 .* 条/, 'IQR strip uses shared measured geometry');
  assert.equal((iqrSvg.match(/线长IQR ≈/g) || []).length, 1, 'IQR strip is embedded once');
  assert.match(madSvg, /线长MAD ≈.* km · 可测 .* 条/, 'MAD strip uses shared measured geometry');
  assert.equal((madSvg.match(/线长MAD ≈/g) || []).length, 1, 'MAD strip is embedded once');
  assert.ok(madSvg.indexOf('线长IQR') < madSvg.indexOf('线长MAD'));
  assert.match(trimmedMeanSvg, /线长10%截尾平均 ≈.* km · 可测/);
  assert.equal((trimmedMeanSvg.match(/线长10%截尾平均 ≈/g) || []).length, 1);
  assert.ok(trimmedMeanSvg.indexOf('线长MAD') < trimmedMeanSvg.indexOf('线长10%截尾平均'));
  const shortestSvg = exporter.buildMapSvg({ ...base, trimmedMeanStrip: 'on', shortestStrip: 'on', mapHeight: 560 });
  assert.match(shortestSvg, /最短线条 ≈ .* km · /);
  assert.equal((shortestSvg.match(/最短线条 ≈/g) || []).length, 1);
  assert.ok(shortestSvg.indexOf('线长10%截尾平均') < shortestSvg.indexOf('最短线条'));
  const geometricMeanSvg = exporter.buildMapSvg({ ...base, shortestStrip: 'on', geometricMeanStrip: 'on', mapHeight: 580 });
  assert.match(geometricMeanSvg, /线长几何平均 ≈ .* km · 可测 \d+ 条/);
  assert.equal((geometricMeanSvg.match(/线长几何平均 ≈/g) || []).length, 1);
  assert.ok(geometricMeanSvg.indexOf('最短线条') < geometricMeanSvg.indexOf('线长几何平均'));
  const harmonicMeanSvg = exporter.buildMapSvg({ ...base, shortestStrip: 'on', geometricMeanStrip: 'on', harmonicMeanStrip: 'on', mapHeight: 620 });
  assert.match(harmonicMeanSvg, /线长调和平均 ≈ .* km · 可测 \d+ 条/);
  assert.equal((harmonicMeanSvg.match(/线长调和平均 ≈/g) || []).length, 1);
  assert.ok(harmonicMeanSvg.indexOf('线长几何平均') < harmonicMeanSvg.indexOf('线长调和平均'));
  const rmsSvg = exporter.buildMapSvg({ ...base, geometricMeanStrip: 'on', harmonicMeanStrip: 'on', rmsStrip: 'on', mapHeight: 680 });
  assert.match(rmsSvg, /线长均方根 ≈ .* km · 可测 \d+ 条/);
  assert.equal((rmsSvg.match(/线长均方根 ≈/g) || []).length, 1);
  assert.ok(rmsSvg.indexOf('线长调和平均') < rmsSvg.indexOf('线长均方根'));
  const giniSvg = exporter.buildMapSvg({ ...base, rmsStrip: 'on', giniStrip: 'on', mapHeight: 700 });
  assert.match(giniSvg, /线长基尼系数 G=.* · 可测 \d+ 条/);
  assert.ok(giniSvg.indexOf('线长均方根') < giniSvg.indexOf('线长基尼系数'));
  const cvSvg = exporter.buildMapSvg({ ...base, giniStrip: 'on', cvStrip: 'on', mapHeight: 1400 });
  assert.match(cvSvg, /线长变异系数 CV=/);
  assert.ok(cvSvg.indexOf('线长基尼系数') < cvSvg.indexOf('线长变异系数 CV='));
  const skewnessSvg = exporter.buildMapSvg({ ...base, cvStrip: 'on', skewnessStrip: 'on', mapHeight: 780 });
  assert.match(skewnessSvg, /线长偏度 g=/);
  assert.ok(skewnessSvg.indexOf('线长变异系数 CV=') < skewnessSvg.indexOf('线长偏度 g='));
  const kurtosisSvg = exporter.buildMapSvg({ ...base, skewnessStrip: 'on', kurtosisStrip: 'on', mapHeight: 800 });
  assert.match(kurtosisSvg, /线长峰度 κ=/);
  assert.ok(kurtosisSvg.indexOf('线长偏度 g=') < kurtosisSvg.indexOf('线长峰度 κ='));
  const trimeanSvg = exporter.buildMapSvg({ ...base, kurtosisStrip: 'on', trimeanStrip: 'on', mapHeight: 820 });
  assert.match(trimeanSvg, /线长三均值 ≈/);
  assert.ok(trimeanSvg.indexOf('线长峰度 κ=') < trimeanSvg.indexOf('线长三均值 ≈'));
  const winsorizedSvg = exporter.buildMapSvg({ ...base, trimeanStrip: 'on', winsorizedMeanStrip: 'on', mapHeight: 840 });
  assert.match(winsorizedSvg, /Winsorized平均/);
  assert.ok(winsorizedSvg.indexOf('线长三均值 ≈') < winsorizedSvg.indexOf('Winsorized平均'));
  const contraharmonicSvg = exporter.buildMapSvg({ ...base, winsorizedMeanStrip: 'on', contraharmonicMeanStrip: 'on', mapHeight: 860 });
  assert.match(contraharmonicSvg, /线长反调和平均 ≈/);
  assert.ok(contraharmonicSvg.indexOf('Winsorized平均') < contraharmonicSvg.indexOf('线长反调和平均'));
  const midhingeSvg = exporter.buildMapSvg({ ...base, contraharmonicMeanStrip: 'on', midhingeStrip: 'on', mapHeight: 900 });
  assert.match(midhingeSvg, /线长中列数 ≈/);
  assert.ok(midhingeSvg.indexOf('线长反调和平均') < midhingeSvg.indexOf('线长中列数'));
  const qcdSvg = exporter.buildMapSvg({ ...base, midhingeStrip: 'on', quartileDispersionStrip: 'on', mapHeight: 920 });
  assert.match(qcdSvg, /线长四分位离散系数 QCD=/);
  assert.ok(qcdSvg.indexOf('线长中列数') < qcdSvg.indexOf('线长四分位离散系数'));
  const bowleySvg = exporter.buildMapSvg({ ...base, midhingeStrip: 'on', quartileDispersionStrip: 'on', bowleySkewnessStrip: 'on', mapHeight: 940 });
  assert.match(bowleySvg, /线长四分位偏度 B=/);
  assert.ok(bowleySvg.indexOf('线长四分位离散系数') < bowleySvg.indexOf('线长四分位偏度'));
  const midrangeSvg = exporter.buildMapSvg({ ...base, bowleySkewnessStrip: 'on', midrangeStrip: 'on', mapHeight: 962 });
  assert.match(midrangeSvg, /线长中程/);
  assert.ok(midrangeSvg.indexOf('线长四分位偏度') < midrangeSvg.indexOf('线长中程'));
  const aadSvg = exporter.buildMapSvg({ ...base, midrangeStrip: 'on', meanAbsoluteDeviationStrip: 'on', mapHeight: 984 });
  assert.match(aadSvg, /线长平均绝对偏差/);
  assert.ok(aadSvg.indexOf('线长中程') < aadSvg.indexOf('线长平均绝对偏差'));
  const pearsonSvg = exporter.buildMapSvg({ ...base, meanAbsoluteDeviationStrip: 'on', pearsonSkewnessStrip: 'on', mapHeight: 1020 });
  assert.match(pearsonSvg, /线长 Pearson 第二偏度 S=/);
  assert.ok(pearsonSvg.indexOf('线长平均绝对偏差') < pearsonSvg.indexOf('线长 Pearson 第二偏度'));
  assert.ok(iqrSvg.indexOf('线长P10') >= 0 && iqrSvg.indexOf('线长P10') < iqrSvg.indexOf('线长IQR'));
  assert.match(p10Svg, /线长P10 ≈.* km · 可测 .* 条/, 'P10 strip uses shared measured geometry');
  assert.equal((p10Svg.match(/线长P10 ≈/g) || []).length, 1, 'P10 strip is embedded once');
  assert.equal(exporter.escapeXml('<a>&"'), '&lt;a&gt;&amp;&quot;');
});

test('P2-14 magazine variants: geometry + SVG/HTML export consistency', () => {
  const p = presets.getPreset('cape-town');
  const mapH = mapHeightFor(RATIOS[1]); // 4:3, shortest map
  const raw = render.linesToPolylines(p.data, LAYOUT_W, mapH);
  const base = {
    preset: p, style: styles.getStyle('grid'), polylines: raw,
    mapWidth: LAYOUT_W, mapHeight: mapH,
    pinPx: proj.project(p.pin.lng, p.pin.lat, p.data.properties.bbox, LAYOUT_W, mapH),
    cityEn: p.cityEn, subtitle: p.subtitle, locationName: p.locationName,
    scaleKm: 5, scalePx: 80, pinCoords: proj.formatCoord(p.pin.lat, p.pin.lng),
    posterData: { distance: '', climb: '', date: '2026-12-13', calories: '' },
    conversionChoice: 'auto', slope: null, photoDataUri: null,
    totalWidth: LAYOUT_W, totalHeight: Math.round((LAYOUT_W * 3) / 4), mapHeightPx: mapH,
    titleStyle: 'magazine', titlePos: 'right',
  };
  assert.deepEqual(render.MAGAZINE_VARIANTS.map((v) => v.id), ['classic', 'minimal', 'vertical', 'stamp']);
  assert.equal(render.normalizeMagVariant('bogus'), 'classic');
  assert.equal(render.normalizeMagVariant(undefined), 'classic');
  // Minimal zone is strictly smaller than the standard magazine zone.
  const zoneClassic = render.titleZoneFor({ titleStyle: 'magazine', titlePos: 'right', cityEn: p.cityEn, mapWidth: LAYOUT_W });
  const zoneMin = render.titleZoneFor({ titleStyle: 'magazine', titlePos: 'right', magVariant: 'minimal', cityEn: p.cityEn, mapWidth: LAYOUT_W });
  assert.ok(zoneMin.y1 < zoneClassic.y1 && zoneMin.x0 > zoneClassic.x0, 'minimal zone smaller');
  // Vertical column fits the shortest map even for the longest preset name.
  for (const pr of presets.MAP_PHOTO_PRESETS) {
    const m = render.verticalTitleMetrics(pr.cityEn);
    assert.ok(14 + m.height <= mapH - 30, `${pr.id} vertical column fits 4:3 (${m.height}px)`);
    assert.equal(m.letters.join(''), pr.cityEn.replace(/\s+/g, ''));
  }
  // SVG: each variant carries its marker geometry + frame + coords.
  const minSvg = exporter.buildMapSvg({ ...base, magVariant: 'minimal' });
  assert.ok(minSvg.includes('font-size="15"') && minSvg.includes('CAPE TOWN') && minSvg.includes(base.pinCoords), 'minimal svg');
  assert.ok(minSvg.includes('<rect x="8" y="8"'), 'minimal svg frame');
  const vertSvg = exporter.buildMapSvg({ ...base, magVariant: 'vertical' });
  for (const ch of 'CAPETOWN') assert.ok(vertSvg.includes(`>${ch}</text>`), `vertical svg letter ${ch}`);
  assert.ok(vertSvg.includes(base.pinCoords), 'vertical svg coords');
  const stampSvg = exporter.buildMapSvg({ ...base, magVariant: 'stamp' });
  assert.ok(stampSvg.includes('rotate(-8 58 58)') && stampSvg.includes('2026-12-13'), 'stamp svg date');
  assert.ok(stampSvg.includes('CAPE TOWN') && stampSvg.includes(base.pinCoords), 'stamp svg city+coords');
  // Stamp date falls back to stampDate when posterData.date is empty.
  const stampFallback = exporter.buildMapSvg({ ...base, magVariant: 'stamp', posterData: { date: '' }, stampDate: '2026-01-02' });
  assert.ok(stampFallback.includes('2026-01-02'), 'stamp svg date fallback');
  // HTML/PDF overlay: same variants, same markers.
  const minHtml = exporter.buildExportHtml({ ...base, magVariant: 'minimal' });
  assert.ok(minHtml.includes('magCityMin') && minHtml.includes('CAPE TOWN'), 'minimal html');
  const vertHtml = exporter.buildExportHtml({ ...base, magVariant: 'vertical' });
  assert.ok(vertHtml.includes('magVert') && vertHtml.includes('C<br/>A<br/>P<br/>E'), 'vertical html letters');
  const stampHtml = exporter.buildExportHtml({ ...base, magVariant: 'stamp' });
  assert.ok(stampHtml.includes('magStamp') && stampHtml.includes('2026-12-13'), 'stamp html date');
  // Unknown variant renders the standard block (back-compat).
  const bogusSvg = exporter.buildMapSvg({ ...base, magVariant: 'bogus' });
  assert.ok(bogusSvg.includes('font-size="24"'), 'bogus variant = standard magazine');
});

test('P2-15 data variants: cells/hero honesty + SVG/HTML export consistency', () => {
  assert.deepEqual(render.DATA_VARIANTS.map((v) => v.id), ['classic', 'grid', 'big', 'right']);
  assert.equal(render.normalizeDataVariant('bogus'), 'classic');
  assert.equal(render.normalizeDataVariant(undefined), 'classic');
  const full = { distance: '12.5 km', climb: '850', altitude: '3200米', date: '2026-12-13', weather: '晴 -2°C', calories: '940大卡' };
  const cells = render.dataCells(full);
  assert.deepEqual(cells.map((c) => c.key), ['distance', 'climb', 'altitude', 'calories', 'date', 'weather']);
  assert.deepEqual(cells.map((c) => c.value), ['12.5 KM', '850 M', '3200 M', '940 KCAL', '2026-12-13', '晴 -2°C']);
  // Honest empties: nothing filled -> no cells, no hero, empty data line.
  assert.deepEqual(render.dataCells({}), []);
  assert.equal(render.dataHero({}).hero, null);
  assert.equal(render.posterDataLine({}), '');
  assert.ok(render.posterDataLine(full).includes('海拔 3200 M'));
  assert.ok(render.posterDataLine(full).includes('晴 -2°C'));
  assert.ok(render.posterDataLine(full).includes('消耗 940 KCAL'));
  const wrapped = render.posterDataLines(full);
  assert.ok(wrapped.length >= 2 && wrapped.every((l) => l.length <= 36), `data line wraps: ${wrapped.join(" / ")}`);
  assert.deepEqual(render.posterDataLines({}), []);
  const hero = render.dataHero(full);
  assert.equal(hero.hero.key, 'distance');
  assert.ok(hero.restLine.includes('海拔 3200 M') && hero.restLine.includes('天气 晴 -2°C'));
  // Grid metrics: 6 cells -> 2 rows of 3, fits layout width.
  const g = render.dataGridMetrics(cells, LAYOUT_W);
  assert.equal(g.rows, 2); assert.equal(g.cols, 3);
  assert.ok(16 + g.width <= LAYOUT_W, 'grid width fits');
  const p = presets.getPreset('cape-town');
  const mapH = mapHeightFor(RATIOS[1]);
  const raw = render.linesToPolylines(p.data, LAYOUT_W, mapH);
  const base = {
    preset: p, style: styles.getStyle('grid'), polylines: raw,
    mapWidth: LAYOUT_W, mapHeight: mapH,
    pinPx: proj.project(p.pin.lng, p.pin.lat, p.data.properties.bbox, LAYOUT_W, mapH),
    cityEn: p.cityEn, subtitle: p.subtitle, locationName: p.locationName,
    scaleKm: 5, scalePx: 80, pinCoords: proj.formatCoord(p.pin.lat, p.pin.lng),
    posterData: full, conversionChoice: 'auto', slope: null, photoDataUri: null,
    totalWidth: LAYOUT_W, totalHeight: Math.round((LAYOUT_W * 3) / 4), mapHeightPx: mapH,
    titleStyle: 'data', titlePos: 'right',
  };
  const gridSvg = exporter.buildMapSvg({ ...base, dataVariant: 'grid' });
  for (const t of ['里程', '12.5 KM', '海拔', '3200 M', '天气', '晴 -2°C']) assert.ok(gridSvg.includes(t), `grid svg ${t}`);
  assert.ok(gridSvg.includes('<rect x="8" y="8"'), 'grid svg frame');
  const bigSvg = exporter.buildMapSvg({ ...base, dataVariant: 'big' });
  assert.ok(bigSvg.includes('font-size="30"') && bigSvg.includes('12.5 KM'), 'big svg hero');
  assert.ok(bigSvg.includes('海拔 3200 M'), 'big svg rest line');
  const rightSvg = exporter.buildMapSvg({ ...base, dataVariant: 'right' });
  assert.ok(rightSvg.includes('text-anchor="end"') && rightSvg.includes('2026-12-13'), 'right svg anchored');
  const bogusSvg = exporter.buildMapSvg({ ...base, dataVariant: 'bogus' });
  assert.ok(!bogusSvg.includes('text-anchor="end"') && bogusSvg.includes('12.5 KM'), 'bogus variant = standard data');
  // Empty posterData: no invented weather/altitude anywhere.
  const emptySvg = exporter.buildMapSvg({ ...base, dataVariant: 'grid', posterData: {} });
  assert.ok(!emptySvg.includes('海拔') && !emptySvg.includes('天气'), 'empty grid invents nothing');
  const gridHtml = exporter.buildExportHtml({ ...base, dataVariant: 'grid' });
  assert.ok(gridHtml.includes('dataGrid') && gridHtml.includes('3200 M'), 'grid html');
  const bigHtml = exporter.buildExportHtml({ ...base, dataVariant: 'big' });
  assert.ok(bigHtml.includes('dataHero') && bigHtml.includes('12.5 KM'), 'big html');
  const rightHtml = exporter.buildExportHtml({ ...base, dataVariant: 'right' });
  assert.ok(rightHtml.includes('dataTitleRight'), 'right html');
});

test('P2-16 classic variants: geometry + SVG/HTML export consistency', () => {
  assert.deepEqual(render.CLASSIC_VARIANTS.map((v) => v.id), ['classic', 'right', 'center', 'coord']);
  assert.equal(render.normalizeClassicVariant('bogus'), 'classic');
  assert.equal(render.normalizeClassicVariant(undefined), 'classic');
  const p = presets.getPreset('cape-town');
  const mapH = mapHeightFor(RATIOS[1]); // 4:3, shortest map
  const raw = render.linesToPolylines(p.data, LAYOUT_W, mapH);
  const base = {
    preset: p, style: styles.getStyle('grid'), polylines: raw,
    mapWidth: LAYOUT_W, mapHeight: mapH,
    pinPx: proj.project(p.pin.lng, p.pin.lat, p.data.properties.bbox, LAYOUT_W, mapH),
    cityEn: p.cityEn, subtitle: p.subtitle, locationName: p.locationName,
    scaleKm: 5, scalePx: 80, pinCoords: proj.formatCoord(p.pin.lat, p.pin.lng),
    posterData: {}, conversionChoice: 'auto', slope: null, photoDataUri: null,
    totalWidth: LAYOUT_W, totalHeight: Math.round((LAYOUT_W * 3) / 4), mapHeightPx: mapH,
    titleStyle: 'classic', titlePos: 'right',
  };
  // Zones: standard unchanged (y1 66, left), right mirrored, center
  // centred, coord taller (coords + rule).
  const zStd = render.titleZoneFor({ titleStyle: 'classic', cityEn: p.cityEn, subtitle: p.subtitle, mapWidth: LAYOUT_W });
  assert.equal(zStd.x0, 0); assert.equal(zStd.y1, 66);
  const zRight = render.titleZoneFor({ titleStyle: 'classic', classicVariant: 'right', cityEn: p.cityEn, subtitle: p.subtitle, mapWidth: LAYOUT_W });
  assert.equal(zRight.x1, LAYOUT_W); assert.equal(zRight.y1, 66);
  const zCenter = render.titleZoneFor({ titleStyle: 'classic', classicVariant: 'center', cityEn: p.cityEn, subtitle: p.subtitle, mapWidth: LAYOUT_W });
  assert.ok(Math.abs((zCenter.x0 + zCenter.x1) / 2 - LAYOUT_W / 2) < 1, 'center zone centred');
  const zCoord = render.titleZoneFor({ titleStyle: 'classic', classicVariant: 'coord', cityEn: p.cityEn, subtitle: p.subtitle, mapWidth: LAYOUT_W });
  assert.equal(zCoord.y1, 88);
  // SVG: title in every variant; frame except standard; coord carries
  // pin coords + rule; right/center anchored.
  const stdSvg = exporter.buildMapSvg({ ...base });
  assert.ok(stdSvg.includes('>CAPE TOWN<') && !stdSvg.includes('<rect x="8" y="8"'), 'classic standard svg title, no frame');
  const rightSvg = exporter.buildMapSvg({ ...base, classicVariant: 'right' });
  assert.ok(rightSvg.includes('text-anchor="end"') && rightSvg.includes('<rect x="8" y="8"'), 'classic right svg anchored + frame');
  const centerSvg = exporter.buildMapSvg({ ...base, classicVariant: 'center' });
  assert.ok(centerSvg.includes('text-anchor="middle"') && centerSvg.includes('<rect x="8" y="8"'), 'classic center svg anchored + frame');
  const coordSvg = exporter.buildMapSvg({ ...base, classicVariant: 'coord' });
  assert.ok(coordSvg.includes(base.pinCoords) && coordSvg.includes('<line x1="16" y1="82"'), 'classic coord svg coords + rule');
  assert.ok(coordSvg.includes('<rect x="8" y="8"'), 'classic coord svg frame');
  const bogusSvg = exporter.buildMapSvg({ ...base, classicVariant: 'bogus' });
  assert.ok(bogusSvg.includes('>CAPE TOWN<') && !bogusSvg.includes('<rect x="8" y="8"'), 'bogus variant = standard classic');
  // HTML/PDF overlay: same variants, title drawn once (SVG part empty).
  const rightHtml = exporter.buildExportHtml({ ...base, classicVariant: 'right' });
  assert.ok(rightHtml.includes('titleRight') && rightHtml.includes('magFrame'), 'classic right html');
  assert.equal(rightHtml.split('CAPE TOWN').length - 1, 1, 'classic title not doubled in html');
  const centerHtml = exporter.buildExportHtml({ ...base, classicVariant: 'center' });
  assert.ok(centerHtml.includes('titleCenter'), 'classic center html');
  const coordHtml = exporter.buildExportHtml({ ...base, classicVariant: 'coord' });
  assert.ok(coordHtml.includes('classicCoord') && coordHtml.includes(base.pinCoords) && coordHtml.includes('classicRule'), 'classic coord html');
  const stdHtml = exporter.buildExportHtml({ ...base });
  assert.ok(stdHtml.includes('CAPE TOWN') && !stdHtml.includes('class="magFrame"'), 'classic standard html frameless');
});

test('P2-9 cache: single-current eviction, stats, clear to zero', async () => {
  const mk = (lng) => ({
    type: 'FeatureCollection',
    properties: { bbox: [lng, 22.5, lng + 0.08, 22.56] },
    features: [{ type: 'Feature', properties: { kind: 'major' }, geometry: { type: 'LineString', coordinates: [[lng, 22.5], [lng + 0.01, 22.51]] } }],
  });
  await cache.clearCache();
  await cache.saveMapData(mk(114.4), 'A');
  let st = await cache.cacheStats();
  assert.equal(st.entries, 1);
  await new Promise((r) => setTimeout(r, 5));
  await cache.saveMapData(mk(2.3), 'B');
  st = await cache.cacheStats();
  assert.equal(st.entries, 1, 'only newest region kept');
  const hit = await cache.getCachedMapData({ lat: 22.53, lng: 2.34 });
  assert.ok(hit && hit.entry.label === 'B', 'cache hit for current region');
  const miss = await cache.getCachedMapData({ lat: 22.53, lng: 114.44 });
  assert.equal(miss, null, 'evicted region no longer cached');
  const cleared = await cache.clearCache();
  assert.equal(cleared.deleted, 1);
  st = await cache.cacheStats();
  assert.equal(st.entries, 0, 'clear leaves zero entries');
  assert.equal(st.totalBytes, 0);
  // Pending requests dedupe by 0.01-degree key.
  await cache.clearPendingRequests();
  const r1 = await cache.addPendingRequest({ center: { lat: 48.8566, lng: 2.3522 }, label: 'Paris' });
  const r2 = await cache.addPendingRequest({ center: { lat: 48.8571, lng: 2.3519 }, label: 'Paris again' });
  assert.equal(r1.added, true);
  assert.equal(r2.added, false, 'pending request deduped');
  await cache.clearPendingRequests();
});

test('P2-7 downloader: 429 long Retry-After fast-fails, no Overpass attempt', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return {
      status: 429, ok: false,
      headers: { get: (h) => (h === 'Retry-After' ? '3600' : null) },
      text: async () => '',
    };
  };
  try {
    const started = Date.now();
    await assert.rejects(
      () => downloader.fetchMapDataForCenter({ lat: 48.8566, lng: 2.3522 }, 'Paris'),
      (e) => e.rateLimited === true && /OSM 限速，约 1 小时后再试/.test(e.message),
    );
    assert.ok(Date.now() - started < 5000, 'fast fail, no retry sleep');
    assert.equal(calls.length, 1, 'single OSM call, Overpass skipped');
    assert.ok(calls[0].includes('api.openstreetmap.org'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('P2-7 downloader: OSM failure falls back to Overpass; both fail = honest error', async () => {
  const realFetch = globalThis.fetch;
  const realSetTimeout = globalThis.setTimeout;
  // Between-slice sleep is 10s; make only that delay instant in tests.
  globalThis.setTimeout = (fn, ms, ...a) => (ms === 10000 ? realSetTimeout(fn, 0, ...a) : realSetTimeout(fn, ms, ...a));
  const overpassJson = {
    elements: [{
      type: 'way', tags: { highway: 'primary', name: 'Test Road' },
      geometry: [{ lon: 2.32, lat: 48.84 }, { lon: 2.34, lat: 48.85 }, { lon: 2.36, lat: 48.86 }],
    }],
  };
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes('openstreetmap.org')) {
        return { status: 500, ok: false, headers: { get: () => null }, text: async () => '' };
      }
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => overpassJson, text: async () => '' };
    };
    const res = await downloader.fetchMapDataForCenter({ lat: 48.8566, lng: 2.3522 }, 'Paris');
    assert.equal(res.source, 'overpass');
    assert.equal(res.partial, true);
    assert.ok(res.total >= 1 && res.bytes > 0 && res.fetchMs >= 0, 'size/time accounting present');

    globalThis.fetch = async () => ({ status: 500, ok: false, headers: { get: () => null }, text: async () => '', json: async () => ({}) });
    await assert.rejects(
      () => downloader.fetchMapDataForCenter({ lat: 48.8566, lng: 2.3522 }, 'Paris'),
      /申请采集此地/,
      'both routes fail -> honest message with next step',
    );
  } finally {
    globalThis.fetch = realFetch;
    globalThis.setTimeout = realSetTimeout;
  }
});

test('pending requests: add/dedupe/validate/export roundtrip via cache', async () => {
  await cache.clearPendingRequests();
  const r1 = await downloader.requestRegion({ lat: 29.563, lng: 106.554 }, 'Alpha');
  assert.equal(r1.added, true);
  const r2 = await downloader.requestRegion({ lat: 29.561, lng: 106.552 }, 'Alpha dup');
  assert.equal(r2.added, false); // same 0.01-deg key
  await assert.rejects(
    () => downloader.requestRegion({ lat: 999, lng: 0 }, 'Bad'),
    /坐标无效/);
  const list = await cache.listPendingRequests();
  assert.equal(list.length, 1);
  const { doc, dropped, duplicates } = pending.buildRequestsExport(
    [...list, { center: { lat: 29.56, lng: 106.55 } }, { center: { lat: -999, lng: 0 } }]);
  assert.equal(doc.requests.length, 1);
  assert.equal(duplicates, 1);
  assert.equal(dropped.length, 1);
  await cache.clearPendingRequests();
  assert.equal((await cache.listPendingRequests()).length, 0);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

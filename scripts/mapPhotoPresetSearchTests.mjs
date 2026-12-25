// Map Photo preset search / favorites tests (2026-12-14 batch).
// Run on the build machine:  node scripts/mapPhotoPresetSearchTests.mjs
// Covers lib/mapPhoto/presetSearch.js against the real 245-preset
// registry fields (parsed from presets.js, data files not loaded):
// search tokens, continent grouping counts, favorites pinning and
// the shown/total reconciliation invariant.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-preset-search-'));
fs.copyFileSync(path.join(root, 'lib/mapPhoto/presetSearch.js'), path.join(tmp, 'presetSearch.mjs'));
const {
  CONTINENT_ORDER, normalizeSearchText, searchPresets, sanitizeFavorites,
  toggleFavorite, parseFavorites, buildPresetSections,
} = await import(path.join(tmp, 'presetSearch.mjs'));

// Parse the real registry entries (id/continent/country/city fields)
// without importing the bundled GeoJSON data modules.
const src = fs.readFileSync(path.join(root, 'lib/mapPhoto/presets.js'), 'utf8');
const presets = [];
for (const block of src.split(/\n  \{\n/).slice(1)) {
  const field = (name) => {
    const m = block.match(new RegExp(`${name}: '([^']*)'`));
    return m ? m[1] : '';
  };
  if (!field('id')) continue;
  presets.push({
    id: field('id'), continent: field('continent'), country: field('country'),
    cityEn: field('cityEn'), cityCn: field('cityCn'), short: field('short'),
    subtitle: field('subtitle'), locationName: field('locationName'),
    locationCn: field('locationCn'),
  });
}

test('registry parses to 210 presets with known continent counts', () => {
  assert.equal(presets.length, 245);
  const counts = {};
  for (const p of presets) counts[p.continent] = (counts[p.continent] || 0) + 1;
  assert.deepEqual(counts, {
    Asia: 7, Europe: 216, 'North America': 8,
    'South America': 1, Africa: 8, Oceania: 5,
  });
  assert.equal(new Set(presets.map((p) => p.id)).size, 245);
  assert.deepEqual(searchPresets(presets, 'modena').map((p) => p.id), ['modena']);
  assert.deepEqual(searchPresets(presets, '摩德纳').map((p) => p.id), ['modena']);
  assert.deepEqual(searchPresets(presets, 'parma').map((p) => p.id), ['parma']);
  assert.deepEqual(searchPresets(presets, '帕尔马').map((p) => p.id), ['parma']);
  assert.deepEqual(searchPresets(presets, 'regensburg').map((p) => p.id), ['regensburg']);
  assert.deepEqual(searchPresets(presets, 'nuremberg').map((p) => p.id), ['nuremberg']);
  assert.deepEqual(searchPresets(presets, 'augsburg').map((p) => p.id), ['augsburg']);
  assert.deepEqual(searchPresets(presets, 'wuerzburg').map((p) => p.id), ['wuerzburg']);
  assert.deepEqual(searchPresets(presets, 'bamberg').map((p) => p.id), ['bamberg']);
  assert.deepEqual(searchPresets(presets, '班贝格').map((p) => p.id), ['bamberg']);
  assert.deepEqual(searchPresets(presets, 'bayreuth').map((p) => p.id), ['bayreuth']);
  assert.deepEqual(searchPresets(presets, 'rothenburg').map((p) => p.id), ['rothenburg']);
  assert.deepEqual(searchPresets(presets, '罗滕堡').map((p) => p.id), ['rothenburg']);
  assert.deepEqual(searchPresets(presets, 'erlangen').map((p) => p.id), ['erlangen']);
  assert.deepEqual(searchPresets(presets, '埃尔朗根').map((p) => p.id), ['erlangen']);
  assert.deepEqual(searchPresets(presets, 'ingolstadt').map((p) => p.id), ['ingolstadt']);
  assert.deepEqual(searchPresets(presets, 'freising').map((p) => p.id), ['freising']);
  assert.deepEqual(searchPresets(presets, '弗赖辛').map((p) => p.id), ['freising']);
  assert.deepEqual(searchPresets(presets, 'ansbach').map((p) => p.id), ['ansbach']);
  assert.deepEqual(searchPresets(presets, '安斯巴赫').map((p) => p.id), ['ansbach']);
  assert.deepEqual(searchPresets(presets, 'amberg').map((p) => p.id), ['bamberg', 'amberg']);
  assert.deepEqual(searchPresets(presets, '安贝格').map((p) => p.id), ['amberg']);
  assert.deepEqual(searchPresets(presets, 'passau').map((p) => p.id), ['passau']);
  assert.deepEqual(searchPresets(presets, '帕绍').map((p) => p.id), ['passau']);
  assert.deepEqual(searchPresets(presets, 'landshut').map((p) => p.id), ['landshut']);
  assert.deepEqual(searchPresets(presets, '兰茨胡特').map((p) => p.id), ['landshut']);
  assert.deepEqual(searchPresets(presets, 'rosenheim').map((p) => p.id), ['rosenheim']);
  assert.deepEqual(searchPresets(presets, '罗森海姆').map((p) => p.id), ['rosenheim']);
  assert.deepEqual(searchPresets(presets, 'kempten').map((p) => p.id), ['kempten']);
  assert.deepEqual(searchPresets(presets, '肯普滕').map((p) => p.id), ['kempten']);
  assert.deepEqual(searchPresets(presets, 'fuessen').map((p) => p.id), ['fuessen']);
  assert.deepEqual(searchPresets(presets, '菲森').map((p) => p.id), ['fuessen']);
  assert.deepEqual(searchPresets(presets, 'garmisch').map((p) => p.id), ['garmisch']);
  assert.deepEqual(searchPresets(presets, '加尔米施').map((p) => p.id), ['garmisch']);
  assert.deepEqual(searchPresets(presets, 'berchtesgaden').map((p) => p.id), ['berchtesgaden']);
  assert.deepEqual(searchPresets(presets, '贝希特斯加登').map((p) => p.id), ['berchtesgaden']);
  assert.deepEqual(searchPresets(presets, 'oberstdorf').map((p) => p.id), ['oberstdorf']);
  assert.deepEqual(searchPresets(presets, '奥伯斯多夫').map((p) => p.id), ['oberstdorf']);
  assert.deepEqual(searchPresets(presets, 'mittenwald').map((p) => p.id), ['mittenwald']);
  assert.deepEqual(searchPresets(presets, '米滕瓦尔德').map((p) => p.id), ['mittenwald']);
  assert.deepEqual(searchPresets(presets, 'badtoelz').map((p) => p.id), ['badtoelz']);
  assert.deepEqual(searchPresets(presets, '巴特特尔茨').map((p) => p.id), ['badtoelz']);
  assert.deepEqual(searchPresets(presets, 'tegernsee').map((p) => p.id), ['tegernsee']);
  assert.deepEqual(searchPresets(presets, '泰根湖').map((p) => p.id), ['tegernsee']);
  assert.deepEqual(searchPresets(presets, 'schliersee').map((p) => p.id), ['schliersee']);
  assert.deepEqual(searchPresets(presets, '施利尔湖').map((p) => p.id), ['schliersee']);
  assert.deepEqual(searchPresets(presets, 'chiemsee').map((p) => p.id), ['chiemsee']);
  assert.deepEqual(searchPresets(presets, '基姆湖').map((p) => p.id), ['chiemsee']);
  assert.deepEqual(searchPresets(presets, 'koenigssee').map((p) => p.id), ['koenigssee']);
  assert.deepEqual(searchPresets(presets, '国王湖').map((p) => p.id), ['koenigssee']);
  assert.deepEqual(searchPresets(presets, 'badreichenhall').map((p) => p.id), ['badreichenhall']);
  assert.deepEqual(searchPresets(presets, '巴特赖兴哈尔').map((p) => p.id), ['badreichenhall']);
  assert.deepEqual(searchPresets(presets, 'traunstein').map((p) => p.id), ['traunstein']);
  assert.deepEqual(searchPresets(presets, '特劳恩施泰因').map((p) => p.id), ['traunstein']);
  assert.deepEqual(searchPresets(presets, 'wasserburg').map((p) => p.id), ['wasserburg']);
  assert.deepEqual(searchPresets(presets, '瓦瑟堡').map((p) => p.id), ['wasserburg']);
  assert.deepEqual(searchPresets(presets, 'burghausen').map((p) => p.id), ['burghausen']);
  assert.deepEqual(searchPresets(presets, '布格豪森').map((p) => p.id), ['burghausen']);
  assert.deepEqual(searchPresets(presets, 'muehldorf').map((p) => p.id), ['muehldorf']);
  assert.deepEqual(searchPresets(presets, '米尔多夫').map((p) => p.id), ['muehldorf']);
  assert.deepEqual(searchPresets(presets, 'altoetting').map((p) => p.id), ['altoetting']);
  assert.deepEqual(searchPresets(presets, '阿尔特廷').map((p) => p.id), ['altoetting']);
  assert.deepEqual(searchPresets(presets, 'simbach').map((p) => p.id), ['simbach']);
  assert.deepEqual(searchPresets(presets, '辛巴赫').map((p) => p.id), ['simbach']);
  assert.deepEqual(searchPresets(presets, 'pfarrkirchen').map((p) => p.id), ['pfarrkirchen']);
  assert.deepEqual(searchPresets(presets, '法尔基兴').map((p) => p.id), ['pfarrkirchen']);
  assert.deepEqual(searchPresets(presets, 'deggendorf').map((p) => p.id), ['deggendorf']);
  assert.deepEqual(searchPresets(presets, '代根多夫').map((p) => p.id), ['deggendorf']);
  assert.deepEqual(searchPresets(presets, 'straubing').map((p) => p.id), ['straubing']);
  assert.deepEqual(searchPresets(presets, '施特劳宾').map((p) => p.id), ['straubing']);
  assert.deepEqual(searchPresets(presets, 'cham').map((p) => p.id), ['cham', 'fischamend']);
  assert.deepEqual(searchPresets(presets, '卡姆').map((p) => p.id), ['cham']);
  assert.deepEqual(searchPresets(presets, 'weiden').map((p) => p.id), ['weiden']);
  assert.deepEqual(searchPresets(presets, '魏登').map((p) => p.id), ['weiden']);
  assert.deepEqual(searchPresets(presets, 'schwandorf').map((p) => p.id), ['schwandorf']);
  assert.deepEqual(searchPresets(presets, '施万多夫').map((p) => p.id), ['schwandorf']);
  assert.deepEqual(searchPresets(presets, 'neumarkt').map((p) => p.id), ['neumarkt']);
  assert.deepEqual(searchPresets(presets, '纽马克特').map((p) => p.id), ['neumarkt']);
  assert.deepEqual(searchPresets(presets, 'eichstaett').map((p) => p.id), ['eichstaett']);
  assert.deepEqual(searchPresets(presets, '艾希施泰特').map((p) => p.id), ['eichstaett']);
  assert.deepEqual(searchPresets(presets, 'donauwoerth').map((p) => p.id), ['donauwoerth']);
  assert.deepEqual(searchPresets(presets, '多瑙沃特').map((p) => p.id), ['donauwoerth']);
  assert.deepEqual(searchPresets(presets, 'noerdlingen').map((p) => p.id), ['noerdlingen']);
  assert.deepEqual(searchPresets(presets, '讷德林根').map((p) => p.id), ['noerdlingen']);
  assert.deepEqual(searchPresets(presets, 'dinkelsbuehl').map((p) => p.id), ['dinkelsbuehl']);
  assert.deepEqual(searchPresets(presets, '丁克尔斯比尔').map((p) => p.id), ['dinkelsbuehl']);
  assert.deepEqual(searchPresets(presets, 'feuchtwangen').map((p) => p.id), ['feuchtwangen']);
  assert.deepEqual(searchPresets(presets, '福伊希特万根').map((p) => p.id), ['feuchtwangen']);
  assert.deepEqual(searchPresets(presets, 'schillingsfuerst').map((p) => p.id), ['schillingsfuerst']);
  assert.deepEqual(searchPresets(presets, '希林斯菲斯特').map((p) => p.id), ['schillingsfuerst']);
  assert.deepEqual(searchPresets(presets, 'ochsenfurt').map((p) => p.id), ['ochsenfurt']);
  assert.deepEqual(searchPresets(presets, '奥克森富特').map((p) => p.id), ['ochsenfurt']);
  assert.deepEqual(searchPresets(presets, 'kitzingen').map((p) => p.id), ['kitzingen']);
  assert.deepEqual(searchPresets(presets, '基青根').map((p) => p.id), ['kitzingen']);
  assert.deepEqual(searchPresets(presets, 'forchheim').map((p) => p.id), ['forchheim']);
  assert.deepEqual(searchPresets(presets, '弗希海姆').map((p) => p.id), ['forchheim']);
  assert.deepEqual(searchPresets(presets, 'pottenstein').map((p) => p.id), ['pottenstein']);
  assert.deepEqual(searchPresets(presets, '波滕施泰因').map((p) => p.id), ['pottenstein']);
  assert.deepEqual(searchPresets(presets, 'pegnitz').map((p) => p.id), ['pegnitz']);
  assert.deepEqual(searchPresets(presets, '佩格尼茨').map((p) => p.id), ['pegnitz']);
  assert.deepEqual(searchPresets(presets, 'auerbach').map((p) => p.id), ['auerbach']);
  assert.deepEqual(searchPresets(presets, '奥尔巴赫').map((p) => p.id), ['auerbach']);
  assert.deepEqual(searchPresets(presets, 'eschenbach').map((p) => p.id), ['eschenbach', 'windischeschenbach']);
  assert.deepEqual(searchPresets(presets, '埃申巴赫').map((p) => p.id), ['eschenbach', 'windischeschenbach']);
  assert.deepEqual(searchPresets(presets, 'kemnath').map((p) => p.id), ['kemnath']);
  assert.deepEqual(searchPresets(presets, '凯姆纳特').map((p) => p.id), ['kemnath']);
  assert.deepEqual(searchPresets(presets, 'tirschenreuth').map((p) => p.id), ['tirschenreuth']);
  assert.deepEqual(searchPresets(presets, '蒂尔申罗伊特').map((p) => p.id), ['tirschenreuth']);
  assert.deepEqual(searchPresets(presets, 'erbendorf').map((p) => p.id), ['erbendorf']);
  assert.deepEqual(searchPresets(presets, '埃尔本多夫').map((p) => p.id), ['erbendorf']);
  assert.deepEqual(searchPresets(presets, 'windischeschenbach').map((p) => p.id), ['windischeschenbach']);
  assert.deepEqual(searchPresets(presets, '文迪施埃申巴赫').map((p) => p.id), ['windischeschenbach']);
  assert.deepEqual(searchPresets(presets, 'neustadt').map((p) => p.id), ['neustadt', 'neustadtdonau']);
  assert.deepEqual(searchPresets(presets, '诺伊施塔特').map((p) => p.id), ['neustadt', 'neustadtdonau']);
  assert.deepEqual(searchPresets(presets, 'vohenstrauss').map((p) => p.id), ['vohenstrauss']);
  assert.deepEqual(searchPresets(presets, '福恩施特劳斯').map((p) => p.id), ['vohenstrauss']);
  assert.deepEqual(searchPresets(presets, 'nabburg').map((p) => p.id), ['nabburg']);
  assert.deepEqual(searchPresets(presets, 'schwarzenfeld').map((p) => p.id), ['schwarzenfeld']);
  assert.deepEqual(searchPresets(presets, 'burglengenfeld').map((p) => p.id), ['burglengenfeld']);
  assert.deepEqual(searchPresets(presets, 'kallmuenz').map((p) => p.id), ['kallmuenz']);
  assert.deepEqual(searchPresets(presets, 'regenstauf').map((p) => p.id), ['regenstauf']);
  assert.deepEqual(searchPresets(presets, 'lappersdorf').map((p) => p.id), ['lappersdorf']);
  assert.deepEqual(searchPresets(presets, 'donaustauf').map((p) => p.id), ['donaustauf']);
  assert.deepEqual(searchPresets(presets, 'woerth').map((p) => p.id), ['donauwoerth', 'woerth', 'goldwoerth']);
  assert.deepEqual(searchPresets(presets, 'bogen').map((p) => p.id), ['bogen']);
  assert.deepEqual(searchPresets(presets, 'plattling').map((p) => p.id), ['plattling']);
  assert.deepEqual(searchPresets(presets, 'osterhofen').map((p) => p.id), ['osterhofen']);
  assert.deepEqual(searchPresets(presets, 'vilshofen').map((p) => p.id), ['vilshofen']);
  assert.deepEqual(searchPresets(presets, 'hauzenberg').map((p) => p.id), ['hauzenberg']);
  assert.deepEqual(searchPresets(presets, 'waldkirchen').map((p) => p.id), ['waldkirchen']);
  assert.deepEqual(searchPresets(presets, 'freyung').map((p) => p.id), ['freyung']);
  assert.deepEqual(searchPresets(presets, 'grafenau').map((p) => p.id), ['grafenau']);
  assert.deepEqual(searchPresets(presets, 'schoenberg').map((p) => p.id), ['schoenberg']);
  assert.deepEqual(searchPresets(presets, 'tittling').map((p) => p.id), ['tittling']);
  assert.deepEqual(searchPresets(presets, 'eging').map((p) => p.id), ['eging']);
  assert.deepEqual(searchPresets(presets, 'hutthurm').map((p) => p.id), ['hutthurm']);
  assert.deepEqual(searchPresets(presets, 'salzweg').map((p) => p.id), ['salzweg']);
  assert.deepEqual(searchPresets(presets, 'fuerstenzell').map((p) => p.id), ['fuerstenzell']);
  assert.deepEqual(searchPresets(presets, 'ortenburg').map((p) => p.id), ['ortenburg']);
  assert.deepEqual(searchPresets(presets, 'aidenbach').map((p) => p.id), ['aidenbach']);
  assert.deepEqual(searchPresets(presets, 'arnstorf').map((p) => p.id), ['arnstorf']);
  assert.deepEqual(searchPresets(presets, 'landauisar').map((p) => p.id), ['landauisar']);
  assert.deepEqual(searchPresets(presets, 'pilsting').map((p) => p.id), ['pilsting']);
  assert.deepEqual(searchPresets(presets, 'dingolfing').map((p) => p.id), ['dingolfing']);
  assert.deepEqual(searchPresets(presets, 'loiching').map((p) => p.id), ['loiching']);
  assert.deepEqual(searchPresets(presets, 'niederaichbach').map((p) => p.id), ['niederaichbach']);
  assert.deepEqual(searchPresets(presets, 'essenbach').map((p) => p.id), ['essenbach']);
  assert.deepEqual(searchPresets(presets, 'ergolding').map((p) => p.id), ['ergolding']);
  assert.deepEqual(searchPresets(presets, 'altdorf').map((p) => p.id), ['altdorf']);
  assert.deepEqual(searchPresets(presets, 'furth').map((p) => p.id), ['furth']);
  assert.deepEqual(searchPresets(presets, 'weihmichl').map((p) => p.id), ['weihmichl']);
  assert.deepEqual(searchPresets(presets, 'pfeffenhausen').map((p) => p.id), ['pfeffenhausen']);
  assert.deepEqual(searchPresets(presets, 'mainburg').map((p) => p.id), ['mainburg']);
  assert.deepEqual(searchPresets(presets, 'wolnzach').map((p) => p.id), ['wolnzach']);
  assert.deepEqual(searchPresets(presets, 'geisenfeld').map((p) => p.id), ['geisenfeld']);
  assert.deepEqual(searchPresets(presets, 'reichertshofen').map((p) => p.id), ['reichertshofen']);
  assert.deepEqual(searchPresets(presets, 'manching').map((p) => p.id), ['manching']);
  assert.deepEqual(searchPresets(presets, 'grossmehring').map((p) => p.id), ['grossmehring']);
  assert.deepEqual(searchPresets(presets, 'vohburg').map((p) => p.id), ['vohburg']);
  assert.deepEqual(searchPresets(presets, 'muenchsmuenster').map((p) => p.id), ['muenchsmuenster']);
  assert.deepEqual(searchPresets(presets, 'neustadtdonau').map((p) => p.id), ['neustadtdonau']);
  assert.deepEqual(searchPresets(presets, 'kelheim').map((p) => p.id), ['kelheim']);
  assert.deepEqual(searchPresets(presets, 'saaldonau').map((p) => p.id), ['saaldonau']);
  assert.deepEqual(searchPresets(presets, 'badabbach').map((p) => p.id), ['badabbach']);
  assert.deepEqual(searchPresets(presets, 'tegernheim').map((p) => p.id), ['tegernheim']);
  assert.deepEqual(searchPresets(presets, 'bachdonau').map((p) => p.id), ['bachdonau']);
  assert.deepEqual(searchPresets(presets, 'kirchroth').map((p) => p.id), ['kirchroth']);
  assert.deepEqual(searchPresets(presets, 'parkstetten').map((p) => p.id), ['parkstetten']);
  assert.deepEqual(searchPresets(presets, 'schwarzach').map((p) => p.id), ['schwarzach']);
  assert.deepEqual(searchPresets(presets, 'metten').map((p) => p.id), ['metten']);
  assert.deepEqual(searchPresets(presets, 'niederalteich').map((p) => p.id), ['niederalteich']);
  assert.deepEqual(searchPresets(presets, 'hengersberg').map((p) => p.id), ['hengersberg']);
  assert.deepEqual(searchPresets(presets, 'winzer').map((p) => p.id), ['winzer']);
  assert.deepEqual(searchPresets(presets, 'hofkirchen').map((p) => p.id), ['hofkirchen']);
  assert.deepEqual(searchPresets(presets, 'windorf').map((p) => p.id), ['windorf']);
  assert.deepEqual(searchPresets(presets, 'otterskirchen').map((p) => p.id), ['otterskirchen']);
  assert.deepEqual(searchPresets(presets, 'tiefenbach').map((p) => p.id), ['tiefenbach']);
  assert.deepEqual(searchPresets(presets, 'obernzell').map((p) => p.id), ['obernzell']);
  assert.deepEqual(searchPresets(presets, 'untergriesbach').map((p) => p.id), ['untergriesbach']);
  assert.deepEqual(searchPresets(presets, '纳布堡').map((p) => p.id), ['nabburg']);
  assert.deepEqual(searchPresets(presets, '施瓦岑费尔德').map((p) => p.id), ['schwarzenfeld']);
  assert.deepEqual(searchPresets(presets, '布格伦根费尔德').map((p) => p.id), ['burglengenfeld']);
  assert.deepEqual(searchPresets(presets, '卡尔明茨').map((p) => p.id), ['kallmuenz']);
  assert.deepEqual(searchPresets(presets, '雷根施陶夫').map((p) => p.id), ['regenstauf']);
  assert.deepEqual(searchPresets(presets, '拉珀斯多夫').map((p) => p.id), ['lappersdorf']);
  assert.deepEqual(searchPresets(presets, '多瑙施陶夫').map((p) => p.id), ['donaustauf']);
  assert.deepEqual(searchPresets(presets, '沃尔特').map((p) => p.id), ['woerth']);
  assert.deepEqual(searchPresets(presets, '博根').map((p) => p.id), ['bogen']);
  assert.deepEqual(searchPresets(presets, '普拉特灵').map((p) => p.id), ['plattling']);
  assert.deepEqual(searchPresets(presets, '奥斯特霍芬').map((p) => p.id), ['osterhofen']);
  assert.deepEqual(searchPresets(presets, '菲尔斯霍芬').map((p) => p.id), ['vilshofen']);
  assert.deepEqual(searchPresets(presets, '豪岑贝格').map((p) => p.id), ['hauzenberg']);
  assert.deepEqual(searchPresets(presets, '瓦尔德基兴').map((p) => p.id), ['waldkirchen']);
  assert.deepEqual(searchPresets(presets, '弗赖永').map((p) => p.id), ['freyung']);
  assert.deepEqual(searchPresets(presets, '格拉费瑙').map((p) => p.id), ['grafenau']);
  assert.deepEqual(searchPresets(presets, '舍恩贝格').map((p) => p.id), ['schoenberg']);
  assert.deepEqual(searchPresets(presets, '蒂特林').map((p) => p.id), ['tittling']);
  assert.deepEqual(searchPresets(presets, '埃京').map((p) => p.id), ['eging']);
  assert.deepEqual(searchPresets(presets, '胡特图姆').map((p) => p.id), ['hutthurm']);
  assert.deepEqual(searchPresets(presets, '萨尔茨韦格').map((p) => p.id), ['salzweg']);
  assert.deepEqual(searchPresets(presets, '菲尔斯滕采尔').map((p) => p.id), ['fuerstenzell']);
  assert.deepEqual(searchPresets(presets, '奥滕堡').map((p) => p.id), ['ortenburg']);
  assert.deepEqual(searchPresets(presets, '艾登巴赫').map((p) => p.id), ['aidenbach']);
  assert.deepEqual(searchPresets(presets, '阿恩斯托夫').map((p) => p.id), ['arnstorf']);
  assert.deepEqual(searchPresets(presets, '伊萨尔河畔兰道').map((p) => p.id), ['landauisar']);
  assert.deepEqual(searchPresets(presets, '皮尔斯廷').map((p) => p.id), ['pilsting']);
  assert.deepEqual(searchPresets(presets, '丁戈尔芬').map((p) => p.id), ['dingolfing']);
  assert.deepEqual(searchPresets(presets, '洛伊兴').map((p) => p.id), ['loiching']);
  assert.deepEqual(searchPresets(presets, '尼德艾希巴赫').map((p) => p.id), ['niederaichbach']);
  assert.deepEqual(searchPresets(presets, '埃森巴赫').map((p) => p.id), ['essenbach']);
  assert.deepEqual(searchPresets(presets, '埃尔戈尔丁').map((p) => p.id), ['ergolding']);
  assert.deepEqual(searchPresets(presets, '阿尔特多夫').map((p) => p.id), ['altdorf']);
  assert.deepEqual(searchPresets(presets, '弗尔特').map((p) => p.id), ['furth']);
  assert.deepEqual(searchPresets(presets, '魏米希尔').map((p) => p.id), ['weihmichl']);
  assert.deepEqual(searchPresets(presets, '普费芬豪森').map((p) => p.id), ['pfeffenhausen']);
  assert.deepEqual(searchPresets(presets, '迈因堡').map((p) => p.id), ['mainburg']);
  assert.deepEqual(searchPresets(presets, '沃尔恩扎赫').map((p) => p.id), ['wolnzach']);
  assert.deepEqual(searchPresets(presets, '盖森费尔德').map((p) => p.id), ['geisenfeld']);
  assert.deepEqual(searchPresets(presets, '赖歇茨霍芬').map((p) => p.id), ['reichertshofen']);
  assert.deepEqual(searchPresets(presets, '曼兴').map((p) => p.id), ['manching']);
  assert.deepEqual(searchPresets(presets, '格罗斯梅林').map((p) => p.id), ['grossmehring']);
  assert.deepEqual(searchPresets(presets, '沃尔堡').map((p) => p.id), ['vohburg']);
  assert.deepEqual(searchPresets(presets, '明希斯明斯特').map((p) => p.id), ['muenchsmuenster']);
  assert.deepEqual(searchPresets(presets, '多瑙河畔诺伊施塔特').map((p) => p.id), ['neustadtdonau']);
  assert.deepEqual(searchPresets(presets, '凯尔海姆').map((p) => p.id), ['kelheim']);
  assert.deepEqual(searchPresets(presets, '多瑙河畔萨尔').map((p) => p.id), ['saaldonau']);
  assert.deepEqual(searchPresets(presets, '巴特阿巴赫').map((p) => p.id), ['badabbach']);
  assert.deepEqual(searchPresets(presets, '特格恩海姆').map((p) => p.id), ['tegernheim']);
  assert.deepEqual(searchPresets(presets, '多瑙河畔巴赫').map((p) => p.id), ['bachdonau']);
  assert.deepEqual(searchPresets(presets, '基尔希罗特').map((p) => p.id), ['kirchroth']);
  assert.deepEqual(searchPresets(presets, '帕克斯泰滕').map((p) => p.id), ['parkstetten']);
  assert.deepEqual(searchPresets(presets, '施瓦察赫').map((p) => p.id), ['schwarzach']);
  assert.deepEqual(searchPresets(presets, '梅滕').map((p) => p.id), ['metten']);
  assert.deepEqual(searchPresets(presets, '尼德拉尔泰希').map((p) => p.id), ['niederalteich']);
  assert.deepEqual(searchPresets(presets, '亨格斯贝格').map((p) => p.id), ['hengersberg']);
  assert.deepEqual(searchPresets(presets, '温策尔').map((p) => p.id), ['winzer']);
  assert.deepEqual(searchPresets(presets, '霍夫基尔兴').map((p) => p.id), ['hofkirchen']);
  assert.deepEqual(searchPresets(presets, '温多夫').map((p) => p.id), ['windorf']);
  assert.deepEqual(searchPresets(presets, '奥特斯基尔兴').map((p) => p.id), ['otterskirchen']);
  assert.deepEqual(searchPresets(presets, '蒂芬巴赫').map((p) => p.id), ['tiefenbach']);
  assert.deepEqual(searchPresets(presets, '奥伯恩策尔').map((p) => p.id), ['obernzell']);
  assert.deepEqual(searchPresets(presets, '昂特格里斯巴赫').map((p) => p.id), ['untergriesbach']);
  assert.deepEqual(searchPresets(presets, '戈特斯多夫').map((p) => p.id), ['gottsdorf']);
  assert.deepEqual(searchPresets(presets, '恩格尔哈茨策尔').map((p) => p.id), ['engelhartszell']);
  assert.deepEqual(searchPresets(presets, '尼德兰纳').map((p) => p.id), ['niederranna']);
  assert.deepEqual(searchPresets(presets, '韦塞努费尔').map((p) => p.id), ['wesenufer']);
  assert.deepEqual(searchPresets(presets, '海巴赫').map((p) => p.id), ['haibach']);
  assert.deepEqual(searchPresets(presets, '阿沙赫').map((p) => p.id), ['aschach']);
  assert.deepEqual(searchPresets(presets, '费尔德基兴').map((p) => p.id), ['feldkirchen']);
  assert.deepEqual(searchPresets(presets, '戈尔德沃特').map((p) => p.id), ['goldwoerth']);
  assert.deepEqual(searchPresets(presets, '瓦尔丁').map((p) => p.id), ['walding']);
  assert.deepEqual(searchPresets(presets, '奥滕斯海姆').map((p) => p.id), ['ottensheim']);
  assert.deepEqual(searchPresets(presets, '普赫瑙').map((p) => p.id), ['puchenau']);
  assert.deepEqual(searchPresets(presets, '林茨').map((p) => p.id), ['linz']);
  assert.deepEqual(searchPresets(presets, '施泰雷格').map((p) => p.id), ['steyregg']);
  assert.deepEqual(searchPresets(presets, '卢夫滕贝格').map((p) => p.id), ['luftenberg']);
  assert.deepEqual(searchPresets(presets, '圣格奥尔根').map((p) => p.id), ['st-georgen-an-der-gusen']);
  assert.deepEqual(searchPresets(presets, '兰根施泰因').map((p) => p.id), ['langenstein']);
  assert.deepEqual(searchPresets(presets, '毛特豪森').map((p) => p.id), ['mauthausen']);
  assert.deepEqual(searchPresets(presets, '里德').map((p) => p.id), ['ried-in-der-riedmark']);
  assert.deepEqual(searchPresets(presets, '施韦特贝格').map((p) => p.id), ['schwertberg']);
  assert.deepEqual(searchPresets(presets, '佩尔格').map((p) => p.id), ['perg']);
  assert.deepEqual(searchPresets(presets, '阿尔宾').map((p) => p.id), ['arbing']);
  assert.deepEqual(searchPresets(presets, '鲍姆加滕贝格').map((p) => p.id), ['baumgartenberg']);
  assert.deepEqual(searchPresets(presets, '萨克森').map((p) => p.id), ['saxen']);
  assert.deepEqual(searchPresets(presets, '格赖因').map((p) => p.id), ['grein']);
  assert.deepEqual(searchPresets(presets, '圣尼古拉').map((p) => p.id), ['st-nikola-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '瓦尔德豪森').map((p) => p.id), ['waldhausen-im-strudengau']);
  assert.deepEqual(searchPresets(presets, '内希灵').map((p) => p.id), ['noechling']);
  assert.deepEqual(searchPresets(presets, '韦恩斯').map((p) => p.id), ['weins']);
  assert.deepEqual(searchPresets(presets, '霍夫阿姆特普里尔').map((p) => p.id), ['hofamt-priel']);
  assert.deepEqual(searchPresets(presets, '佩尔森博伊格').map((p) => p.id), ['persenbeug']);
  assert.deepEqual(searchPresets(presets, '泽森施泰因').map((p) => p.id), ['saeusenstein']);
  assert.deepEqual(searchPresets(presets, '多瑙河畔马尔巴赫').map((p) => p.id), ['marbach-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '小珀赫拉恩').map((p) => p.id), ['klein-poechlarn']);
  assert.deepEqual(searchPresets(presets, '珀赫拉恩').map((p) => p.id), ['klein-poechlarn', 'poechlarn']);
  assert.deepEqual(searchPresets(presets, '克鲁姆努斯鲍姆').map((p) => p.id), ['krummnussbaum']);
  assert.deepEqual(searchPresets(presets, '莱本').map((p) => p.id), ['leiben']);
  assert.deepEqual(searchPresets(presets, '梅尔克').map((p) => p.id), ['melk']);
  assert.deepEqual(searchPresets(presets, '多瑙河畔舍恩比赫尔').map((p) => p.id), ['schoenbuehel-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '阿格斯巴赫集市镇').map((p) => p.id), ['aggsbach-markt']);
  assert.deepEqual(searchPresets(presets, '施皮茨').map((p) => p.id), ['spitz']);
  assert.deepEqual(searchPresets(presets, '瓦豪地区魏森基兴').map((p) => p.id), ['weissenkirchen-in-der-wachau']);
  assert.deepEqual(searchPresets(presets, '迪恩施泰因').map((p) => p.id), ['duernstein']);
  assert.deepEqual(searchPresets(presets, '克雷姆斯').map((p) => p.id), ['krems-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '毛特恩').map((p) => p.id), ['mautern-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '特赖斯毛尔').map((p) => p.id), ['traismauer']);
  assert.deepEqual(searchPresets(presets, '茨文滕多夫').map((p) => p.id), ['zwentendorf-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '图尔恩').map((p) => p.id), ['tulln-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '克洛斯特新堡').map((p) => p.id), ['klosterneuburg']);
  assert.deepEqual(searchPresets(presets, '维也纳').map((p) => p.id), ['vienna']);
  assert.deepEqual(searchPresets(presets, '施韦夏特').map((p) => p.id), ['schwechat']);
  assert.deepEqual(searchPresets(presets, '菲沙门德').map((p) => p.id), ['fischamend']);
  assert.deepEqual(searchPresets(presets, '佩特罗内尔-卡尔农通').map((p) => p.id), ['petronell-carnuntum']);
  assert.deepEqual(searchPresets(presets, '巴特多伊奇-阿尔滕堡').map((p) => p.id), ['bad-deutsch-altenburg']);
  assert.deepEqual(searchPresets(presets, '海恩堡').map((p) => p.id), ['hainburg-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '布拉迪斯拉发').map((p) => p.id), ['bratislava']);
  assert.deepEqual(searchPresets(presets, '沙莫林').map((p) => p.id), ['samorin']);
  assert.deepEqual(searchPresets(presets, '杜纳伊斯卡斯特雷达').map((p) => p.id), ['dunajska-streda']);
  assert.deepEqual(searchPresets(presets, '大梅杰尔').map((p) => p.id), ['velky-meder']);
  assert.deepEqual(searchPresets(presets, '科马尔诺').map((p) => p.id), ['komarno']);
  assert.deepEqual(searchPresets(presets, '施图罗沃').map((p) => p.id), ['sturovo']);
  assert.deepEqual(searchPresets(presets, '斯洛伐克').map((p) => p.id), ['bratislava', 'samorin', 'dunajska-streda', 'velky-meder', 'komarno', 'sturovo']);
  assert.deepEqual(searchPresets(presets, '埃斯泰尔戈姆').map((p) => p.id), ['esztergom']);
  assert.deepEqual(searchPresets(presets, '匈牙利').map((p) => p.id), ['esztergom']);
  assert.deepEqual(searchPresets(presets, '奥地利').map((p) => p.id), ['engelhartszell', 'niederranna', 'wesenufer', 'haibach', 'aschach', 'feldkirchen', 'goldwoerth', 'walding', 'ottensheim', 'puchenau', 'linz', 'steyregg', 'luftenberg', 'st-georgen-an-der-gusen', 'langenstein', 'mauthausen', 'ried-in-der-riedmark', 'schwertberg', 'perg', 'arbing', 'baumgartenberg', 'saxen', 'grein', 'st-nikola-an-der-donau', 'waldhausen-im-strudengau', 'noechling', 'weins', 'hofamt-priel', 'persenbeug', 'saeusenstein', 'marbach-an-der-donau', 'klein-poechlarn', 'poechlarn', 'krummnussbaum', 'leiben', 'melk', 'schoenbuehel-an-der-donau', 'aggsbach-markt', 'spitz', 'weissenkirchen-in-der-wachau', 'duernstein', 'krems-an-der-donau', 'mautern-an-der-donau', 'traismauer', 'zwentendorf-an-der-donau', 'tulln-an-der-donau', 'klosterneuburg', 'vienna', 'schwechat', 'fischamend', 'petronell-carnuntum', 'bad-deutsch-altenburg', 'hainburg-an-der-donau']);
  assert.deepEqual(searchPresets(presets, '英戈尔施塔特').map((p) => p.id), ['ingolstadt']);
  assert.deepEqual(searchPresets(presets, '拜罗伊特').map((p) => p.id), ['bayreuth']);
  assert.deepEqual(searchPresets(presets, '维尔茨堡').map((p) => p.id), ['wuerzburg']);
  assert.deepEqual(searchPresets(presets, '奥格斯堡').map((p) => p.id), ['augsburg']);
  assert.deepEqual(searchPresets(presets, '纽伦堡').map((p) => p.id), ['nuremberg']);
  assert.deepEqual(searchPresets(presets, '雷根斯堡').map((p) => p.id), ['regensburg']);
  assert.deepEqual(searchPresets(presets, '德国').map((p) => p.id), ['cologne', 'frankfurt', 'munich', 'regensburg', 'nuremberg', 'augsburg', 'wuerzburg', 'bamberg', 'bayreuth', 'rothenburg', 'erlangen', 'ingolstadt', 'freising', 'ansbach', 'amberg', 'passau', 'landshut', 'rosenheim', 'kempten', 'fuessen', 'garmisch', 'berchtesgaden', 'oberstdorf', 'mittenwald', 'badtoelz', 'tegernsee', 'schliersee', 'chiemsee', 'koenigssee', 'badreichenhall', 'traunstein', 'wasserburg', 'burghausen', 'muehldorf', 'altoetting', 'simbach', 'pfarrkirchen', 'deggendorf', 'straubing', 'cham', 'weiden', 'schwandorf', 'neumarkt', 'eichstaett', 'donauwoerth', 'noerdlingen', 'dinkelsbuehl', 'feuchtwangen', 'schillingsfuerst', 'ochsenfurt', 'kitzingen', 'forchheim', 'pottenstein', 'pegnitz', 'auerbach', 'eschenbach', 'kemnath', 'tirschenreuth', 'erbendorf', 'windischeschenbach', 'neustadt', 'vohenstrauss', 'nabburg', 'schwarzenfeld', 'burglengenfeld', 'kallmuenz', 'regenstauf', 'lappersdorf', 'donaustauf', 'woerth', 'bogen', 'plattling', 'osterhofen', 'vilshofen', 'hauzenberg', 'waldkirchen', 'freyung', 'grafenau', 'schoenberg', 'tittling', 'eging', 'hutthurm', 'salzweg', 'fuerstenzell', 'ortenburg', 'aidenbach', 'arnstorf', 'landauisar', 'pilsting', 'dingolfing', 'loiching', 'niederaichbach', 'essenbach', 'ergolding', 'altdorf', 'furth', 'weihmichl', 'pfeffenhausen', 'mainburg', 'wolnzach', 'geisenfeld', 'reichertshofen', 'manching', 'grossmehring', 'vohburg', 'muenchsmuenster', 'neustadtdonau', 'kelheim', 'saaldonau', 'badabbach', 'tegernheim', 'bachdonau', 'kirchroth', 'parkstetten', 'schwarzach', 'metten', 'niederalteich', 'hengersberg', 'winzer', 'hofkirchen', 'windorf', 'otterskirchen', 'tiefenbach', 'obernzell', 'untergriesbach', 'gottsdorf']);
});

test('normalize: case, spaces, diacritics; Chinese untouched', () => {
  assert.equal(normalizeSearchText('  PARIS '), 'paris');
  assert.equal(normalizeSearchText('Vágar'), 'vagar');
  assert.equal(normalizeSearchText('基督城  新西兰'), '基督城 新西兰');
  assert.equal(normalizeSearchText(null), '');
});

test('search: Chinese, English, country, continent, landmark, AND tokens', () => {
  assert.deepEqual(searchPresets(presets, '巴黎').map((p) => p.id), ['paris']);
  assert.deepEqual(searchPresets(presets, 'paris').map((p) => p.id), ['paris']);
  assert.equal(searchPresets(presets, 'new zealand').length, 4);
  assert.equal(searchPresets(presets, '新西兰').length, 4);
  assert.equal(searchPresets(presets, '意大利').length, 19);
  assert.equal(searchPresets(presets, '美国').length, 8);
  assert.equal(searchPresets(presets, '欧洲').length, 216);
  assert.equal(searchPresets(presets, 'europe').length, 216);
  assert.deepEqual(searchPresets(presets, 'ravenna').map((p) => p.id), ['ravenna']);
  assert.deepEqual(searchPresets(presets, '拉韦纳').map((p) => p.id), ['ravenna']);
  assert.deepEqual(searchPresets(presets, '欧洲 巴黎').map((p) => p.id), ['paris']);
  assert.deepEqual(searchPresets(presets, '亚洲 巴黎'), []);
  assert.deepEqual(searchPresets(presets, '解放碑').map((p) => p.id), ['chongqing']);
  assert.equal(searchPresets(presets, '').length, 245);
  assert.equal(searchPresets(presets, '不存在的地方xyz').length, 0);
});

test('favorites: sanitize, toggle order, parse failures', () => {
  assert.deepEqual(
    sanitizeFavorites(['paris', 'nope', 'paris', 42, 'rome'], presets),
    ['paris', 'rome'],
  );
  assert.deepEqual(sanitizeFavorites('paris', presets), []);
  assert.deepEqual(toggleFavorite(['rome'], 'paris'), ['paris', 'rome']);
  assert.deepEqual(toggleFavorite(['paris', 'rome'], 'paris'), ['rome']);
  assert.deepEqual(parseFavorites('["rome","bogus"]', presets), ['rome']);
  assert.deepEqual(parseFavorites('{broken', presets), []);
  assert.deepEqual(parseFavorites(null, presets), []);
});

test('sections: continent order and counts reconcile to 245', () => {
  const r = buildPresetSections(presets, {});
  assert.deepEqual(r.sections.map((s) => s.key), CONTINENT_ORDER);
  assert.deepEqual(r.sections.map((s) => s.count), [7, 216, 8, 1, 8, 5]);
  assert.deepEqual(r.sections.map((s) => s.label),
    ['亚洲', '欧洲', '北美洲', '南美洲', '非洲', '大洋洲']);
  assert.equal(r.total, 245);
  assert.equal(r.shown, 245);
  assert.equal(r.reconciles, true);
});

test('sections: favorites pin on top, moved not duplicated', () => {
  const r = buildPresetSections(presets, { favoriteIds: ['paris', 'chongqing'] });
  assert.equal(r.sections[0].key, 'favorites');
  assert.deepEqual(r.sections[0].items.map((p) => p.id), ['paris', 'chongqing']);
  const europe = r.sections.find((s) => s.key === 'Europe');
  const asia = r.sections.find((s) => s.key === 'Asia');
  assert.equal(europe.count, 215);
  assert.equal(asia.count, 6);
  assert.equal(r.shown, 245);
  assert.equal(r.favoriteCount, 2);
  assert.equal(r.reconciles, true);
});

test('sections: search narrows, favorites stay pinned, empty is honest', () => {
  const r = buildPresetSections(presets, { query: '新西兰', favoriteIds: ['paris', 'auckland'] });
  assert.equal(r.sections[0].key, 'favorites');
  assert.deepEqual(r.sections[0].items.map((p) => p.id), ['auckland']);
  assert.equal(r.shown, 4);
  assert.equal(r.favoritesShown, 1);
  assert.equal(r.reconciles, true);

  const none = buildPresetSections(presets, { query: '不存在的地方xyz', favoriteIds: ['paris'] });
  assert.deepEqual(none.sections, []);
  assert.equal(none.shown, 0);
  assert.equal(none.total, 245);
  assert.equal(none.reconciles, true);
});

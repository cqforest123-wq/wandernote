// Run with node --test scripts/mapPhotoStripRegistryTests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mapPhotoDir = path.join(root, 'lib/mapPhoto');
const stripFiles = (await readdir(mapPhotoDir)).filter((name) => name.endsWith('Strip.js')).sort();
const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-strip-registry-'));
const screen = await readFile(path.join(root, 'screens/MapPhoto/MapPhotoScreen.js'), 'utf8');
const exporter = await readFile(path.join(mapPhotoDir, 'exporter.js'), 'utf8');
const stripSources = new Map();

// 临时副本仅改相对 import 扩展名，保证在 Node 原生 ESM 中真实执行模块。
for (const name of stripFiles) {
  const source = await readFile(path.join(mapPhotoDir, name), 'utf8');
  stripSources.set(name, source);
  await writeFile(path.join(temporary, name.replace(/\.js$/, '.mjs')),
    source.replaceAll(/(from\s+['"]\.\/[^'"]+)(['"])/g, '$1.mjs$2'));
}
const modules = new Map();
for (const name of stripFiles) {
  modules.set(name, await import(pathToFileURL(path.join(temporary, name.replace(/\.js$/, '.mjs')))));
}

const stackFile = path.join(temporary, 'stripStack.mjs');
await writeFile(stackFile, await readFile(path.join(mapPhotoDir, 'stripStack.js')));
const { STRIP_ORDER, layoutStripStack, overflowSvg } = await import(pathToFileURL(stackFile));

const bbox = [0, 0, 1, 1];
const lines = Array.from({ length: 20 }, (_, i) => ({ kind: 'major', points: `0,90 ${10 + i},90` }));
function stack(keys, svg = false, height = 182) {
  const settings = Object.fromEntries(keys.map((key) => [key, 'on']));
  const renderers = {};
  for (const key of STRIP_ORDER) {
    const mod = modules.get(key + '.js');
    const args = key === 'extentStrip' ? [bbox]
      : key === 'pinStrip' ? [{ lat: 0.6, lng: 0.6 }, bbox]
      : key === 'legendStrip' ? [lines] : [lines, bbox];
    renderers[key] = (state) => svg
      ? mod[key + 'Svg'](state, ...args, 360, height, '#FFFFFF')
      : mod[key + 'Layout'](state, ...args, 360, height);
  }
  return layoutStripStack(settings, 360, height, renderers,
    svg ? (grid) => overflowSvg(grid, '#FFFFFF', '#000000') : undefined);
}

function exportNames(name) {
  const source = stripSources.get(name);
  return {
    defaultName: source.match(/export const (DEFAULT_[A-Z0-9_]+_STRIP)\s*=/)?.[1],
    optionsName: source.match(/export const ([A-Z0-9_]+_STRIP_OPTIONS)\s*=/)?.[1],
    normalizeName: source.match(/export function (normalize\w+Strip)\s*\(/)?.[1],
  };
}

test('条带注册表枚举数与磁盘文件数一致', () => {
  assert.deepEqual(STRIP_ORDER.map((key) => key + '.js').sort(), stripFiles);
  assert.deepEqual([...exporter.matchAll(/(\w+Strip): \(state\) => \w+StripSvg/g)].map((m) => m[1]), STRIP_ORDER);
  const preview = [...screen.matchAll(/(\w+Strip): \(state\) => (\w+Strip)Layout/g)];
  assert.deepEqual(preview.map((match) => match[1]), STRIP_ORDER);
  assert.deepEqual(preview.map((match) => match[2]), STRIP_ORDER);
  const settings = [...screen.matchAll(/(\w+Strip) === o.id/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(settings)], STRIP_ORDER);
  assert.equal(stripFiles.length, 52, `条带总数：期望 52，实际枚举 ${stripFiles.length} 个`);
});


for (const name of stripFiles) {
  const stem = name.replace(/\.js$/, '');
  const { defaultName, optionsName, normalizeName } = exportNames(name);
  const mod = modules.get(name);
  const title = stem;

  test(`${title}：默认关闭、开关选项与规范化函数`, () => {
    assert.ok(defaultName, `${title} 缺少 DEFAULT_*_STRIP 导出`);
    assert.equal(mod[defaultName], 'off', `${title} 的 ${defaultName} 必须为 'off'`);
    assert.ok(optionsName, `${title} 缺少 *_STRIP_OPTIONS 导出`);
    assert.ok(Array.isArray(mod[optionsName]), `${title} 的 ${optionsName} 必须是数组`);
    const ids = mod[optionsName].map((option) => option?.id);
    assert.ok(ids.includes('off'), `${title} 的 ${optionsName} 缺少 off 项`);
    assert.ok(ids.includes('on'), `${title} 的 ${optionsName} 缺少 on 项`);
    assert.ok(normalizeName && typeof mod[normalizeName] === 'function', `${title} 缺少 normalize*Strip 函数导出`);
    assert.equal(mod[normalizeName]('__unknown_map_photo_strip_id__'), 'off', `${title} 未知 id 必须归一化为 off`);
    assert.equal(mod[normalizeName]('on'), 'on', `${title} 的 on 必须归一化为 on`);
  });

  test(`${title}：屏幕开关与 SVG 导出接线`, () => {
    assert.ok(screen.includes(`'../../lib/mapPhoto/${stem}'`), `${title} 未在 MapPhotoScreen.js 导入`);
    const stateName = stem.replace(/Strip$/, 'Strip');
    const setterName = `set${stateName[0].toUpperCase()}${stateName.slice(1)}`;
    const stateDeclaration = new RegExp(`const\\s*\\[${stateName},\\s*${setterName}\\]\\s*=\\s*useState\\((?:${defaultName}|['"]off['"])\\)`);
    assert.match(screen, stateDeclaration, `${title} 缺少对应 useState(${defaultName} 或 'off') 状态`);
    const onPressEntry = new RegExp(`onPress\\s*=\\s*\\{\\s*\\(\\)\\s*=>\\s*${setterName}\\(normalize\\w+Strip\\(o\\.id\\)\\)\\s*\\}`);
    assert.match(screen, onPressEntry, `${title} 缺少 setter 的统计条 onPress 入口`);
    const svgName = `${stem[0].toLowerCase()}${stem.slice(1)}Svg`;
    assert.match(exporter, new RegExp(`\\b${svgName}\\(state\\s*,`), `${title} 缺少 ${svgName}(state, ...) 导出调用`);
  });

  test(`${title}：360×182 单开可见，预览与导出同位置`, () => {
    const { rows, overflow } = stack([stem]);
    assert.equal(overflow, 0);
    assert.equal(rows[0].key, stem);
    // 图幅范围条随画布高度贴底，豁免顶部堆叠起点和步进。
    const y = stem === 'extentStrip' ? 156 : 8;
    assert.equal(rows[0].value.pillY, y);
    assert.ok(stack([stem], true).rows[0].value.includes(` y="${y}"`));
  });
}

test('默认全关无条带，最后一条单开可达', () => {
  assert.deepEqual(stack([]), { rows: [], overflow: 0 });
  assert.deepEqual(stack([], true), { rows: [], overflow: 0 });
  assert.equal(STRIP_ORDER.at(-1), 'mcLooneStrip');
  assert.equal(stack(['mcLooneStrip']).rows[0].value.pillY, 8);
});

test('稀疏开启按注册顺序紧排，恰好八行时无需提示', () => {
  const keys = [...STRIP_ORDER.slice(1, 8), 'mcLooneStrip'];
  const { rows, overflow } = stack([...keys].reverse());
  assert.equal(overflow, 0);
  assert.deepEqual(rows.map((row) => row.key), keys);
  assert.deepEqual(rows.map((row) => row.value.pillY), keys.map((_, i) => 8 + 22 * i));
});

test('溢出提示占末行，预览与导出同数，贴底条不重叠', () => {
  for (const keys of [STRIP_ORDER, STRIP_ORDER.slice(1)]) {
    const { rows, overflow } = stack(keys);
    const svg = stack(keys, true);
    assert.equal(overflow, keys.includes('extentStrip') ? 46 : 44);
    assert.equal(keys.length, rows.length - 1 + overflow);
    assert.equal(svg.overflow, overflow);
    assert.deepEqual(svg.rows.map((r) => r.key), rows.map((r) => r.key));
    assert.equal(rows.at(-1).value.label, `+${overflow} 条未显示`);
    assert.ok(svg.rows.at(-1).value.includes(rows.at(-1).value.label));
    let bottom = 0;
    for (const { value } of rows.sort((a, b) => a.value.pillY - b.value.pillY)) {
      assert.ok(value.pillY >= bottom);
      bottom = value.pillY + value.pillH;
      assert.ok(bottom <= 182);
    }
  }
});

test('足够高时所有顶部条带逐行绘制，导出与预览坐标一致', () => {
  const keys = STRIP_ORDER.slice(1);
  const preview = stack(keys, false, 1200);
  const svg = stack(keys, true, 1200);
  assert.equal(preview.overflow, 0);
  assert.equal(svg.overflow, 0);
  keys.forEach((key, index) => {
    const y = 8 + 22 * index;
    assert.equal(preview.rows[index].key, key);
    assert.equal(preview.rows[index].value.pillY, y);
    assert.equal(preview.rows[index].value.pillH, 18);
    assert.ok(svg.rows[index].value.includes(` y="${y}"`), key);
  });
});

test('无有效数据不留空行，缩放后提示仍在画布内', () => {
  const settings = { pinStrip: 'on', legendStrip: 'on' };
  const { rows, overflow } = layoutStripStack(settings, 720, 364, {
    pinStrip: () => null,
    legendStrip: (state) => state.stripY,
  });
  assert.equal(overflow, 1);
  assert.equal(rows[0].value, 16);
  const hint = rows[1].value;
  assert.equal(hint.pillY, 60);
  assert.ok(hint.pillY + hint.pillH <= 364);
  assert.ok(hint.pillX >= 0 && hint.pillX + hint.pillW <= 720);
});

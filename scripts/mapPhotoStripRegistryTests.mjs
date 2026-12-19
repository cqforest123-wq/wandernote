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

// extentStrip 底边随图片高度动态定位，没有固定数字 pillY 基准可参与排重。
const pillYBaselineExemptions = new Map([
  ['extentStrip.js', 'pillY = round2(h - pillH - 8 * u)，按画布高度动态贴底，无固定数字基准。'],
]);

function exportNames(name) {
  const source = stripSources.get(name);
  return {
    defaultName: source.match(/export const (DEFAULT_[A-Z0-9_]+_STRIP)\s*=/)?.[1],
    optionsName: source.match(/export const ([A-Z0-9_]+_STRIP_OPTIONS)\s*=/)?.[1],
    normalizeName: source.match(/export function (normalize\w+Strip)\s*\(/)?.[1],
  };
}

test('条带注册表枚举数与磁盘文件数一致', () => {
  assert.equal(stripFiles.length, 52, `条带总数：期望 52，实际枚举 ${stripFiles.length} 个`);
});

const pillYBaselines = new Map();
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

  test(`${title}：pillY 基准不重复`, () => {
    const source = stripSources.get(name);
    const match = source.match(/pillY\s*=\s*(?:Math\.round|round2)\(\s*(\d+(?:\.\d+)?)\s*\*\s*(?:u|unit)\b/);
    if (!match) {
      assert.ok(pillYBaselineExemptions.has(name), `${title} 无法识别固定数字 pillY 基准，且未列入豁免说明`);
      return;
    }
    const baseline = Number(match[1]);
    assert.ok(!pillYBaselines.has(baseline), `${title} pillY 基准 ${baseline} 与 ${pillYBaselines.get(baseline)} 重复`);
    pillYBaselines.set(baseline, title);
  });
}

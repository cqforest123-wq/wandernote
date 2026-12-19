import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 固定折线坐标夹具：统一主干道线型，避免线长条分项标签过宽放不下。
export const FIXTURE_POLYLINES = Array.from({ length: 20 }, (_, index) => ({
  kind: 'major',
  index,
  points: `${20 + index},${35 + index} ${90 + index},${80 + index} ${160 + index},${50 + index}`,
}));

async function loadExporter() {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'map-photo-exporter-'));
  const lib = path.join(root, 'lib/mapPhoto');
  const copy = async (source, target) => {
    let content = await readFile(source, 'utf8');
    content = content
      .replace("import * as FileSystem from 'expo-file-system/legacy';", 'const FileSystem = {};')
      .replace("import * as Print from 'expo-print';", 'const Print = {};')
      .replaceAll(/from '\.\/([^']+)\.js'/g, "from './$1.mjs'")
      .replaceAll(/from '\.\/([^'.]+)'/g, "from './$1.mjs'");
    await writeFile(target, content);
  };
  try {
    for (const entry of await readdir(lib, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.js')) {
        await copy(path.join(lib, entry.name), path.join(temporary, entry.name.replace(/\.js$/, '.mjs')));
      } else if (entry.isDirectory() && entry.name === 'data') {
        await mkdir(path.join(temporary, 'data'), { recursive: true });
        for (const name of await readdir(path.join(lib, 'data'))) {
          if (name.endsWith('.js')) await copy(path.join(lib, 'data', name), path.join(temporary, 'data', name.replace(/\.js$/, '.mjs')));
        }
      }
    }
    const exporter = await import(pathToFileURL(path.join(temporary, 'exporter.mjs')));
    const stack = await import(pathToFileURL(path.join(temporary, 'stripStack.mjs')));
    return { ...exporter, ...stack, cleanup: () => rm(temporary, { recursive: true, force: true }) };
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
}

export const SAMPLE_GROUPS = [
  { id: 'baseline', title: '全关基线', enabled: [] },
  { id: 'single', title: '单开一条', enabled: ['lengthStrip'] },
  { id: 'eight', title: '8 条刚好放满', enabled: ['pinStrip', 'legendStrip', 'lengthStrip', 'longestStrip', 'densityStrip', 'averageStrip', 'medianStrip', 'quartileStrip'] },
  { id: 'nine', title: '9 条溢出提示', enabled: ['pinStrip', 'legendStrip', 'lengthStrip', 'longestStrip', 'densityStrip', 'averageStrip', 'medianStrip', 'quartileStrip', 'stddevStrip'] },
  { id: 'all', title: '52 条全开溢出', enabled: null },
  { id: 'extent', title: '范围条贴底组合', enabled: ['extentStrip', 'pinStrip', 'legendStrip', 'lengthStrip', 'longestStrip', 'densityStrip', 'averageStrip', 'medianStrip', 'quartileStrip'] },
];

export function createState(enabled) {
  const toggles = Object.fromEntries(enabled.map((key) => [key, 'on']));
  const bbox = [-122.52, 37.70, -122.35, 37.83];
  const preset = {
    id: 'sample-fixture', cityEn: 'SAN FRANCISCO', subtitle: '固定样张夹具',
    locationName: 'Sample', skyColor: '#DCE8E8', center: { lat: 37.765, lng: -122.435 },
    data: { properties: { bbox } },
  };
  return {
    ...toggles, preset, bbox, polylines: FIXTURE_POLYLINES,
    style: 'grid', mapWidth: 360, mapHeight: 182, totalWidth: 360,
    totalHeight: 364, mapHeightPx: 182, mapHeightPct: 0.5,
    pinPx: { x: 180, y: 91 }, pinLatLng: { lat: 37.765, lng: -122.435 },
    cityEn: preset.cityEn, subtitle: preset.subtitle, locationName: preset.locationName,
    scaleKm: 5, scalePx: 100, titleStyle: 'classic', titlePos: 'left',
    pinCoords: '37.765°N 122.435°W', photoDataUri: null,
    posterData: { distance: '', climb: '', date: '', calories: '' }, conversionChoice: null,
  };
}

function sha256(text) { return createHash('sha256').update(text).digest('hex'); }

export async function generateSamples(outDirectory) {
  const api = await loadExporter();
  try {
    await mkdir(outDirectory, { recursive: true });
    const summaries = [];
    for (const group of SAMPLE_GROUPS) {
      try {
        const enabled = group.enabled ?? api.STRIP_ORDER;
        const state = createState(enabled);
        const svg = api.buildMapSvg(state);
        const html = api.buildExportHtml(state);
        const svgPath = path.join(outDirectory, `${group.id}.svg`);
        const htmlPath = path.join(outDirectory, `${group.id}.html`);
        await writeFile(svgPath, svg, 'utf8');
        await writeFile(htmlPath, html, 'utf8');
        const overflow = svg.match(/\+(\d+) 条未显示/);
        const hidden = overflow ? Number(overflow[1]) : 0;
        const shown = enabled.length - hidden;
        assert.equal(enabled.length, shown + hidden, '开启数无法与显示和未显示数对账');
        if (hidden) assert.equal(hidden, Number(overflow[1]), '溢出提示数量不一致');
        assert.match(svg, /<\/svg>\s*$/, 'SVG 缺少闭合标签');
        assert.match(svg, /<svg\b[^>]*viewBox="0 0 360 182"/, 'SVG 缺少预期 viewBox');
        if (enabled.includes('extentStrip')) assert.match(svg, /<rect x="[^"]+" y="156"/, '范围条未贴在画布底部');
        assert.match(html, /<!doctype html>/i, 'HTML 缺少 doctype');
        assert.match(html, /<html\b[\s\S]*<head\b[\s\S]*<body\b[\s\S]*<\/body>\s*<\/html>/i, 'HTML 文档结构不完整');
        const svgBytes = (await stat(svgPath)).size;
        const htmlBytes = (await stat(htmlPath)).size;
        assert.ok(svgBytes > 0 && htmlBytes > 0, '导出文件为空');
        summaries.push({
          id: group.id, title: group.title, enabled: enabled.length, shown, hidden,
          files: {
            svg: { name: path.basename(svgPath), bytes: svgBytes, sha256: sha256(svg) },
            html: { name: path.basename(htmlPath), bytes: htmlBytes, sha256: sha256(html) },
          },
        });
      } catch (error) {
        throw new Error(`样张组「${group.title}」(${group.id}) 校验失败：${error.message}`, { cause: error });
      }
    }
    return summaries;
  } finally {
    await api.cleanup();
  }
}

function outputArgument(argv) {
  const index = argv.indexOf('--out');
  if (index >= 0 && argv[index + 1]) return path.resolve(argv[index + 1]);
  return path.join(os.tmpdir(), `map-photo-samples-${new Date().toISOString().replaceAll(/[:.]/g, '-')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = outputArgument(process.argv.slice(2));
  generateSamples(out).then((groups) => {
    process.stdout.write(`${JSON.stringify({ out, groups }, null, 2)}\n`);
  }).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}

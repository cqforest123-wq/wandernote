// 运行：node --test scripts/mapPhotoSampleExportTests.mjs
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { generateSamples, SAMPLE_GROUPS } from './mapPhotoSampleExport.mjs';

test('样张组合计数对账、文件完整且输入确定', async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), 'map-photo-sample-test-'));
  const first = path.join(parent, 'first');
  const second = path.join(parent, 'second');
  try {
    const firstGroups = await generateSamples(first);
    const secondGroups = await generateSamples(second);
    assert.equal(firstGroups.length, SAMPLE_GROUPS.length);
    for (const [index, group] of firstGroups.entries()) {
      const config = SAMPLE_GROUPS[index];
      assert.equal(group.enabled, config.enabled?.length ?? 52, config.id);
      assert.equal(group.enabled, group.shown + group.hidden, config.id);
      const svg = await readFile(path.join(first, group.files.svg.name), 'utf8');
      const html = await readFile(path.join(first, group.files.html.name), 'utf8');
      assert.ok(group.files.svg.bytes > 0 && group.files.html.bytes > 0, config.id);
      assert.match(svg, /<\/svg>\s*$/);
      assert.match(svg, /viewBox="0 0 360 182"/);
      if (config.enabled?.includes('extentStrip')) assert.match(svg, /<rect x="[^"]+" y="156"/);
      assert.match(html, /<!doctype html>/i);
      assert.match(html, /<html\b[\s\S]*<head\b[\s\S]*<body\b[\s\S]*<\/body>\s*<\/html>/i);
      const overflow = svg.match(/\+(\d+) 条未显示/);
      assert.equal(overflow ? Number(overflow[1]) : 0, group.hidden, config.id);
      assert.equal(group.files.svg.sha256, secondGroups[index].files.svg.sha256, `${config.id} SVG 摘要不确定`);
      assert.equal(group.files.html.sha256, secondGroups[index].files.html.sha256, `${config.id} HTML 摘要不确定`);
    }
    assert.equal(firstGroups.find((group) => group.id === 'baseline').shown, 0);
    assert.equal(firstGroups.find((group) => group.id === 'single').shown, 1);
    assert.equal(firstGroups.find((group) => group.id === 'eight').hidden, 0);
    assert.equal(firstGroups.find((group) => group.id === 'nine').hidden, 2);
    assert.equal(firstGroups.find((group) => group.id === 'all').hidden, 46);
    assert.equal(firstGroups.find((group) => group.id === 'extent').hidden, 3);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
  await assert.rejects(access(parent));
});

// P1-2 生活化换算的节点测试：三组手算对照 + 边界。
// 换算基准（见 lib/mapPhoto/convert.js）：内环 75 公里、缙云山 1050 米、
// 一碗米饭 200 大卡。手算过程写在每个用例名里，改基准必须同步改这里。
// The lib file is ESM-flavoured .js (Metro/bundler style), so the harness
// copies convert.js to a temp dir as .mjs and imports the copy -
// byte-identical except the extension. No test-only fork of the logic.
// Usage: node scripts/mapPhotoConvertTests.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wandernote-convert-test-'));
fs.writeFileSync(path.join(tmp, 'convert.mjs'), fs.readFileSync(path.join(root, 'lib/mapPhoto/convert.js'), 'utf8'));
const { availableConversions, conversionLine, formatCount, parseAmount, INNER_RING_KM, JINYUN_PEAK_M, RICE_KCAL_PER_BOWL } = await import(path.join(tmp, 'convert.mjs'));

test('constants are the documented public figures', () => {
  assert.equal(INNER_RING_KM, 75);
  assert.equal(JINYUN_PEAK_M, 1050);
  assert.equal(RICE_KCAL_PER_BOWL, 200);
});

test('hand-check 1: 24.62 km -> 0.3 rings (24.62/75 = 0.328)', () => {
  assert.equal(conversionLine({ distance: '24.62' }), '相当于绕重庆内环 0.3 圈');
});

test('hand-check 2: 850 m climb -> 0.8 Jinyun (850/1050 = 0.8095)', () => {
  assert.equal(conversionLine({ climb: '850' }), '相当于爬了 0.8 座缙云山');
});

test('hand-check 3: 940 kcal -> 4.7 bowls (940/200 = 4.7)', () => {
  assert.equal(conversionLine({ calories: '940' }), '约 4.7 碗白米饭');
});

test('auto picks first available in distance -> climb -> calories order', () => {
  assert.equal(conversionLine({ distance: '75', climb: '1050', calories: '200' }), '相当于绕重庆内环 1 圈');
  assert.equal(conversionLine({ climb: '1050', calories: '200' }), '相当于爬了 1 座缙云山');
  assert.equal(conversionLine({ calories: '200' }), '约 1 碗白米饭');
});

test('explicit choice selects that kind only; missing data -> empty', () => {
  assert.equal(conversionLine({ distance: '75', climb: '1050' }, 'jinyun'), '相当于爬了 1 座缙云山');
  assert.equal(conversionLine({ distance: '75' }, 'rice'), '');
  assert.equal(conversionLine({}), '');
  assert.equal(conversionLine({}, 'auto'), '');
  assert.deepEqual(availableConversions({ distance: '75' }).map((a) => a.kind), ['rings']);
});

test('user-typed units are stripped, never doubled', () => {
  assert.equal(parseAmount('12.5 KM'), 12.5);
  assert.equal(parseAmount('850M'), 850);
  assert.equal(parseAmount('940 大卡'), 940);
  // 12.5/75 = 0.1667 -> 0.2
  assert.equal(conversionLine({ distance: '12.5 KM' }), '相当于绕重庆内环 0.2 圈');
});

test('tiny values say 不到 0.1, never 0; invalid input gives no line', () => {
  // 2/75 = 0.0267 -> rounds to 0.0
  assert.equal(formatCount(2 / 75), '不到 0.1');
  assert.equal(conversionLine({ distance: '2' }), '相当于绕重庆内环 不到 0.1 圈');
  assert.equal(conversionLine({ distance: 'abc' }), '');
  assert.equal(conversionLine({ distance: '0' }), '');
  assert.equal(conversionLine({ distance: '-5' }), '');
});

test('exact multiples read cleanly', () => {
  assert.equal(conversionLine({ distance: '150' }), '相当于绕重庆内环 2 圈');
  assert.equal(conversionLine({ climb: '2100' }), '相当于爬了 2 座缙云山');
  assert.equal(conversionLine({ calories: '600' }), '约 3 碗白米饭');
});

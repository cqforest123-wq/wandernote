// 生活化换算 (P1-2, 2026-12-08):把冷数字翻成一句人话，贴在极简数据版
// 的数据行下面。纯本地算术，不联网、不采集；换算基准写死在下面三个
// 常数里，来源见注释。分享图上最多一句换算，数字与原始数据并列、不替代。
//
// 三个基准（都取最常见的公开口径；同一地名不同来源的数字略有出入，
// 这里取其一并在注释里写明，不假装只有一个标准答案）：
// - 重庆内环快速路全长约 75 公里（维基“重庆内环快速公路”与重庆高速
//   规划表口径；市城市管理局整治文件口径为主线 78.58 公里，取 75 公里
//   这个最常被引用的数；差 3.58 公里，约 4.5%，换算语义不受影响）。
// - 缙云山主峰玉尖峰海拔 1050 米（维基“缙云山”口径；旧辞典有 1030 米
//   一说，取 1050 米）。“爬一座缙云山”按主峰海拔算，不是登山步道
//   的实际爬升（步道起点海拔约 350 米，实际爬升约 700 米），文案只说
//   “相当于”，不宣称等同一次登山。
// - 一碗白米饭（约 150 克熟饭）约 200 大卡（常见口径约 195–280 大卡，
//   随碗大小与盛法浮动；取 200 大卡这个最常见的数）。
export const INNER_RING_KM = 75;
export const JINYUN_PEAK_M = 1050;
export const RICE_KCAL_PER_BOWL = 200;

// 读用户填的数字：去空格、去尾巴上带的单位（"12.5 KM"、"850M"、
// "940 大卡"），非法 / 空 / <=0 返回 NaN。
export function parseAmount(v) {
  const s = String(v ?? '').trim().replace(/\s*(km|公里|m|米|大卡|kcal|卡)\s*$/i, '');
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : NaN;
}

// 计数格式化：保留 1 位小数、去尾零；太小（四舍五入到 0.0）写“不到 0.1”，
// 不写 0，避免“相当于绕内环 0 圈”这种蠢话。
export function formatCount(x) {
  if (!Number.isFinite(x) || x <= 0) return '';
  const r = Math.round(x * 10) / 10;
  if (r <= 0) return '不到 0.1';
  return String(r);
}

// 有数据的换算项（按里程 → 爬升 → 消耗的顺序）：
// rings 里程/75，jinyun 爬升/1050，rice 消耗/200。
export function availableConversions({ distance, climb, calories } = {}) {
  const out = [];
  const d = parseAmount(distance);
  if (Number.isFinite(d)) out.push({ kind: 'rings', value: d / INNER_RING_KM });
  const c = parseAmount(climb);
  if (Number.isFinite(c)) out.push({ kind: 'jinyun', value: c / JINYUN_PEAK_M });
  const k = parseAmount(calories);
  if (Number.isFinite(k)) out.push({ kind: 'rice', value: k / RICE_KCAL_PER_BOWL });
  return out;
}

const KIND_LABEL = { rings: '内环', jinyun: '缙云山', rice: '米饭' };
export function conversionKindLabel(kind) {
  return KIND_LABEL[kind] || '';
}

// 一句换算（最多一句）：choice 'auto' 取第一项；指定 kind 时只取那项，
// 该项没数据返回 ''。文案都带“相当于 / 约”，不夸大。
export function conversionLine(posterData, choice = 'auto') {
  const avail = availableConversions(posterData);
  if (!avail.length) return '';
  const item = choice === 'auto' ? avail[0] : avail.find((a) => a.kind === choice);
  if (!item) return '';
  const n = formatCount(item.value);
  if (!n) return '';
  if (item.kind === 'rings') return `相当于绕重庆内环 ${n} 圈`;
  if (item.kind === 'jinyun') return `相当于爬了 ${n} 座缙云山`;
  return `约 ${n} 碗白米饭`;
}

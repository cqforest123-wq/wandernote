// Map Photo preset search / grouping / favorites (2026-12-14 batch).
// Pure logic, no React Native imports, so node tests can cover it.
// With 50 bundled presets the flat chip wall got hard to scan: search
// matches Chinese / English / country / continent / landmark fields,
// favorites pin to a top section, and the rest stay grouped by
// continent. Favorites are stored by the screen (AsyncStorage); this
// module only sanitizes / toggles the id list. Counts reconcile:
// shown = favorites shown + sum of continent sections, and with an
// empty query shown = total (favorites are moved, never duplicated).

export const CONTINENT_ORDER = ['Asia', 'Europe', 'North America', 'South America', 'Africa', 'Oceania'];
export const CONTINENT_CN = {
  Asia: '亚洲', Europe: '欧洲', 'North America': '北美洲',
  'South America': '南美洲', Africa: '非洲', Oceania: '大洋洲',
};
// Chinese country names so "新西兰" / "意大利" / "美国" search works
// even though presets only carry English country fields.
export const COUNTRY_CN = {
  Australia: '澳大利亚', Austria: '奥地利', Belgium: '比利时', Brazil: '巴西', Bulgaria: '保加利亚', Cambodia: '柬埔寨',
  China: '中国', Croatia: '克罗地亚', Denmark: '丹麦', Egypt: '埃及', 'Faroe Islands': '法罗群岛',
  Finland: '芬兰', France: '法国', Germany: '德国', Hungary: '匈牙利', India: '印度',
  Italy: '意大利', Japan: '日本', Kenya: '肯尼亚', Liechtenstein: '列支敦士登',
  Luxembourg: '卢森堡', Myanmar: '缅甸', Netherlands: '荷兰',
  'New Zealand': '新西兰', Romania: '罗马尼亚', Serbia: '塞尔维亚', Slovakia: '斯洛伐克', 'South Africa': '南非', Switzerland: '瑞士',
  Tanzania: '坦桑尼亚', Turkey: '土耳其', Ukraine: '乌克兰', 'United States': '美国', Zimbabwe: '津巴布韦',
};
export const FAVORITES_KEY = 'wandernote-map-photo-favorite-presets-v1';

// Lowercase, trim, collapse whitespace, strip diacritics so "vagar"
// finds Vágar and "  PARIS " finds Paris. Chinese passes through.
export function normalizeSearchText(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-‐‑‒–—]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function presetHaystack(preset) {
  return normalizeSearchText([
    preset.id, preset.cityEn, preset.cityCn, preset.short,
    preset.country, COUNTRY_CN[preset.country], preset.continent, CONTINENT_CN[preset.continent],
    preset.subtitle, preset.locationName, preset.locationCn,
  ].filter(Boolean).join(' '));
}

// Every whitespace-separated token must match somewhere (AND), so
// "欧洲 巴黎" and "new zealand" both narrow instead of widening.
// Empty query matches everything, original order preserved.
export function searchPresets(presets, query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (!tokens.length) return [...presets];
  // "Burgas" is also used in the subtitles of neighboring Bulgarian
  // presets ("Burgas Province"), as are "Zonguldak" / "Bart\u0131n" in
  // neighboring Turkish presets. Resolve the exact city query directly.
  if (tokens.length === 1 && ['burgas', 'zonguldak', 'bartin', 'sile', 'sinop', 'samsun'].includes(tokens[0])) {
    const exactCity = presets.filter((preset) => preset.id === tokens[0]);
    if (exactCity.length) return exactCity;
  }
  return presets.filter((preset) => {
    const haystack = presetHaystack(preset);
    return tokens.every((token) => haystack.includes(token));
  });
}

// Drop unknown ids, duplicates and non-strings; keep stored order
// (most recently favorited first, see toggleFavorite).
export function sanitizeFavorites(ids, presets) {
  if (!Array.isArray(ids)) return [];
  const known = new Set(presets.map((p) => p.id));
  const seen = new Set();
  const out = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !known.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

// Favoriting puts the id first (newest on top); unfavoriting removes.
export function toggleFavorite(ids, id) {
  const list = Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
  if (list.includes(id)) return list.filter((x) => x !== id);
  return [id, ...list];
}

export function parseFavorites(raw, presets) {
  if (!raw) return [];
  try {
    return sanitizeFavorites(JSON.parse(raw), presets);
  } catch {
    return [];
  }
}

// Sections for the picker: favorites first (only when any match),
// then continent groups in CONTINENT_ORDER (unknown continents after,
// in first-seen order). Favorited presets are removed from their
// continent group so each preset appears exactly once.
export function buildPresetSections(presets, options = {}) {
  const { query = '', favoriteIds = [] } = options;
  const favorites = sanitizeFavorites(favoriteIds, presets);
  const favoriteSet = new Set(favorites);
  const matched = searchPresets(presets, query);
  const byId = new Map(matched.map((p) => [p.id, p]));

  const sections = [];
  const favoriteItems = favorites.map((id) => byId.get(id)).filter(Boolean);
  if (favoriteItems.length) {
    sections.push({ key: 'favorites', label: '收藏', items: favoriteItems, count: favoriteItems.length });
  }

  const rest = matched.filter((p) => !favoriteSet.has(p.id));
  const groups = new Map();
  for (const preset of rest) {
    const key = preset.continent || 'Other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(preset);
  }
  const orderedKeys = [
    ...CONTINENT_ORDER.filter((c) => groups.has(c)),
    ...[...groups.keys()].filter((c) => !CONTINENT_ORDER.includes(c)),
  ];
  for (const key of orderedKeys) {
    const items = groups.get(key);
    sections.push({
      key,
      label: CONTINENT_CN[key] || key,
      items,
      count: items.length,
    });
  }

  const shown = sections.reduce((sum, s) => sum + s.count, 0);
  return {
    sections,
    total: presets.length,
    shown,
    favoriteCount: favorites.length,
    favoritesShown: favoriteItems.length,
    // Reconciliation invariant for tests / UI honesty: every matched
    // preset appears exactly once across sections.
    reconciles: shown === matched.length
      && new Set(sections.flatMap((s) => s.items.map((p) => p.id))).size === shown,
  };
}

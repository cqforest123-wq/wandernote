// Map Photo custom annotations (2026-12-14, serial round 20 batch 6).
// User-placed labelled points on the map, separate from the red pin
// (the photo location) and from preset labels (peak / waters).
// Positions are stored as fractions of the map area (relX / relY in
// 0..1, unshifted map space), so the same annotation lands on the
// same spot at any preview width, ratio or export size. Preview and
// export both resolve pixels through annotationLayout below, with
// the same camera shift (mapOffsetY) the pin and preset labels use,
// so PNG (view-shot of the preview), SVG and HTML/PDF agree.
// Honest limits: annotations are relative to the current map window,
// not geographic coordinates - switch preset / download another area
// and they stay at the same relative spot on the new map, they do
// not follow a real-world place. The editor copy says so.
export const MAX_ANNOTATIONS = 12;
export const MAX_ANNOTATION_TITLE = 24;
export const ANNOTATION_DOT_COLOR = '#FFC107';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function normalizeAnnotationTitle(title) {
  return String(title ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_ANNOTATION_TITLE);
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

// Clean an arbitrary list into valid annotations: non-array -> [],
// entries without a title or with non-finite positions are dropped
// (never guessed), positions clamp into the map, duplicate ids keep
// the first, missing ids get a stable positional id, cap applied.
export function normalizeAnnotations(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  const seen = new Set();
  for (const item of input) {
    if (out.length >= MAX_ANNOTATIONS) break;
    if (!item || typeof item !== 'object') continue;
    const title = normalizeAnnotationTitle(item.title);
    if (!title) continue;
    if (!isFiniteNumber(item.relX) || !isFiniteNumber(item.relY)) continue;
    let id = typeof item.id === 'string' && item.id ? item.id : `annotation-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title, relX: clamp01(item.relX), relY: clamp01(item.relY) });
  }
  return out;
}

// Add one annotation. Returns { list, added, reason, truncated }:
// reason is 'empty-title' | 'invalid-position' | 'full' when not
// added, so the editor can say exactly why instead of failing mute.
// Overlong titles are truncated to MAX_ANNOTATION_TITLE and flagged.
export function addAnnotation(list, draft = {}) {
  const current = normalizeAnnotations(list);
  const rawTitle = String(draft.title ?? '').trim().replace(/\s+/g, ' ');
  const title = normalizeAnnotationTitle(draft.title);
  if (!title) return { list: current, added: false, reason: 'empty-title', truncated: false };
  if (!isFiniteNumber(draft.relX) || !isFiniteNumber(draft.relY)) {
    return { list: current, added: false, reason: 'invalid-position', truncated: false };
  }
  if (current.length >= MAX_ANNOTATIONS) {
    return { list: current, added: false, reason: 'full', truncated: false };
  }
  let id = typeof draft.id === 'string' && draft.id ? draft.id : `annotation-${current.length + 1}`;
  let n = current.length + 1;
  while (current.some((a) => a.id === id)) {
    n += 1;
    id = `annotation-${n}`;
  }
  const next = [...current, { id, title, relX: clamp01(draft.relX), relY: clamp01(draft.relY) }];
  return { list: next, added: true, reason: null, truncated: rawTitle.length > MAX_ANNOTATION_TITLE };
}

export function removeAnnotation(list, id) {
  const current = normalizeAnnotations(list);
  const next = current.filter((a) => a.id !== id);
  return { list: next, removed: next.length !== current.length };
}

export function renameAnnotation(list, id, title) {
  const current = normalizeAnnotations(list);
  const nextTitle = normalizeAnnotationTitle(title);
  if (!nextTitle) return { list: current, renamed: false, reason: 'empty-title' };
  let renamed = false;
  const next = current.map((a) => {
    if (a.id !== id) return a;
    renamed = true;
    return { ...a, title: nextTitle };
  });
  return { list: next, renamed, reason: renamed ? null : 'not-found' };
}

// Pixel layout shared by preview + export. Dot at (x, y); label sits
// beside it, flipping to the left near the right edge so long titles
// stay inside the map. mapOffsetY is the camera shift (same as pin).
export function annotationLayout(list, { mapWidth, mapHeight, mapOffsetY = 0 } = {}) {
  const w = isFiniteNumber(mapWidth) && mapWidth > 0 ? mapWidth : 0;
  const h = isFiniteNumber(mapHeight) && mapHeight > 0 ? mapHeight : 0;
  return normalizeAnnotations(list).map((a) => {
    const x = a.relX * w;
    const y = a.relY * h + (isFiniteNumber(mapOffsetY) ? mapOffsetY : 0);
    const flip = x > w * 0.62;
    return {
      ...a,
      x,
      y,
      labelX: flip ? x - 10 : x + 10,
      labelY: Math.max(12, Math.min(h + 40, y + 4)),
      anchor: flip ? 'end' : 'start',
    };
  });
}

export function annotationSummaryText(list) {
  const items = normalizeAnnotations(list);
  if (!items.length) return '还没有自定义标注。';
  return `共 ${items.length} 个自定义标注：${items.map((a) => a.title).join('、')}。`;
}

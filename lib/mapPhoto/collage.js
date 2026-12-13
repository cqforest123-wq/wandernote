// Highlight-poster collage layouts for Map Photo (2026-12-13 batch).
// Pure logic, no expo imports: the screen injects picked photos and
// renders the cells; layout geometry, pick planning and the honest
// status text are testable in Node.
//
// Why: the one-tap highlight poster only ever applied a title template
// to a single photo. A trip highlight is usually a few frames, so the
// photo area can now hold a 2/3/4-photo collage under the same map +
// title. PNG export captures the preview, so the collage is in the
// exported frame exactly as previewed; PDF/SVG/HTML still carry the
// single main photo (the screen says so instead of pretending).
// Batch export keeps its one-photo-per-frame contract: it runs in
// single layout and restores the collage afterwards.

export const COLLAGE_LAYOUTS = [
  { id: 'single', label: '单图', count: 1 },
  { id: 'duo', label: '双图', count: 2 },
  { id: 'trio', label: '三图', count: 3 },
  { id: 'quad', label: '四图', count: 4 },
];

export function normalizeCollageLayout(id) {
  return COLLAGE_LAYOUTS.some((l) => l.id === id) ? id : 'single';
}

export function collageCount(layout) {
  const found = COLLAGE_LAYOUTS.find((l) => l.id === normalizeCollageLayout(layout));
  return found.count;
}

// Cell rects (px) inside the photo area. Gap is the white seam between
// photos. Duo stacks top/bottom in a portrait-ish area and sits side
// by side in a landscape one, so each frame keeps a sane aspect.
// Trio: one large frame left, two stacked right. Quad: 2x2 grid.
export function collageCells(layout, areaW, areaH, gap = 4) {
  const id = normalizeCollageLayout(layout);
  const w = Math.max(0, areaW || 0);
  const h = Math.max(0, areaH || 0);
  if (id === 'single' || w === 0 || h === 0) {
    return [{ x: 0, y: 0, w, h }];
  }
  if (id === 'duo') {
    if (w >= h) {
      const cw = (w - gap) / 2;
      return [
        { x: 0, y: 0, w: cw, h },
        { x: cw + gap, y: 0, w: cw, h },
      ];
    }
    const ch = (h - gap) / 2;
    return [
      { x: 0, y: 0, w, h: ch },
      { x: 0, y: ch + gap, w, h: ch },
    ];
  }
  if (id === 'trio') {
    const bigW = Math.round((w - gap) * 0.55);
    const sideW = w - gap - bigW;
    const sideH = (h - gap) / 2;
    return [
      { x: 0, y: 0, w: bigW, h },
      { x: bigW + gap, y: 0, w: sideW, h: sideH },
      { x: bigW + gap, y: sideH + gap, w: sideW, h: sideH },
    ];
  }
  const cw = (w - gap) / 2;
  const ch = (h - gap) / 2;
  return [
    { x: 0, y: 0, w: cw, h: ch },
    { x: cw + gap, y: 0, w: cw, h: ch },
    { x: 0, y: ch + gap, w: cw, h: ch },
    { x: cw + gap, y: ch + gap, w: cw, h: ch },
  ];
}

// Turn ImagePicker assets into a collage plan: picker order kept,
// uri-less and exact-duplicate entries dropped, capped at the layout
// count. dropped is reported so the UI never silently uses fewer.
export function planCollage(assets, layout) {
  const max = collageCount(layout);
  const items = [];
  const seen = new Set();
  let dropped = 0;
  for (const a of assets || []) {
    if (!a?.uri || seen.has(a.uri)) { dropped += 1; continue; }
    if (items.length >= max) { dropped += 1; continue; }
    seen.add(a.uri);
    items.push({ uri: a.uri, width: a.width || 0, height: a.height || 0 });
  }
  return { items, dropped };
}

// Honest readiness for the status line / export gate. A collage layout
// with missing photos is NOT ready: exporting then would ship empty
// placeholder cells, so the screen blocks PNG export with this text.
export function collageStatus(layout, photos) {
  const id = normalizeCollageLayout(layout);
  const need = collageCount(id);
  const have = Math.min((photos || []).filter((p) => p?.uri).length, need);
  if (id === 'single') {
    return { ready: true, have: 1, need: 1, missing: 0, text: '' };
  }
  const label = COLLAGE_LAYOUTS.find((l) => l.id === id).label;
  if (have >= need) {
    return {
      ready: true, have, need, missing: 0,
      text: `${label}拼贴已就绪：${need} 张照片拼在照片区，地图与标题不变，导出 PNG 即成图（PDF / SVG 仍是单张主照片）。`,
    };
  }
  return {
    ready: false, have, need, missing: need - have,
    text: `${label}拼贴还差 ${need - have} 张照片（已选 ${have} / ${need}），点“选拼贴照片”补齐后才能导出 PNG；空着的格子不会冒充照片导出。`,
  };
}

// Batch export contract note: batch is one photo per frame, so a
// collage layout is paused (not destroyed) for the batch and restored
// after. Empty string when no collage is active.
export function collageBatchNote(layout) {
  const id = normalizeCollageLayout(layout);
  if (id === 'single') return '';
  const label = COLLAGE_LAYOUTS.find((l) => l.id === id).label;
  return `批量导出按单图逐张生成，${label}拼贴已暂时收起，批量结束后自动恢复。`;
}

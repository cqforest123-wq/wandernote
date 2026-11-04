export function getResponsiveLayout(width) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  return {
    isExpanded: safeWidth >= 600,
    isWide: safeWidth >= 900,
    contentMaxWidth: safeWidth >= 900 ? 1120 : 840,
    tripColumns: safeWidth >= 1000 ? 3 : safeWidth >= 600 ? 2 : 1,
    reportColumns: safeWidth >= 760 ? 4 : 3,
    photoColumns: safeWidth >= 900 ? 5 : safeWidth >= 600 ? 4 : 3,
  };
}

export function getContentWidth(width, maxWidth = 1120, horizontalGutter = 48) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 0;
  return Math.max(0, Math.min(safeWidth, maxWidth) - horizontalGutter);
}

// 与设置页一致，图幅范围条独立贴底。
export const STRIP_ORDER = [
  'extentStrip', 'pinStrip', 'legendStrip', 'lengthStrip',
  'longestStrip', 'densityStrip', 'averageStrip', 'medianStrip',
  'quartileStrip', 'stddevStrip', 'rangeStrip', 'p90Strip',
  'p10Strip', 'iqrStrip', 'madStrip', 'trimmedMeanStrip',
  'shortestStrip', 'geometricMeanStrip', 'harmonicMeanStrip', 'rmsStrip',
  'giniStrip', 'theilStrip', 'atkinsonStrip', 'hodgesLehmannStrip',
  'cvStrip', 'skewnessStrip', 'kurtosisStrip', 'trimeanStrip',
  'winsorizedMeanStrip', 'contraharmonicMeanStrip', 'midhingeStrip', 'quartileDispersionStrip',
  'bowleySkewnessStrip', 'midrangeStrip', 'meanAbsoluteDeviationStrip', 'pearsonSkewnessStrip',
  'interquartileMeanStrip', 'cubicMeanStrip', 'kellySkewnessStrip', 'heronianMeanStrip',
  'decileRatioStrip', 'herfindahlStrip', 'weightedMedianStrip', 'entropyStrip',
  'hooverStrip', 'palmaStrip', 'bonferroniStrip', 'meanLogDeviationStrip',
  'lSkewnessStrip', 'lKurtosisStrip', 'lCvStrip', 'mcLooneStrip',
];

const round2 = (value) => Math.round(value * 100) / 100;

// 预览返回布局，导出返回 SVG。两端都只让实际绘制成功的条带占行。
export function layoutStripStack(state, width, height, renderers, renderOverflow = (grid) => grid) {
  const enabled = STRIP_ORDER.filter((key) => state[key] === 'on');
  const rows = [];
  if (!enabled.length) return { rows, overflow: 0 };

  const u = width / 360;
  const pillH = round2(round2(Math.max(8, 10 * u)) + 8 * u);
  const rowY = (index) => round2((8 + index * 22) * u);
  let limit = height;
  let topCount = 0;
  for (const key of enabled) {
    if (key === 'extentStrip') {
      const value = renderers[key](state);
      if (value) {
        rows.push({ key, value });
        limit = round2(height - pillH - 8 * u) - 4 * u;
      }
      continue;
    }
    const stripY = rowY(topCount);
    if (stripY + pillH > limit) break;
    const value = renderers[key]({ ...state, stripY });
    if (value) {
      rows.push({ key, value });
      topCount += 1;
    }
  }

  // 数据不足、标签放不下也计入未显示。需要腾出末行时一并计入被替换的条带。
  if (rows.length === enabled.length) return { rows, overflow: 0 };
  if (topCount && rowY(topCount) + pillH > limit) {
    rows.pop();
    topCount -= 1;
  }
  const overflow = enabled.length - rows.length;
  const pillY = rowY(topCount);
  const h = Math.min(pillH, limit - pillY);
  const fontSize = round2(Math.min(10 * u, h / 2));
  if (fontSize > 0) {
    const grid = {
      label: `+${overflow} 条未显示`,
      pillX: 130 * u, pillY, pillW: 100 * u, pillH: h, pillRx: h / 2,
      textX: width / 2, textY: pillY + h / 2 + fontSize * 0.35,
      fontSize, bgOpacity: 0.72, labelOpacity: 1,
    };
    rows.push({ key: 'overflow', value: renderOverflow(grid) });
  }
  return { rows, overflow };
}

export function overflowSvg(grid, color, bg) {
  return `<g><rect x="${grid.pillX}" y="${grid.pillY}" width="${grid.pillW}" height="${grid.pillH}" rx="${grid.pillRx}" fill="${bg}" fill-opacity="${grid.bgOpacity}"/><text x="${grid.textX}" y="${grid.textY}" fill="${color}" font-size="${grid.fontSize}" text-anchor="middle">${grid.label}</text></g>`;
}

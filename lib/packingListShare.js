export function buildPackingListShareText({ memo, tripName, labels }) {
  const items = (Array.isArray(memo?.items) ? memo.items : [])
    .filter(item => item && !item.isHeader && typeof item.text === 'string' && item.text.trim());
  const done = items.filter(item => item.checked).length;
  const lines = [memo?.title || labels.untitled, labels.progress(done, items.length)];
  if (tripName) lines.push(tripName);

  let currentGroup = null;
  for (const item of items) {
    const group = typeof item.groupKey === 'string' ? item.groupKey.trim() : '';
    if (group !== currentGroup) {
      currentGroup = group;
      if (lines[lines.length - 1] !== '') lines.push('');
      if (group) lines.push(group);
    }
    lines.push(`${item.checked ? '☑' : '☐'} ${item.text.trim()}${item.remind ? ` (${labels.later})` : ''}`);
  }

  lines.push('', `— ${labels.source}`);
  return lines.join('\n');
}

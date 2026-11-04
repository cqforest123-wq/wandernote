function parseDate(value) {
  const match = String(value || '').match(/^(\d{4})[.\-](\d{2})[.\-](\d{2})$/);
  if (!match) return null;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (parsed.getFullYear() !== Number(year) || parsed.getMonth() !== Number(month) - 1 || parsed.getDate() !== Number(day)) return null;
  return { year: Number(year), month, day };
}

export function findOnThisDayMemory(trips, date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(date.getDate()).padStart(2, '0');
  const currentYear = date.getFullYear();
  const memories = [];
  for (const trip of trips || []) {
    for (const day of trip?.days || []) {
      const parsed = parseDate(day?.date);
      if (!parsed || parsed.year >= currentYear || parsed.month !== month || parsed.day !== dayOfMonth) continue;
      const memos = Array.isArray(day.memos) ? day.memos : [];
      const photos = Array.isArray(day.photos) ? day.photos : [];
      const videos = Array.isArray(day.videos) ? day.videos : [];
      const contentCount = memos.filter(memo => Boolean(memo?.text)).length + photos.length + videos.length;
      if (!contentCount) continue;
      memories.push({
        tripId: trip.id,
        city: trip.city || '',
        emoji: trip.emoji || '🌍',
        date: day.date,
        year: parsed.year,
        yearsAgo: currentYear - parsed.year,
        note: String(memos.find(memo => memo?.text)?.text || ''),
        photoCount: photos.length,
        videoCount: videos.length,
        contentCount,
      });
    }
  }
  return memories.sort((left, right) => right.year - left.year || right.contentCount - left.contentCount)[0] || null;
}

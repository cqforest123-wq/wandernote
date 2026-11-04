import { normalizeDayMemoTag } from './dayMemoFilters';

export function buildTripShareText({ trip, labels }) {
  const days = [...(Array.isArray(trip.days) ? trip.days : [])]
    .filter(day => day && typeof day.date === 'string')
    .sort((a, b) => a.date.localeCompare(b.date));
  const summary = days.reduce((totals, day) => ({
    notes: totals.notes + (Array.isArray(day.memos) ? day.memos.filter(memo => typeof memo?.text === 'string' && memo.text.trim()).length : 0),
    photos: totals.photos + (Array.isArray(day.photos) ? day.photos.length : 0),
    videos: totals.videos + (Array.isArray(day.videos) ? day.videos.length : 0),
  }), { notes: 0, photos: 0, videos: 0 });
  const lines = [
    [trip.emoji, trip.city, trip.country].filter(Boolean).join(' '),
    labels.tripDate(trip.date),
    '',
    labels.summary({ days: days.length, ...summary }),
  ];

  days.forEach((day, index) => {
    lines.push('', labels.dayHeading(index + 1, day.date));
    (Array.isArray(day.memos) ? day.memos : []).filter(memo => typeof memo?.text === 'string' && memo.text.trim()).forEach(memo => {
      const tag = normalizeDayMemoTag(memo.tag);
      lines.push(`${labels.tags[tag] || labels.note}: ${memo.text}`);
    });
    const photoCount = Array.isArray(day.photos) ? day.photos.length : 0;
    if (photoCount) lines.push(labels.photoCount(photoCount));
  });

  lines.push('', `— ${labels.source}`);
  return lines.join('\n');
}

export function filterTripDays(days, { query = '', content = 'all', order = 'newest' } = {}) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = (days || []).filter(day => {
    const memos = Array.isArray(day.memos) ? day.memos : [];
    const photos = Array.isArray(day.photos) ? day.photos : [];
    const videos = Array.isArray(day.videos) ? day.videos : [];
    const hasNotes = memos.length > 0;
    const hasPhotos = photos.length > 0;
    const hasVideos = videos.length > 0;
    const hasFavorites = memos.some(memo => memo?.isFavorite === true);
    if (content === 'notes' && !hasNotes) return false;
    if (content === 'photos' && !hasPhotos) return false;
    if (content === 'videos' && !hasVideos) return false;
    if (content === 'favorites' && !hasFavorites) return false;
    if (!normalizedQuery) return true;
    return [day.date, day.weekDay, ...memos.flatMap(memo => [memo?.text || '', memo?.tag || ''])]
      .some(value => String(value).toLocaleLowerCase().includes(normalizedQuery));
  });

  return filtered.sort((a, b) => order === 'oldest'
    ? a.date.localeCompare(b.date)
    : b.date.localeCompare(a.date));
}

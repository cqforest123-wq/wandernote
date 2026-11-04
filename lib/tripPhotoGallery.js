export function buildTripPhotoGalleryItems(trip) {
  const days = [...(trip?.days || [])].sort((left, right) =>
    String(left?.date || '').localeCompare(String(right?.date || '')),
  );

  return days.flatMap((day, dayIndex) => (day?.photos || []).flatMap((photo, photoIndex) => {
    const uri = typeof photo === 'string' ? photo : photo?.uri;
    if (typeof uri !== 'string' || !uri.trim()) return [];

    return [{
      id: photo?.id ?? `${day?.date || 'undated'}-${photoIndex}`,
      uri,
      date: String(day?.date || ''),
      dayNumber: dayIndex + 1,
      key: `${trip?.id ?? 'trip'}:${day?.date || 'undated'}:${photo?.id ?? photoIndex}`,
    }];
  }));
}

function toTripDate(value) {
  const match = String(value || '').match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})/);
  if (!match) return null;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (parsed.getFullYear() !== Number(year) || parsed.getMonth() !== Number(month) - 1 || parsed.getDate() !== Number(day)) return null;
  return `${year}.${month}.${day}`;
}

export function photoCaptureDate(asset) {
  const exif = asset?.exif || {};
  return toTripDate(exif.DateTimeOriginal || exif.DateTimeDigitized || exif.DateTime);
}

export function groupPhotoAssetsByDate(assets) {
  const groups = new Map();
  for (const asset of assets || []) {
    const date = photoCaptureDate(asset);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(asset);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left === null ? 1 : right === null ? -1 : left.localeCompare(right))
    .map(([date, photos]) => ({ date, photos }));
}

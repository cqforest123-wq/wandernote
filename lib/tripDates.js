export function formatTripDate(value) {
  if (!value || typeof value.getTime !== 'function' || Number.isNaN(value.getTime())) return null;
  return `${value.getFullYear()}.${String(value.getMonth() + 1).padStart(2, '0')}.${String(value.getDate()).padStart(2, '0')}`;
}

export function parseTripDate(value) {
  if (typeof value !== 'string' || !/^\d{4}\.\d{2}\.\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('.').map(Number);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function isTripDateRangeValid(start, end = null) {
  const startDate = parseTripDate(start);
  if (start == null || start === '') return end == null;
  if (!startDate) return false;
  if (end == null) return true;
  const endDate = parseTripDate(end);
  return Boolean(endDate && endDate >= startDate);
}

export function getTripDurationDays(start, end) {
  if (!isTripDateRangeValid(start, end) || !end) return null;
  const startParts = start.split('.').map(Number);
  const endParts = end.split('.').map(Number);
  const startUtc = Date.UTC(startParts[0], startParts[1] - 1, startParts[2]);
  const endUtc = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]);
  return Math.round((endUtc - startUtc) / 86400000) + 1;
}

export function getTripDayNumber(start, end, date) {
  if (!isTripDateRangeValid(start, end)) return null;
  const startDate = parseTripDate(start);
  const targetDate = parseTripDate(date);
  const endDate = end ? parseTripDate(end) : null;
  if (!startDate || !targetDate || targetDate < startDate || (endDate && targetDate > endDate)) return null;
  const startParts = start.split('.').map(Number);
  const targetParts = date.split('.').map(Number);
  const startUtc = Date.UTC(startParts[0], startParts[1] - 1, startParts[2]);
  const targetUtc = Date.UTC(targetParts[0], targetParts[1] - 1, targetParts[2]);
  return Math.round((targetUtc - startUtc) / 86400000) + 1;
}

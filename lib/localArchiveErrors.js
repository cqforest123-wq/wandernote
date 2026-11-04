export function localArchiveErrorKey(error) {
  const message = String(error?.message || error || '').toLowerCase();
  if (message.includes('media exceeds')) return 'profile_archive_media_too_large';
  if (message.includes('not stored locally') || message.includes('media is unavailable')) return 'profile_archive_media_unavailable';
  if (message.includes('invalid') || message.includes('unsupported') || message.includes('missing media')) return 'profile_archive_invalid';
  if (message.includes('size')) return 'profile_archive_too_large';
  return 'profile_archive_failed';
}

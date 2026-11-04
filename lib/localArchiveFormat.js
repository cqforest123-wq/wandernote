export const LOCAL_ARCHIVE_FORMAT = 'wandernote-local-archive';
export const LOCAL_ARCHIVE_VERSION = 1;
export const MAX_ARCHIVE_MEDIA_BYTES = 48 * 1024 * 1024;
export const ARCHIVE_MEDIA_SCHEME = 'wnarchive-media://';

export function collectArchiveMediaUris(trips, avatarUri) {
  const uris = new Set();
  const add = uri => {
    if (typeof uri === 'string' && uri.trim()) uris.add(uri);
  };

  add(avatarUri);
  for (const trip of trips || []) {
    for (const day of trip.days || []) {
      for (const kind of ['photos', 'videos']) {
        for (const item of day[kind] || []) add(typeof item === 'string' ? item : item?.uri);
      }
    }
  }
  return [...uris];
}

function replaceMediaRefs(value, uriToId, direction, idToUri = {}) {
  if (Array.isArray(value)) return value.map(item => replaceMediaRefs(item, uriToId, direction, idToUri));
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string' && direction === 'export' && uriToId.has(value)) {
      return `${ARCHIVE_MEDIA_SCHEME}${uriToId.get(value)}`;
    }
    if (typeof value === 'string' && direction === 'import' && value.startsWith(ARCHIVE_MEDIA_SCHEME)) {
      const id = value.slice(ARCHIVE_MEDIA_SCHEME.length);
      if (!idToUri[id]) throw new Error('Archive references missing media');
      return idToUri[id];
    }
    return value;
  }

  const next = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'uri' && typeof item === 'string') {
      if (direction === 'export' && uriToId.has(item)) next[key] = `${ARCHIVE_MEDIA_SCHEME}${uriToId.get(item)}`;
      else if (direction === 'import' && item.startsWith(ARCHIVE_MEDIA_SCHEME)) {
        const id = item.slice(ARCHIVE_MEDIA_SCHEME.length);
        if (!idToUri[id]) throw new Error('Archive references missing media');
        next[key] = idToUri[id];
      } else next[key] = item;
    } else next[key] = replaceMediaRefs(item, uriToId, direction, idToUri);
  }
  return next;
}

export function createLocalArchiveDocument({ trips, memos, nickname = '', avatarUri = null, media, createdAt = new Date().toISOString() }) {
  const uriToId = new Map(media.map((item, index) => [item.uri, `media-${index + 1}`]));
  const mediaEntries = media.map((item, index) => ({
    id: `media-${index + 1}`,
    name: item.name,
    size: item.size,
    md5: item.md5,
    base64: item.base64,
  }));
  return {
    format: LOCAL_ARCHIVE_FORMAT,
    schemaVersion: LOCAL_ARCHIVE_VERSION,
    createdAt,
    profile: {
      nickname: String(nickname || ''),
      avatarUri: avatarUri ? `${ARCHIVE_MEDIA_SCHEME}${uriToId.get(avatarUri)}` : null,
    },
    trips: replaceMediaRefs(trips || [], uriToId, 'export'),
    memos: memos || [],
    media: mediaEntries,
  };
}

export function validateLocalArchiveDocument(document) {
  if (!document || document.format !== LOCAL_ARCHIVE_FORMAT || document.schemaVersion !== LOCAL_ARCHIVE_VERSION) {
    throw new Error('Unsupported archive format');
  }
  if (!Array.isArray(document.trips) || !Array.isArray(document.memos) || !Array.isArray(document.media) || !document.profile || typeof document.profile.nickname !== 'string' || (document.profile.avatarUri !== null && document.profile.avatarUri !== undefined && typeof document.profile.avatarUri !== 'string')) {
    throw new Error('Invalid archive structure');
  }

  const ids = new Set();
  let totalBytes = 0;
  for (const item of document.media) {
    if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(item.id) || ids.has(item.id) || typeof item.name !== 'string' || !/^[a-zA-Z0-9_-]{1,64}(?:\.[a-zA-Z0-9]{1,8})?$/.test(item.name) || typeof item.md5 !== 'string' || !/^[a-f0-9]{32}$/i.test(item.md5) || typeof item.base64 !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.base64) || !Number.isSafeInteger(item.size) || item.size < 0) {
      throw new Error('Invalid archive media');
    }
    ids.add(item.id);
    totalBytes += item.size;
    const padding = item.base64.endsWith('==') ? 2 : item.base64.endsWith('=') ? 1 : 0;
    const decodedSize = item.base64.length / 4 * 3 - padding;
    if (totalBytes > MAX_ARCHIVE_MEDIA_BYTES || decodedSize !== item.size) {
      throw new Error('Archive media exceeds supported size');
    }
  }

  const tripIds = new Set();
  for (const trip of document.trips) {
    if (!trip || typeof trip !== 'object' || !['string', 'number'].includes(typeof trip.id) || typeof trip.city !== 'string' || !Array.isArray(trip.days)) throw new Error('Invalid archive trip');
    if (tripIds.has(String(trip.id))) throw new Error('Invalid archive trip identifiers');
    tripIds.add(String(trip.id));
    const dayDates = new Set();
    for (const day of trip.days || []) {
      if (!day || typeof day !== 'object' || typeof day.date !== 'string' || !Array.isArray(day.memos)) throw new Error('Invalid archive day');
      if (dayDates.has(day.date)) throw new Error('Invalid archive day dates');
      dayDates.add(day.date);
      for (const kind of ['photos', 'videos']) {
        if (!Array.isArray(day[kind] || [])) throw new Error('Invalid archive media list');
        for (const entry of day[kind] || []) {
          const uri = typeof entry === 'string' ? entry : entry?.uri;
          if (typeof uri === 'string' && uri && !uri.startsWith(ARCHIVE_MEDIA_SCHEME)) throw new Error('Archive contains unsupported media references');
        }
      }
    }
  }
  const memoIds = new Set();
  for (const memo of document.memos) {
    if (!memo || typeof memo !== 'object' || !['string', 'number'].includes(typeof memo.id) || !Array.isArray(memo.items) || memoIds.has(String(memo.id))) throw new Error('Invalid archive list');
    memoIds.add(String(memo.id));
  }
  if (document.profile.avatarUri && !document.profile.avatarUri.startsWith(ARCHIVE_MEDIA_SCHEME)) throw new Error('Archive contains unsupported media references');

  const idToUri = Object.create(null);
  document.media.forEach(item => { idToUri[item.id] = `${ARCHIVE_MEDIA_SCHEME}${item.id}`; });
  const normalizedTrips = replaceMediaRefs(document.trips, new Map(), 'import', idToUri);
  const normalizedAvatar = document.profile.avatarUri
    ? replaceMediaRefs(document.profile.avatarUri, new Map(), 'import', idToUri)
    : null;
  return {
    trips: normalizedTrips,
    memos: document.memos,
    nickname: document.profile.nickname,
    avatarUri: normalizedAvatar,
    media: document.media,
  };
}

export function restoreArchiveMediaUris(value, idToUri) {
  return replaceMediaRefs(value, new Map(), 'import', idToUri);
}

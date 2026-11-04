import { File, Paths } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { Share } from 'react-native';
import { collectArchiveMediaUris, createLocalArchiveDocument, MAX_ARCHIVE_MEDIA_BYTES, restoreArchiveMediaUris, validateLocalArchiveDocument } from './localArchiveFormat';

const ARCHIVE_FILE_LIMIT = 80 * 1024 * 1024;

function filenameFromUri(uri) {
  const lastPart = uri.split(/[?#]/, 1)[0].split('/').pop() || 'media.bin';
  const cleaned = lastPart.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(-96);
  return cleaned || 'media.bin';
}

export async function shareLocalArchive({ trips, memos, nickname, avatarUri, title }) {
  const uris = collectArchiveMediaUris(trips, avatarUri);
  const media = [];
  let totalBytes = 0;

  for (const uri of uris) {
    if (!uri.startsWith('file://')) throw new Error('Archive contains media that is not stored locally');
    const info = await LegacyFileSystem.getInfoAsync(uri, { md5: true });
    if (!info.exists || info.isDirectory || typeof info.size !== 'number' || typeof info.md5 !== 'string') throw new Error('Archive media is unavailable');
    totalBytes += info.size;
    if (totalBytes > MAX_ARCHIVE_MEDIA_BYTES) throw new Error('Archive media exceeds supported size');
    const base64 = await LegacyFileSystem.readAsStringAsync(uri, { encoding: LegacyFileSystem.EncodingType.Base64 });
    media.push({ uri, name: filenameFromUri(uri), size: info.size, md5: info.md5, base64 });
  }

  const document = createLocalArchiveDocument({ trips, memos, nickname, avatarUri, media });
  const archiveFile = new File(Paths.cache, 'wandernote-local-archive.json');
  archiveFile.create({ intermediates: true, overwrite: true });
  archiveFile.write(JSON.stringify(document));
  if (archiveFile.info().size > ARCHIVE_FILE_LIMIT) {
    archiveFile.delete();
    throw new Error('Archive exceeds supported file size');
  }
  await Share.share({ title, url: archiveFile.uri });
}

export async function pickLocalArchive() {
  const file = await File.pickFileAsync();
  const size = file.info().size;
  if (!Number.isFinite(size)) throw new Error('Invalid archive structure');
  if (size > ARCHIVE_FILE_LIMIT) throw new Error('Archive exceeds supported file size');
  let document;
  try {
    document = JSON.parse(await file.text());
  } catch {
    throw new Error('Invalid archive structure');
  }
  return validateLocalArchiveDocument(document);
}

export async function stageArchiveMedia(media) {
  const directory = `${LegacyFileSystem.documentDirectory}wandernote-media/`;
  await LegacyFileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const idToUri = Object.create(null);
  const created = [];

  try {
    for (const [index, item] of media.entries()) {
      const extension = item.name.match(/\.[a-zA-Z0-9]{1,8}$/)?.[0] || '.bin';
      const uri = `${directory}restore-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}${extension}`;
      await LegacyFileSystem.writeAsStringAsync(uri, item.base64, { encoding: LegacyFileSystem.EncodingType.Base64 });
      created.push(uri);
      const info = await LegacyFileSystem.getInfoAsync(uri, { md5: true });
      if (!info.exists || info.size !== item.size || info.md5?.toLowerCase() !== item.md5.toLowerCase()) throw new Error('Archive media integrity check failed');
      idToUri[item.id] = uri;
    }
    return { idToUri, created };
  } catch (error) {
    await deleteStagedArchiveMedia(created);
    throw error;
  }
}

export function resolveArchiveMediaReferences(value, idToUri) {
  return restoreArchiveMediaUris(value, idToUri);
}

export async function deleteStagedArchiveMedia(uris) {
  for (const uri of uris || []) {
    if (!uri.startsWith(`${LegacyFileSystem.documentDirectory}wandernote-media/`)) continue;
    await LegacyFileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

import { Directory, File, Paths } from 'expo-file-system';

const DIR_NAME = 'cloud-pictures';
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

const dirOf = () => new Directory(Paths.cache, DIR_NAME);
const fileOf = (id: string, mimeType: string) => new File(dirOf(), `${encodeURIComponent(id)}.${EXTENSIONS[mimeType] ?? 'img'}`);

export function cachedPictureFile(id: string, mimeType: string): string | null {
  const file = fileOf(id, mimeType);

  return file.exists ? file.uri : null;
}

export async function storePictureFile(id: string, mimeType: string, bytes: Uint8Array): Promise<string> {
  const dir = dirOf();
  dir.create({ intermediates: true, idempotent: true });
  const file = fileOf(id, mimeType);
  if (!file.exists) {
    file.create({ overwrite: true });
    await file.write(bytes);
  }

  return file.uri;
}

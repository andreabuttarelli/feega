import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { PicturePayload } from './picture-upload';

const EXTENSION_OF: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

export const localPicturePath = (root: string, mime: string, home: string = homedir()): string => join(home, '.feega', 'pictures', `${createHash('sha1').update(root).digest('hex')}.${EXTENSION_OF[mime] ?? 'webp'}`);

export async function saveLocalPicture(root: string, picture: PicturePayload, home: string = homedir()): Promise<void> {
  const file = localPicturePath(root, picture.mime, home);
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, Buffer.from(picture.data, 'base64'));
}

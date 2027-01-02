import { pictureKey, pictureStore } from '../cloud-chats/picture-deps';
import { loadOwnedPictures, type LoadedPicture } from '../cloud-chats/picture-read';

export type DirectPictures = { ok: true; pictures: Map<string, LoadedPicture> } | { ok: false; reason: 'not_offered' | 'not_found' | 'unreadable' };

export async function loadDirectPictures(ids: readonly string[], where: { projectId: string; authorId: string }): Promise<DirectPictures> {
  const secret = pictureKey();
  if (!secret) {
    return { ok: false, reason: 'not_offered' };
  }

  try {
    const pictures = await loadOwnedPictures(pictureStore(), ids, where, secret);

    return pictures ? { ok: true, pictures } : { ok: false, reason: 'not_found' };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}

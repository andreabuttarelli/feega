import type { PictureMime } from './picture';
import { readPicture } from './picture';
import type { OwnedWhere, PictureRow, PictureStore } from './picture-ports';
import { openPicture } from './seal';

export type LoadedPicture = {
  id: string;
  mimeType: PictureMime;
  data: string;
};

export function loadPictureRow(row: PictureRow, secret: string): LoadedPicture {
  const bytes = openPicture(row.sealed, secret, { projectId: row.projectId, authorId: row.authorId, pictureId: row.id });
  const checked = readPicture(bytes);
  if (!checked.ok || checked.mime !== row.mimeType) {
    throw new Error('cloud_chat_bad_picture');
  }

  return { id: row.id, mimeType: checked.mime, data: bytes.toString('base64') };
}

export async function loadOwnedPictures(store: PictureStore, ids: readonly string[], where: OwnedWhere, secret: string): Promise<Map<string, LoadedPicture> | null> {
  if (new Set(ids).size !== ids.length) {
    return null;
  }

  const rows = await store.owned(ids, where);
  if (rows.length !== ids.length) {
    return null;
  }

  const byId = new Map(rows.map((row) => [row.id, row]));
  const loaded = new Map<string, LoadedPicture>();
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) {
      return null;
    }
    loaded.set(id, loadPictureRow(row, secret));
  }

  return loaded;
}

import type { Db } from '$lib/server/db/client';
import type { AvatarKind } from '$lib/server/profile/avatar-file';

export const AVATAR_BUCKET = 'avatars';

export async function putAvatar(db: Db, userId: string, file: AvatarKind & { bytes: Uint8Array }): Promise<{ url: string; path: string }> {
  const path = `${userId}/avatar-${crypto.randomUUID()}.${file.ext}`;
  const { error } = await db.storage.from(AVATAR_BUCKET).upload(path, file.bytes, { contentType: file.mime, upsert: false });

  if (error) {
    throw error;
  }

  return { url: db.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl, path };
}

export async function dropAvatarsExcept(db: Db, userId: string, keepPath: string | null): Promise<void> {
  const bucket = db.storage.from(AVATAR_BUCKET);
  const { data } = await bucket.list(userId);
  const stale = (data ?? []).map((entry) => `${userId}/${entry.name}`).filter((path) => path !== keepPath);

  if (stale.length) {
    await bucket.remove(stale);
  }
}

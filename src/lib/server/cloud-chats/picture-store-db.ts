import type { SupabaseClient } from '@supabase/supabase-js';
import type { PictureMime } from './picture';
import { canBind, type NewPicture, type OwnedWhere, type AttachWhere, type PictureMeta, type PictureRow, type PictureStore } from './picture-ports';

const TABLE = 'cloud_chat_pictures';
const META_COLUMNS = 'id, org_id, project_id, author_id, chat_id, mid, position, mime_type, used_at, created_at';
const COLUMNS = `${META_COLUMNS}, sealed`;

type RawPicture = {
  id: string;
  org_id: string;
  project_id: string;
  author_id: string;
  chat_id: string | null;
  mid: string | null;
  position: number;
  mime_type: PictureMime;
  sealed: string;
  used_at: string | null;
  created_at: string;
};

const toMeta = (row: Omit<RawPicture, 'sealed'>): PictureMeta => ({
  id: row.id,
  orgId: row.org_id,
  projectId: row.project_id,
  authorId: row.author_id,
  chatId: row.chat_id,
  mid: row.mid,
  position: Number(row.position),
  mimeType: row.mime_type,
  usedAt: row.used_at,
  createdAt: row.created_at
});

const toPicture = (row: RawPicture): PictureRow => ({ ...toMeta(row), sealed: row.sealed });

function mustOk(error: { message: string } | null): void {
  if (error) {
    throw new Error('cloud_chat_pictures_db_error');
  }
}

export function supabasePictures(db: SupabaseClient): PictureStore {
  const read = async (id: string): Promise<PictureRow | null> => {
    const { data, error } = await db.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle();
    mustOk(error);

    return data ? toPicture(data as RawPicture) : null;
  };

  const bindOne = async (id: string, position: number, where: AttachWhere): Promise<boolean> => {
    const row = await read(id);
    if (!row || !canBind(row, where)) {
      return false;
    }

    if (row.chatId !== null) {
      return true;
    }

    const { data, error } = await db
      .from(TABLE)
      .update({ chat_id: where.chatId, mid: where.mid, position, used_at: where.nowIso })
      .eq('id', id)
      .eq('project_id', where.projectId)
      .eq('author_id', where.authorId)
      .is('chat_id', null)
      .select('id');
    mustOk(error);

    return Array.isArray(data) && data.length === 1;
  };

  return {
    async insert(picture: NewPicture): Promise<void> {
      const { error } = await db.from(TABLE).insert({
        id: picture.id,
        org_id: picture.orgId,
        project_id: picture.projectId,
        author_id: picture.authorId,
        mime_type: picture.mimeType,
        sealed: picture.sealed,
        created_at: picture.nowIso
      });
      mustOk(error);
    },

    find: read,

    async owned(ids: readonly string[], where: OwnedWhere): Promise<PictureRow[]> {
      if (ids.length === 0) {
        return [];
      }

      const { data, error } = await db.from(TABLE).select(COLUMNS).in('id', [...ids]).eq('project_id', where.projectId).eq('author_id', where.authorId);
      mustOk(error);

      return ((data ?? []) as RawPicture[]).map(toPicture);
    },

    async listOwned(projectId: string, authorId: string): Promise<PictureMeta[]> {
      const { data, error } = await db.from(TABLE).select(META_COLUMNS).eq('project_id', projectId).eq('author_id', authorId).order('created_at', { ascending: false });
      mustOk(error);

      return ((data ?? []) as Omit<RawPicture, 'sealed'>[]).map(toMeta);
    },

    async attach(ids: readonly string[], where: AttachWhere): Promise<boolean> {
      if (new Set(ids).size !== ids.length) {
        return false;
      }

      for (let position = 0; position < ids.length; position += 1) {
        if (!(await bindOne(ids[position], position, where))) {
          return false;
        }
      }

      return true;
    },

    async forChat(chatId: string): Promise<PictureMeta[]> {
      const { data, error } = await db.from(TABLE).select(META_COLUMNS).eq('chat_id', chatId).order('position', { ascending: true });
      mustOk(error);

      return ((data ?? []) as Omit<RawPicture, 'sealed'>[]).map(toMeta);
    },

    async deleteUnused(beforeIso: string): Promise<number> {
      const { data, error } = await db.from(TABLE).delete().is('chat_id', null).is('used_at', null).lt('created_at', beforeIso).select('id');
      mustOk(error);

      return Array.isArray(data) ? data.length : 0;
    }
  };
}

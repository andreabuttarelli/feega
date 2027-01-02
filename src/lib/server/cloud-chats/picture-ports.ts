import type { PictureMime } from './picture';

export type PictureRow = {
  id: string;
  orgId: string;
  projectId: string;
  authorId: string;
  chatId: string | null;
  mid: string | null;
  position: number;
  mimeType: PictureMime;
  sealed: string;
  usedAt: string | null;
  createdAt: string;
};

export type PictureMeta = Omit<PictureRow, 'sealed'>;

export type NewPicture = {
  id: string;
  orgId: string;
  projectId: string;
  authorId: string;
  mimeType: PictureMime;
  sealed: string;
  nowIso: string;
};

export type OwnedWhere = {
  projectId: string;
  authorId: string;
};

export type AttachWhere = OwnedWhere & {
  chatId: string;
  mid: string;
  nowIso: string;
};

export type PictureStore = {
  insert(picture: NewPicture): Promise<void>;
  find(id: string): Promise<PictureRow | null>;
  owned(ids: readonly string[], where: OwnedWhere): Promise<PictureRow[]>;
  listOwned(projectId: string, authorId: string): Promise<PictureMeta[]>;
  attach(ids: readonly string[], where: AttachWhere): Promise<boolean>;
  forChat(chatId: string): Promise<PictureMeta[]>;
  deleteUnused(beforeIso: string): Promise<number>;
};

export const canBind = (row: PictureRow, where: AttachWhere): boolean =>
  row.projectId === where.projectId && row.authorId === where.authorId && (row.chatId === null || (row.chatId === where.chatId && row.mid === where.mid));

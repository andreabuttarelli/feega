import type { CollectionView } from '@feega/md-collections/types';
import type { Done } from '../port';

export type Created = { ok: true; path: string; text: string } | { ok: false; error: string };

export interface CollectionsPort {
  watch(handler: (list: CollectionView[]) => void): () => void;
  refresh(): void;
  read(path: string): Promise<string>;
  save(path: string, text: string): Promise<Done>;
  create(collection: string, title: string, locale?: string): Promise<Created>;
  remove(path: string): Promise<Done>;
  upload?(file: File): Promise<string | null>;
  image?(src: string): Promise<string | null>;
  watchPending?(handler: (count: number) => void): () => void;
}

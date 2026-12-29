import type { Attached } from '../../attachments';
import type { Sender } from '../../messages';
import type { Picture } from './agent-session';

export type Queued = { id: string; text: string; context: string | null; images: Picture[]; files: Attached[]; by?: Sender; brief?: string };

export type QueuedView = { id: string; text: string; images: number; files: number; atNextStep: boolean };

export type Merged = { text: string; context: string | null; images: Picture[]; files: Attached[]; by?: Sender; brief?: string };

const JOIN = '\n\n';

const distinct = (parts: (string | null | undefined)[]): string[] => [...new Set(parts.filter((part): part is string => Boolean(part)))];

const empty = ({ text, images, files }: Queued): boolean => !text.trim() && images.length === 0 && files.length === 0;

export const enqueue = (queue: Queued[], entry: Queued): Queued[] => [...queue, entry];

export const edited = (queue: Queued[], id: string, text: string): Queued[] => queue.map((entry) => (entry.id === id ? { ...entry, text } : entry)).filter((entry) => !empty(entry));

export const removed = (queue: Queued[], id: string): Queued[] => queue.filter((entry) => entry.id !== id);

export const merged = (queue: Queued[]): Merged | null => {
  if (queue.length === 0) {
    return null;
  }

  const context = distinct(queue.map((entry) => entry.context)).join(JOIN);
  const brief = distinct(queue.map((entry) => entry.brief)).join(JOIN);
  const mids = queue.flatMap((entry) => entry.by?.mids ?? []);
  const first = queue.find((entry) => entry.by)?.by;
  const by = mids.length ? { ...first, mids } : first;

  return {
    text: queue.map((entry) => entry.text).filter(Boolean).join(JOIN),
    context: context || null,
    images: queue.flatMap((entry) => entry.images),
    files: queue.flatMap((entry) => entry.files),
    ...(by && { by }),
    ...(brief && { brief })
  };
};

export const viewOf = (queue: Queued[], atNextStep: boolean): QueuedView[] => queue.map(({ id, text, images, files }) => ({ id, text, images: images.length, files: files.length, atNextStep }));

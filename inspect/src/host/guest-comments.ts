import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { CloudComment, CommentDraft, PageRect } from './cloud-api';

export const GUEST_COMMENT_MAX_CHARS = 500;
export const GUEST_NAME_MAX_CHARS = 40;
export const GUEST_COMMENTS_PER_MINUTE = 5;
export const DEFAULT_GUEST_NAME = 'Guest';
export const GUEST_SELECTOR_MAX_CHARS = 500;
export const GUEST_FILE_MAX_CHARS = 300;
export const GUEST_KEPT_MAX = 200;
export const GUEST_COMMENTS_FILE = 'guest-comments.json';

const FILE_VERSION = 1;
const TEMP_SUFFIX = '.tmp';
const SELECTOR_SHAPE = /^[\w.#:\[\]="'\-\s>*(),@/]+$/;

const MINUTE_MS = 60_000;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g;

export enum GuestAnswer {
  Added = 'added',
  Off = 'off',
  TooFast = 'too_fast',
  TooLong = 'too_long',
  Empty = 'empty',
  Full = 'full'
}

export const GUEST_REFUSAL: Record<Exclude<GuestAnswer, GuestAnswer.Added>, string> = {
  [GuestAnswer.Off]: 'Comments from guests are off',
  [GuestAnswer.TooFast]: 'Too many comments. Try again in a minute',
  [GuestAnswer.TooLong]: `Keep it under ${GUEST_COMMENT_MAX_CHARS} characters`,
  [GuestAnswer.Empty]: 'Write something first',
  [GuestAnswer.Full]: 'There are too many comments on this page'
};

export type GuestResult = { answer: GuestAnswer.Added; comment: CloudComment } | { answer: Exclude<GuestAnswer, GuestAnswer.Added> };

export const guestNameOf = (raw: string): string => raw.replace(CONTROL_CHARS, ' ').trim().slice(0, GUEST_NAME_MAX_CHARS).trim() || DEFAULT_GUEST_NAME;

const flat = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.replace(CONTROL_CHARS, ' ').trim().slice(0, max) : '');

const RECT_MAX = 100_000;

const rectOf = (raw: unknown): PageRect | undefined => {
  const r = raw as Partial<PageRect> | null | undefined;
  const sides = [r?.x, r?.y, r?.width, r?.height];

  return sides.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= RECT_MAX) ? (r as PageRect) : undefined;
};

const count = (raw: unknown): number => (Number.isInteger(raw) && (raw as number) >= 0 ? (raw as number) : 0);

function loaded(file: string | undefined): CloudComment[] {
  if (!file) {
    return [];
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { v?: number; comments?: CloudComment[] };

    return raw.v === FILE_VERSION && Array.isArray(raw.comments) ? raw.comments.filter((c) => c.guest === true && typeof c.id === 'string').slice(0, GUEST_KEPT_MAX) : [];
  } catch {
    return [];
  }
}

export const inside = (root: string, file: string): boolean => {
  const target = resolve(root, file);
  const from = relative(root, target);

  return from !== '' && !from.startsWith('..') && !isAbsolute(from) && existsSync(target);
};

export function guestComments({ now, newId, file, root }: { now: () => number; newId: () => string; file?: string; root?: string }) {
  const kept: CloudComment[] = loaded(file);
  let writing: Promise<unknown> = Promise.resolve();

  function save() {
    if (!file) {
      return;
    }
    const text = JSON.stringify({ v: FILE_VERSION, comments: kept });
    writing = writing.then(async () => {
      mkdirSync(dirname(file), { recursive: true });
      await writeFile(join(dirname(file), `${file.split('/').pop()}${TEMP_SUFFIX}`), text);
      await rename(join(dirname(file), `${file.split('/').pop()}${TEMP_SUFFIX}`), file);
    }).catch(() => undefined);
  }

  const placed = (sourceFile: string): boolean => root !== undefined && sourceFile !== '' && inside(root, sourceFile);
  const recent = new Map<string, number[]>();
  let on = true;

  function paced(userId: string): boolean {
    const since = now() - MINUTE_MS;
    const times = (recent.get(userId) ?? []).filter((at) => at > since);
    recent.set(userId, times);

    return times.length < GUEST_COMMENTS_PER_MINUTE;
  }

  return {
    flush: () => writing,
    isOn: () => on,
    setOn: (value: boolean) => void (on = value),
    list: (): CloudComment[] => [...kept],
    has: (id: string) => kept.some((c) => c.id === id),
    add(userId: string, name: string, draft: CommentDraft, sessionId: string): GuestResult {
      const body = typeof draft.body === 'string' ? draft.body.trim() : '';
      if (!on) {
        return { answer: GuestAnswer.Off };
      }
      if (!body) {
        return { answer: GuestAnswer.Empty };
      }
      if (body.length > GUEST_COMMENT_MAX_CHARS) {
        return { answer: GuestAnswer.TooLong };
      }
      if (kept.length >= GUEST_KEPT_MAX) {
        return { answer: GuestAnswer.Full };
      }
      if (!paced(userId)) {
        return { answer: GuestAnswer.TooFast };
      }

      recent.get(userId)!.push(now());
      const sourceFile = flat(draft.sourceFile, GUEST_FILE_MAX_CHARS);
      const selector = flat(draft.selector, GUEST_SELECTOR_MAX_CHARS);
      const known = placed(sourceFile) && SELECTOR_SHAPE.test(selector);
      const comment: CloudComment = {
        id: newId(),
        sessionId,
        authorId: userId,
        authorName: guestNameOf(name),
        body,
        selector: known ? selector : '',
        sourceFile: known ? sourceFile : '',
        sourceLine: known ? count(draft.sourceLine) : 0,
        sourceCol: known ? count(draft.sourceCol) : 0,
        parentId: null,
        createdAt: new Date(now()).toISOString(),
        resolvedAt: null,
        resolvedBy: null,
        guest: true,
        rect: rectOf(draft.rect)
      };
      kept.push(comment);
      save();

      return { answer: GuestAnswer.Added, comment };
    },
    reply(by: { userId: string; name: string }, parentId: string, body: string, sessionId: string): CloudComment | null {
      const parent = kept.find((c) => c.id === parentId && c.parentId === null);
      const text = body.trim();
      if (!parent || !text || text.length > GUEST_COMMENT_MAX_CHARS || kept.length >= GUEST_KEPT_MAX) {
        return null;
      }
      const comment: CloudComment = { ...parent, id: newId(), sessionId, authorId: by.userId, authorName: guestNameOf(by.name), body: text, parentId, createdAt: new Date(now()).toISOString(), resolvedAt: null, resolvedBy: null, guest: undefined, rect: undefined };
      kept.push(comment);
      save();

      return comment;
    },
    resolve(id: string): boolean {
      const found = kept.find((c) => c.id === id);
      if (!found) {
        return false;
      }
      found.resolvedAt ??= new Date(now()).toISOString();
      save();

      return true;
    },
    remove(id: string): boolean {
      const at = kept.findIndex((c) => c.id === id);
      if (at < 0) {
        return false;
      }
      kept.splice(at, 1);
      save();

      return true;
    }
  };
}

export type GuestComments = ReturnType<typeof guestComments>;

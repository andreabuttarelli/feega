import type { CloudComment, CommentDraft } from './cloud-api';

export const GUEST_COMMENT_MAX_CHARS = 500;
export const GUEST_NAME_MAX_CHARS = 40;
export const GUEST_COMMENTS_PER_MINUTE = 5;
export const DEFAULT_GUEST_NAME = 'Guest';
export const GUEST_SELECTOR_MAX_CHARS = 500;
export const GUEST_FILE_MAX_CHARS = 300;

const MINUTE_MS = 60_000;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g;

export enum GuestAnswer {
  Added = 'added',
  Off = 'off',
  TooFast = 'too_fast',
  TooLong = 'too_long',
  Empty = 'empty'
}

export const GUEST_REFUSAL: Record<Exclude<GuestAnswer, GuestAnswer.Added>, string> = {
  [GuestAnswer.Off]: 'Comments from guests are off',
  [GuestAnswer.TooFast]: 'Too many comments. Try again in a minute',
  [GuestAnswer.TooLong]: `Keep it under ${GUEST_COMMENT_MAX_CHARS} characters`,
  [GuestAnswer.Empty]: 'Write something first'
};

export type GuestResult = { answer: GuestAnswer.Added; comment: CloudComment } | { answer: Exclude<GuestAnswer, GuestAnswer.Added> };

export const guestNameOf = (raw: string): string => raw.replace(CONTROL_CHARS, ' ').trim().slice(0, GUEST_NAME_MAX_CHARS).trim() || DEFAULT_GUEST_NAME;

const flat = (raw: unknown, max: number): string => (typeof raw === 'string' ? raw.replace(CONTROL_CHARS, ' ').trim().slice(0, max) : '');

const count = (raw: unknown): number => (Number.isInteger(raw) && (raw as number) >= 0 ? (raw as number) : 0);

export function guestComments({ now, newId }: { now: () => number; newId: () => string }) {
  const kept: CloudComment[] = [];
  const recent = new Map<string, number[]>();
  let on = true;

  function paced(userId: string): boolean {
    const since = now() - MINUTE_MS;
    const times = (recent.get(userId) ?? []).filter((at) => at > since);
    recent.set(userId, times);

    return times.length < GUEST_COMMENTS_PER_MINUTE;
  }

  return {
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
      if (!paced(userId)) {
        return { answer: GuestAnswer.TooFast };
      }

      recent.get(userId)!.push(now());
      const comment: CloudComment = {
        id: newId(),
        sessionId,
        authorId: userId,
        authorName: guestNameOf(name),
        body,
        selector: flat(draft.selector, GUEST_SELECTOR_MAX_CHARS),
        sourceFile: flat(draft.sourceFile, GUEST_FILE_MAX_CHARS),
        sourceLine: count(draft.sourceLine),
        sourceCol: count(draft.sourceCol),
        parentId: null,
        createdAt: new Date(now()).toISOString(),
        resolvedAt: null,
        resolvedBy: null,
        guest: true
      };
      kept.push(comment);

      return { answer: GuestAnswer.Added, comment };
    },
    resolve(id: string): boolean {
      const found = kept.find((c) => c.id === id);
      if (!found) {
        return false;
      }
      found.resolvedAt ??= new Date(now()).toISOString();

      return true;
    },
    remove(id: string): boolean {
      const at = kept.findIndex((c) => c.id === id);
      if (at < 0) {
        return false;
      }
      kept.splice(at, 1);

      return true;
    }
  };
}

export type GuestComments = ReturnType<typeof guestComments>;

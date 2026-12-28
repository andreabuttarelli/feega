import type { CloudComment, CloudRevisions, PageRect, CommentDraft, ReviewStatus } from '../host/cloud-api';
import type { Pick, Source } from '../messages';
import { selectorOf } from './agent-context';

export const PIN_SLOT_PREFIX = 'pin:';

export enum CommentsTab {
  Open = 'open',
  Closed = 'closed'
}

const NOTHING_SEEN = '';
const PAGE_LINE = 1;
const PAGE_COL = 1;

export type PageTarget = { route: string; file: string | null };

export type Thread = { root: CloudComment; replies: CloudComment[] };

export type Pin = { id: string; number: number; source: Source; stack: number; replies: number; rect?: PageRect };

const byTime = (a: CloudComment, b: CloudComment) => a.createdAt.localeCompare(b.createdAt);

export const sourceOfComment = (c: CloudComment): Source => ({ file: c.sourceFile, line: c.sourceLine, col: c.sourceCol });

const sourceKey = (s: Source) => `${s.file}:${s.line}:${s.col}`;

export function threadsOf(comments: CloudComment[], showResolved: boolean): Thread[] {
  const roots = comments.filter((c) => c.parentId === null).sort(byTime);

  return roots
    .filter((root) => showResolved || root.resolvedAt === null)
    .map((root) => ({ root, replies: comments.filter((c) => c.parentId === root.id).sort(byTime) }));
}

export function pinsOf(threads: Thread[]): Pin[] {
  const open = threads.filter((t) => t.root.resolvedAt === null);
  const onElement = new Map<string, number>();

  return open.map((thread, index) => {
    const source = sourceOfComment(thread.root);
    const key = sourceKey(source);
    const stack = onElement.get(key) ?? 0;
    onElement.set(key, stack + 1);
    return { id: thread.root.id, number: index + 1, source, stack, replies: thread.replies.length, rect: thread.root.rect };
  });
}

export const pinSlot = (id: string) => `${PIN_SLOT_PREFIX}${id}`;

export const pinIdOf = (slot: string): string | null => (slot.startsWith(PIN_SLOT_PREFIX) ? slot.slice(PIN_SLOT_PREFIX.length) : null);

export function draftOf(pick: Pick | null, text: string, replyTo?: CloudComment): CommentDraft | null {
  const body = text.trim();
  if (!body) {
    return null;
  }
  if (replyTo) {
    return { body, selector: replyTo.selector, sourceFile: replyTo.sourceFile, sourceLine: replyTo.sourceLine, sourceCol: replyTo.sourceCol, parentId: replyTo.id };
  }
  if (!pick) {
    return null;
  }
  return { body, selector: selectorOf(pick), sourceFile: pick.source.file, sourceLine: pick.source.line, sourceCol: pick.source.col };
}

export function pageDraftOf(page: PageTarget, text: string): CommentDraft | null {
  const body = text.trim();
  if (!body || page.file === null) {
    return null;
  }

  return { body, selector: `page ${page.route}`, sourceFile: page.file, sourceLine: PAGE_LINE, sourceCol: PAGE_COL };
}

const STATUS_TEXT: Record<ReviewStatus, string> = { open: 'Awaiting review', changes_requested: 'Changes requested', approved: 'Approved' };

export function reviewLine(review: CloudRevisions): string {
  const latest = review.revisions.at(-1);
  if (!latest) {
    return 'No round published yet';
  }

  return `Round ${latest.number}: ${STATUS_TEXT[review.status]}`;
}

export function verdictLines(review: CloudRevisions): string[] {
  return (review.revisions.at(-1)?.verdicts ?? []).map((v) => `${v.reviewerName}: ${STATUS_TEXT[v.verdict]}${v.note ? ` - ${v.note}` : ''}`);
}

const latestAt = (comments: CloudComment[]) => comments.reduce((latest, c) => (c.createdAt > latest ? c.createdAt : latest), NOTHING_SEEN);

export function unreadOf(comments: CloudComment[], seenAt: string | null): number {
  if (seenAt === null) {
    return 0;
  }

  return comments.filter((c) => c.createdAt > seenAt).length;
}

export function seenAfter(seenAt: string | null, comments: CloudComment[], tab: CommentsTab): string | null {
  if (seenAt !== null && tab === CommentsTab.Closed) {
    return seenAt;
  }

  const latest = latestAt(comments);

  return latest > (seenAt ?? NOTHING_SEEN) ? latest : (seenAt ?? NOTHING_SEEN);
}

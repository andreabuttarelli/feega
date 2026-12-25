import type { WhatsNew } from '../host/whats-new';
import type { DevStop } from '../messages';

export enum NoticeKind {
  DevServer = 'dev-server',
  Update = 'update',
  WhatsNew = 'whats-new',
  Email = 'email',
  PageHeight = 'page-height'
}

export type NoticeState = { whatsNew: WhatsNew | null; update: string | null; askEmail: boolean; devStop: DevStop | null; heavyPages: boolean; closed: ReadonlySet<NoticeKind> };

const NOTICES: { kind: NoticeKind; testId: string; has: (state: NoticeState) => boolean }[] = [
  { kind: NoticeKind.DevServer, testId: 'dev-server-notice', has: (state) => !!state.devStop },
  { kind: NoticeKind.Update, testId: 'update-notice', has: (state) => !!state.update },
  { kind: NoticeKind.WhatsNew, testId: 'whats-new', has: (state) => !!state.whatsNew },
  { kind: NoticeKind.Email, testId: 'email-ask', has: (state) => state.askEmail },
  { kind: NoticeKind.PageHeight, testId: 'page-height-notice', has: (state) => state.heavyPages }
];

const PEEK_PX = 5;
const PEEK_SHRINK = 0.04;

export const peekOf = (depth: number) => ({ y: depth * PEEK_PX, scale: 1 - depth * PEEK_SHRINK });

export const peekTotalPx = (count: number) => Math.max(0, count - 1) * PEEK_PX;

export const openNotices = (state: NoticeState) => NOTICES.filter((n) => n.has(state) && !state.closed.has(n.kind)).map((n) => n.kind);

export const closeNotice = (closed: ReadonlySet<NoticeKind>, kind: NoticeKind) => new Set(closed).add(kind);

export const testIdOf = (kind: NoticeKind) => NOTICES.find((n) => n.kind === kind)!.testId;

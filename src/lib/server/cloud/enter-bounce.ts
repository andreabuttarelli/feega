import type { Cookies } from '@sveltejs/kit';

const BOUNCE_WINDOW_MS = 15_000;
const COOKIE_MAX_AGE_S = 30;

const cookieOf = (sid: string): string => `feega_enter_${sid}`;

const pathOf = (sid: string): string => `/s/${sid}`;

export enum Bounce {
  None = 'none',
  Retry = 'retry',
  Waited = 'waited'
}

export enum EntryKind {
  Normal = 'normal',
  Wait = 'wait'
}

const WAIT_MARK = ':wait';

export function markEntered(cookies: Cookies, sid: string, nowMs: number, kind: EntryKind = EntryKind.Normal): void {
  const value = kind === EntryKind.Wait ? `${nowMs}${WAIT_MARK}` : String(nowMs);
  cookies.set(cookieOf(sid), value, { path: pathOf(sid), httpOnly: true, sameSite: 'lax', maxAge: COOKIE_MAX_AGE_S });
}

export function cameBack(cookies: Cookies, sid: string, nowMs: number): Bounce {
  const raw = cookies.get(cookieOf(sid));
  if (!raw) {
    return Bounce.None;
  }

  const waited = raw.endsWith(WAIT_MARK);
  const enteredAt = Number(waited ? raw.slice(0, -WAIT_MARK.length) : raw);
  if (!enteredAt) {
    return Bounce.None;
  }

  cookies.delete(cookieOf(sid), { path: pathOf(sid) });
  if (nowMs - enteredAt >= BOUNCE_WINDOW_MS || nowMs < enteredAt) {
    return Bounce.None;
  }

  return waited ? Bounce.Waited : Bounce.Retry;
}

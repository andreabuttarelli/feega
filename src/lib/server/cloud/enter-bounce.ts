import type { Cookies } from '@sveltejs/kit';

const BOUNCE_WINDOW_MS = 15_000;
const COOKIE_MAX_AGE_S = 30;

const cookieOf = (sid: string): string => `feega_enter_${sid}`;

const pathOf = (sid: string): string => `/s/${sid}`;

export function markEntered(cookies: Cookies, sid: string, nowMs: number): void {
  cookies.set(cookieOf(sid), String(nowMs), { path: pathOf(sid), httpOnly: true, sameSite: 'lax', maxAge: COOKIE_MAX_AGE_S });
}

export function cameBack(cookies: Cookies, sid: string, nowMs: number): boolean {
  const enteredAt = Number(cookies.get(cookieOf(sid)));
  if (!enteredAt) {
    return false;
  }

  cookies.delete(cookieOf(sid), { path: pathOf(sid) });

  return nowMs - enteredAt < BOUNCE_WINDOW_MS && nowMs >= enteredAt;
}

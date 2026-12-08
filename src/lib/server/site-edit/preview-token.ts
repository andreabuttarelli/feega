import { createHmac, timingSafeEqual } from 'node:crypto';

export type Look = { origin: string; route: string };

const TTL_MS = 10 * 60 * 1000;
const PURPOSE = 'studio-preview.';

const signOf = (body: string, secret: string) => createHmac('sha256', PURPOSE + secret).update(body).digest('base64url');

export function signPreview(look: Look, secret: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ ...look, exp: now + TTL_MS })).toString('base64url');

  return `${body}.${signOf(body, secret)}`;
}

export function openPreview(token: string, secret: string, now = Date.now()): Look | null {
  const [body = '', sign = ''] = token.split('.');
  const expected = Buffer.from(signOf(body, secret));
  const given = Buffer.from(sign);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  try {
    const { origin, route, exp } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));

    return exp > now ? { origin, route } : null;
  } catch {
    return null;
  }
}

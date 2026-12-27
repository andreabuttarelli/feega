import type { RequestHandler } from './$types';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

type Tokens = { access_token?: unknown; refresh_token?: unknown };

const reply = (status: number): Response => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export const POST: RequestHandler = async ({ request, url, cookies, locals: { supabase } }) => {
  const origin = request.headers.get('origin');
  if (origin !== null && origin !== url.origin) {
    return reply(FORBIDDEN);
  }

  const tokens: Tokens = await request.json().catch(() => ({}));
  const { access_token, refresh_token } = tokens;
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
    return reply(BAD_REQUEST);
  }

  const { data, error: unverified } = await supabase.auth.getUser(access_token);
  if (unverified || !data.user) {
    return reply(UNAUTHORIZED);
  }

  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) {
    return reply(UNAUTHORIZED);
  }

  cookies.getAll().filter(({ name }) => SESSION_COOKIE.test(name)).forEach(({ name, value }) => cookies.set(name, value, { path: '/', httpOnly: true, secure: true, sameSite: 'lax' }));

  return reply(NO_CONTENT);
};

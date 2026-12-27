import type { RequestHandler } from './$types';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;

type Tokens = { access_token?: unknown; refresh_token?: unknown };

export const POST: RequestHandler = async ({ request, locals: { supabase } }) => {
  const tokens: Tokens = await request.json().catch(() => ({}));
  const { access_token, refresh_token } = tokens;
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
    return new Response(null, { status: BAD_REQUEST });
  }

  const { error } = await supabase.auth.setSession({ access_token, refresh_token });

  return new Response(null, { status: error ? UNAUTHORIZED : NO_CONTENT, headers: { 'cache-control': 'no-store' } });
};

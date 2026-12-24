import type { RequestHandler } from './$types';
import { Http } from '$lib/server/cloud/access';
import { isVisitorOrigin } from '$lib/server/cloud/hosts';
import { dbStore } from '$lib/server/mobile/db-store';
import { redeemCode } from '$lib/server/mobile/session-code';

const SEE_OTHER = 303;
const USED = 'This link was already used or has expired. Go back to Feega and open the project again.';

function trusted(target: string, siteOrigin: string): boolean {
  try {
    const { origin } = new URL(target);

    return origin === siteOrigin || isVisitorOrigin(origin);
  } catch {
    return false;
  }
}

export const GET: RequestHandler = async ({ url, locals }) => {
  const code = url.searchParams.get('code') ?? '';
  const target = code ? await redeemCode(dbStore(locals.supabase), code, Date.now()).catch(() => null) : null;
  if (!target || !trusted(target, url.origin)) {
    return new Response(USED, { status: Http.Gone, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }

  return new Response(null, { status: SEE_OTHER, headers: { location: target, 'cache-control': 'no-store' } });
};

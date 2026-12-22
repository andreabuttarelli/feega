import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { deepLink, issueLinkToken, LINK_TOKEN_TTL_MS } from '$lib/server/telegram/link-token';
import { dbTokens } from '$lib/server/telegram/links-db';

const MS_PER_SECOND = 1000;

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const { data, error } = await supabase.from('telegram_links').select('telegram_user_id').eq('user_id', user.id).eq('org_id', orgId).maybeSingle();
  if (error) {
    return reject('telegram_unavailable', Http.ServerError);
  }

  return json({ connected: data !== null, configured: Boolean(env.TELEGRAM_BOT_USERNAME) }, { status: Http.Ok });
};

export const POST: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const username = env.TELEGRAM_BOT_USERNAME;
  if (!username) {
    return reject('telegram_not_configured', Http.Unavailable);
  }

  const { user, orgId } = opened.call;
  const token = await issueLinkToken(dbTokens(), { orgId, userId: user.id }, new Date());

  return json({ url: deepLink(username, token), expiresIn: LINK_TOKEN_TTL_MS / MS_PER_SECOND }, { status: Http.Created });
};

export const DELETE: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;
  const { error } = await supabase.from('telegram_links').delete().eq('user_id', user.id);

  return error ? reject('telegram_unavailable', Http.ServerError) : json({ connected: false }, { status: Http.Ok });
};

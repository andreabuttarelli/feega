import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http, NOT_PAIRED, readSources, targetOf } from '$lib/server/site-edit/handlers';
import { hubFor } from '$lib/server/site-edit/live-hub';
import { isPaired } from '$lib/server/site-edit/pairings';

export const GET: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user } = opened.call;
  const target = targetOf(url.searchParams.get('repo'), url.searchParams.get('branch'));
  if (!target) {
    return json({ ok: false, error: 'repo and branch are required' }, { status: Http.BadRequest });
  }
  if (!(await isPaired(supabase, user.id, url.searchParams.get('origin'), target))) {
    return json({ ok: false, paired: false, error: NOT_PAIRED }, { status: Http.Forbidden });
  }
  const reply = await readSources(await hubFor(user.id), target);

  return json(reply.body, { status: reply.status });
};

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authenticate } from '$lib/server/cli-auth';
import { Http, readSources, targetOf } from '$lib/server/site-edit/handlers';
import { hubFor } from '$lib/server/site-edit/live-hub';

export const GET: RequestHandler = async ({ request, url }) => {
  const { user, error } = await authenticate(request);
  if (error) {
    return error;
  }
  const target = targetOf(url.searchParams.get('repo'), url.searchParams.get('branch'));
  if (!target) {
    return json({ ok: false, error: 'repo and branch are required' }, { status: Http.BadRequest });
  }
  const reply = await readSources(await hubFor(user.id), target);

  return json(reply.body, { status: reply.status });
};

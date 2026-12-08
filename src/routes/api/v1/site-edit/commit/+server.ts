import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http, NOT_PAIRED, editsOf, targetOf, writeEdits } from '$lib/server/site-edit/handlers';
import { hubFor } from '$lib/server/site-edit/live-hub';
import { isPaired } from '$lib/server/site-edit/pairings';

export const POST: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user } = opened.call;
  const body = await request.json().catch(() => null);
  const target = targetOf(body?.repo, body?.branch);
  const edits = editsOf(body?.edits);
  if (!target || !edits) {
    return json({ ok: false, error: 'repo, branch and edits are required' }, { status: Http.BadRequest });
  }
  if (!(await isPaired(supabase, user.id, body?.origin, target))) {
    return json({ ok: false, paired: false, error: NOT_PAIRED }, { status: Http.Forbidden });
  }
  const reply = await writeEdits(await hubFor(user.id), target, edits);

  return json(reply.body, { status: reply.status });
};

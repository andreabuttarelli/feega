import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authenticate } from '$lib/server/cli-auth';
import { Http, editsOf, targetOf, writeEdits } from '$lib/server/site-edit/handlers';
import { hubFor } from '$lib/server/site-edit/live-hub';

export const POST: RequestHandler = async ({ request }) => {
  const { user, error } = await authenticate(request);
  if (error) {
    return error;
  }
  const body = await request.json().catch(() => null);
  const target = targetOf(body?.repo, body?.branch);
  const edits = editsOf(body?.edits);
  if (!target || !edits) {
    return json({ ok: false, error: 'repo, branch and edits are required' }, { status: Http.BadRequest });
  }
  const reply = await writeEdits(await hubFor(user.id), target, edits);

  return json(reply.body, { status: reply.status });
};

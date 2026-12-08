import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openSite } from '$lib/server/site-edit/access';
import { Http, editsOf, writeEdits } from '$lib/server/site-edit/handlers';

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const edits = editsOf(body?.edits);
  if (!edits) {
    return json({ ok: false, error: 'edits are required' }, { status: Http.BadRequest });
  }
  const reply = await writeEdits(studio.hub, studio.site, edits, studio.editor);

  return json(reply.body, { status: reply.status });
};

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http } from '$lib/server/cloud/access';
import { openHostManage } from '$lib/server/cloud/host-call';
import { revokeHost } from '$lib/server/cloud/host-live';

export const DELETE: RequestHandler = async ({ request, params }) => {
  const opened = await openHostManage(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const live = await revokeHost(opened.call.supabase, opened.host);

  return json({ ok: true, live }, { status: Http.Ok });
};

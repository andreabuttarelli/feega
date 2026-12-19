import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, Http, reject } from '$lib/server/cloud/access';
import { openHostManage } from '$lib/server/cloud/host-call';
import { revokeHost } from '$lib/server/cloud/host-live';
import { machineName, renameHost } from '$lib/server/cloud/machines';

export const DELETE: RequestHandler = async ({ request, params }) => {
  const opened = await openHostManage(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const live = await revokeHost(opened.call.supabase, opened.host);

  return json({ ok: true, live }, { status: Http.Ok });
};

export const PATCH: RequestHandler = async ({ request, params }) => {
  const opened = await openHostManage(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const name = machineName((await bodyOf(request)).name);
  if (!name) {
    return reject('invalid_name', Http.BadRequest);
  }

  await renameHost(opened.call.supabase, opened.host, name);

  return json({ ok: true, name }, { status: Http.Ok });
};

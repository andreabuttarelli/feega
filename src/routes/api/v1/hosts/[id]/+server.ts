import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, Http, reject } from '$lib/server/cloud/access';
import { openHostManage } from '$lib/server/cloud/host-call';
import { revokeHost } from '$lib/server/cloud/host-live';
import { machineName, renameHost, setHostRemote, setHostShared } from '$lib/server/cloud/machines';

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

  const body = await bodyOf(request);
  const { supabase, user } = opened.call;

  if (typeof body.shared === 'boolean' || typeof body.remote === 'boolean') {
    if (opened.host.owner_user_id !== user.id) {
      return reject('not_allowed', Http.Forbidden);
    }
    typeof body.shared === 'boolean' && (await setHostShared(supabase, opened.host, body.shared));
    typeof body.remote === 'boolean' && (await setHostRemote(supabase, opened.host, body.remote));

    return json({ ok: true }, { status: Http.Ok });
  }

  const name = machineName(body.name);
  if (!name) {
    return reject('invalid_name', Http.BadRequest);
  }

  await renameHost(supabase, opened.host, name);

  return json({ ok: true, name }, { status: Http.Ok });
};

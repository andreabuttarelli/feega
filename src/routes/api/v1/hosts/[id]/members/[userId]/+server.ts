import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { openHostManage } from '$lib/server/cloud/host-call';
import { removeHostMember, setHostRole } from '$lib/server/cloud/host-live';
import type { VisitorRole } from '$lib/server/cloud/sessions';

const VISITOR_ROLES: readonly string[] = ['viewer', 'editor'];

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openHostManage(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const { role } = await bodyOf(request);
  if (typeof role !== 'string' || !VISITOR_ROLES.includes(role)) {
    return reject('invalid_role', Http.BadRequest);
  }

  const { supabase, orgId } = opened.call;
  if (!(await orgRoleOf(supabase, orgId, params.userId))) {
    return reject('not_an_org_member', Http.NotFound);
  }

  const live = await setHostRole(supabase, opened.host, params.userId, role as VisitorRole);

  return json({ ok: true, live }, { status: Http.Ok });
};

export const DELETE: RequestHandler = async ({ request, params }) => {
  const opened = await openHostManage(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }
  if (params.userId === opened.host.owner_user_id) {
    return reject('cannot_remove_owner', Http.BadRequest);
  }

  const live = await removeHostMember(opened.call.supabase, opened.host, params.userId);

  return json({ ok: true, live }, { status: Http.Ok });
};

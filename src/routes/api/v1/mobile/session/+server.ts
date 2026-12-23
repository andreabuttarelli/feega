import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, reject } from '$lib/server/cloud/access';
import { attachTo } from '$lib/server/cloud/host-attach';
import { openHostCall } from '$lib/server/cloud/host-call';
import { dbStore } from '$lib/server/mobile/db-store';
import { issueCode } from '$lib/server/mobile/session-code';

const ENTER_PATH = '/mobile/enter';
const UNAVAILABLE = 'mobile_unavailable';

export const POST: RequestHandler = async ({ request, url }) => {
  const body = (await request.clone().json().catch(() => null)) as { host?: unknown } | null;
  const hostId = typeof body?.host === 'string' ? body.host : '';
  const opened = await openHostCall(request, hostId);
  if (opened instanceof Response) {
    return opened;
  }

  const { call, host, role } = opened;
  const attached = await attachTo(call.supabase, host, call.user.id, role);
  if (!attached) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const code = await issueCode(dbStore(call.supabase), { userId: call.user.id, orgId: call.orgId, target: attached.url, nowMs: Date.now() }).catch(() => null);
  if (!code) {
    return reject(UNAVAILABLE, Http.Unavailable);
  }

  const enter = new URL(ENTER_PATH, url.origin);
  enter.searchParams.set('code', code);

  return json({ url: enter.toString(), editorOrigin: new URL(attached.url).origin }, { status: Http.Ok });
};

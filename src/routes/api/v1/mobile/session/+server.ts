import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg, type OrgCall } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { isDeviceClaim } from '../../../../../../packages/share-protocol/src/visit-device';
import { openHostCall } from '$lib/server/cloud/host-call';
import { isHostProjectKey } from '$lib/server/cloud/host-projects';
import { HostLinkFailure, openHostLink } from '$lib/server/cloud/host-session';
import { relayKey } from '$lib/server/cloud/relay-key';
import { VisitKind } from '$lib/server/cloud/visit';
import { visitorDb } from '$lib/server/cloud/visitor-db';
import { dbStore } from '$lib/server/mobile/db-store';
import { issueCode } from '$lib/server/mobile/session-code';
import { shareLink } from '$lib/server/mobile/share-link';

const ENTER_PATH = '/mobile/enter';
const UNAVAILABLE = 'mobile_unavailable';
const INVALID_DEVICE = 'invalid_device';

type Handover = { call: OrgCall; target: string; fragment: string };

async function handOver({ call, target, fragment }: Handover, origin: string): Promise<Response> {
  const code = await issueCode(dbStore(call.supabase), { userId: call.user.id, orgId: call.orgId, target, nowMs: Date.now() }).catch(() => null);
  if (!code) {
    return reject(UNAVAILABLE, Http.Unavailable);
  }

  const enter = new URL(ENTER_PATH, origin);
  enter.searchParams.set('code', code);

  return json({ url: `${enter}${fragment}`, editorOrigin: new URL(target).origin }, { status: Http.Ok });
}

async function ofShare(request: Request, sid: string, origin: string): Promise<Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const secret = relayKey();
  if (!secret) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const { call } = opened;
  const outcome = await shareLink(visitorDb(), { sid, userId: call.user.id, secret, now: new Date() });
  if (outcome.kind === VisitKind.Enter) {
    return handOver({ call, target: outcome.url, fragment: '' }, origin);
  }

  if (outcome.kind === VisitKind.Ended) {
    return reject('session_ended', Http.Conflict);
  }

  return outcome.kind === VisitKind.NotFound ? reject('session_not_found', Http.NotFound) : reject('session_forbidden', Http.Forbidden);
}

type Asked = { project?: unknown; device?: unknown };

async function ofHost(request: Request, hostId: string, origin: string, { project: wanted, device }: Asked): Promise<Response> {
  const opened = await openHostCall(request, hostId);
  if (opened instanceof Response) {
    return opened;
  }

  if (device !== undefined && !isDeviceClaim(device)) {
    return reject(INVALID_DEVICE, Http.BadRequest);
  }

  const { call, host, role } = opened;
  const asked = wanted !== undefined && wanted !== null;
  if (asked && host.owner_user_id !== call.user.id) {
    return reject('owner_only', Http.Forbidden);
  }
  if (asked && !isHostProjectKey(wanted)) {
    return reject('invalid_project', Http.BadRequest);
  }

  const link = await openHostLink(call.supabase, { host, userId: call.user.id, orgId: call.orgId, role, origin, device, ...(asked && { project: wanted as string }) });
  if (!link.ok) {
    if (link.failure === HostLinkFailure.DeviceRefused) {
      return reject(link.failure, Http.Forbidden);
    }
    if (link.failure === HostLinkFailure.EditorNotAllowed) {
      return reject('editor_not_allowed', Http.Forbidden);
    }

    return reject(link.failure === HostLinkFailure.Offline ? 'host_offline' : UNAVAILABLE, Http.Unavailable);
  }

  return json({ url: link.url, editorOrigin: link.editorOrigin }, { status: Http.Ok });
}

export const POST: RequestHandler = async ({ request, url }) => {
  const body = (await request.clone().json().catch(() => null)) as { host?: unknown; sid?: unknown; project?: unknown; device?: unknown } | null;
  if (typeof body?.sid === 'string') {
    return ofShare(request, body.sid, url.origin);
  }

  return ofHost(request, typeof body?.host === 'string' ? body.host : '', url.origin, body ?? {});
};

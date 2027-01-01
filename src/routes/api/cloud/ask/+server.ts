import type { RequestHandler } from './$types';
import { directBody } from '../../../../../packages/direct-answer/src';
import { OrgAction } from '$lib/org-roles';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';
import { Http, reject } from '$lib/server/cloud/access';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import type { SessionRow } from '$lib/server/cloud/sessions';
import { validTurns } from '$lib/server/direct-chat/turns';

const VIEWER = 'viewer';
const LIVE = 'live';

const isOpen = (session: SessionRow): boolean => session.status === LIVE && Date.parse(session.expires_at) > Date.now();

export const POST: RequestHandler = async ({ request, url }) => {
  if (!offered()) {
    return notOffered();
  }

  const caller = await openingCaller(request, OrgAction.Edit);
  if (caller instanceof Response) {
    return caller;
  }
  if (caller.role === VIEWER || !isOpen(caller.session)) {
    return reject('forbidden', Http.Forbidden);
  }

  const turns = validTurns(await request.json().catch(() => null));
  if (!turns) {
    return reject('invalid_turns', Http.BadRequest);
  }

  const upstream = new Request(request.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: directBody(turns)
  });

  return forwardMessages(upstream, caller.session.org_id, proxyDeps(request, url, caller.claims.sub, caller.projectId));
};

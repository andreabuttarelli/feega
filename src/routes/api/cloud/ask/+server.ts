import type { RequestHandler } from './$types';
import { directBody, type DirectTurn } from '../../../../../packages/direct-answer/src';
import { OrgAction } from '$lib/org-roles';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';
import { Http, reject } from '$lib/server/cloud/access';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import type { SessionRow } from '$lib/server/cloud/sessions';
import { readJsonLimited } from '$lib/server/direct-chat/body';
import { resolveModelTurns } from '$lib/server/direct-chat/model-pictures';
import { MAX_ASK_BYTES, validTurns } from '$lib/server/direct-chat/turns';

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

  const read = await readJsonLimited(request, MAX_ASK_BYTES);
  if (!read.ok) {
    return reject(read.tooLarge ? 'body_too_large' : 'invalid_turns', read.tooLarge ? Http.TooLarge : Http.BadRequest);
  }
  const turns: DirectTurn[] | null = validTurns(read.body);
  if (!turns) {
    return reject('invalid_turns', Http.BadRequest);
  }

  const resolved = await resolveModelTurns(turns, { projectId: caller.projectId, authorId: caller.claims.sub });
  if (!resolved.ok) {
    const status = resolved.error === 'unreadable' ? Http.ServerError : Http.NotFound;

    return reject(resolved.error, status);
  }

  const upstream = new Request(request.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: directBody(resolved.turns)
  });

  return forwardMessages(upstream, caller.session.org_id, proxyDeps(request, url, caller.claims.sub, caller.projectId));
};

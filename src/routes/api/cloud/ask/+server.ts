import type { RequestHandler } from './$types';
import { directBody, type DirectTurn } from '../../../../../packages/direct-answer/src';
import { OrgAction } from '$lib/org-roles';
import { forwardMessages } from '$lib/server/ai-credits/messages-proxy';
import { notOffered, offered, proxyDeps } from '$lib/server/ai-credits/proxy-env';
import { Http, reject } from '$lib/server/cloud/access';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import type { SessionRow } from '$lib/server/cloud/sessions';

const VIEWER = 'viewer';
const LIVE = 'live';
const MIN_TURNS = 1;
const MAX_TURNS = 40;
const MAX_CHARS = 60_000;

function validTurns(value: unknown): DirectTurn[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const raw = (value as { turns?: unknown }).turns;
  if (!Array.isArray(raw) || raw.length < MIN_TURNS || raw.length > MAX_TURNS) {
    return null;
  }

  const turns: DirectTurn[] = [];
  let chars = 0;

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null;
    }

    const { role, content } = item as { role?: unknown; content?: unknown };
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      return null;
    }

    chars += content.length;
    if (chars > MAX_CHARS) {
      return null;
    }

    turns.push({ role, content });
  }

  if (turns[0].role !== 'user' || turns[turns.length - 1].role !== 'user') {
    return null;
  }

  return turns;
}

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

  const parsed = await request.json().catch(() => null);
  const turns = validTurns(parsed);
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

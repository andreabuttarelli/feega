import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { canEdit } from '../../../../../../packages/share-protocol/src/visitor';
import { openOrg } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { relayKey } from '$lib/server/cloud/relay-key';
import { isOrgMember, sessionById } from '$lib/server/cloud/sessions';
import { isSid } from '$lib/server/cloud/sid';
import { VisitKind } from '$lib/server/cloud/visit';
import { visitorDb } from '$lib/server/cloud/visitor-db';
import { shareLink } from '$lib/server/mobile/share-link';

const READ_ONLY = 'You can read this project but not write in it.';
const PERSON_ONLY = 'Sign in on your phone to write here.';
const UNKNOWN = 'session_not_found';
const NOT_STORED = { 'cache-control': 'no-store' };

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.clone().json().catch(() => null)) as { sid?: unknown } | null;
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { user, apiKey } = opened.call;
  if (apiKey) {
    return reject(PERSON_ONLY, Http.Forbidden);
  }

  const secret = relayKey();
  if (!secret) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const db = visitorDb();
  const sid = typeof body?.sid === 'string' && isSid(body.sid) ? body.sid : null;
  const session = sid ? await sessionById(db, sid) : null;
  if (!session || !(await isOrgMember(db, session.org_id, user.id))) {
    return reject(UNKNOWN, Http.NotFound);
  }

  const outcome = await shareLink(db, { sid: session.id, userId: user.id, secret, now: new Date() });
  if (outcome.kind === VisitKind.Ended) {
    return reject('session_ended', Http.Conflict);
  }

  if (outcome.kind !== VisitKind.Enter) {
    return reject('session_forbidden', Http.Forbidden);
  }

  return canEdit(outcome.role) ? json({ url: outcome.url }, { status: Http.Ok, headers: NOT_STORED }) : reject(READ_ONLY, Http.Forbidden);
};

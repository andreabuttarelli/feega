import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Phase, viewOf } from '$lib/cloud/client/sandbox-view';
import { can, OrgAction } from '$lib/org-roles';
import { sandboxPathOf } from '$lib/projects/paths';
import { Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { relaySecret } from '$lib/server/cloud/relay-key';
import { isOrgMember, roleIn, sessionById } from '$lib/server/cloud/sessions';
import { Audience, TokenCheck, verifyToken } from '$lib/server/cloud/token';
import { visitorDb } from '$lib/server/cloud/visitor-db';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { statusOf, type Status } from '$lib/server/cloud-sandbox/service';

const BEARER = 'Bearer ';
const PROBLEM_PHASES: ReadonlySet<Phase> = new Set([Phase.Failed, Phase.NoApp, Phase.Blocked, Phase.Slow, Phase.Asleep]);
const FALLBACK_PROBLEM = 'This project needs your attention.';

function problemOf(status: Status, nowMs: number): { message: string } | null {
  if (status.creditsOutUntilMs !== null && nowMs >= status.creditsOutUntilMs) {
    return { message: 'Your credits are out.' };
  }
  if (status.stoppedByCap || (status.capStopsAtMs !== null && nowMs >= status.capStopsAtMs)) {
    return { message: 'Your team reached its usage limit.' };
  }

  const view = viewOf({
    state: status.state,
    warnInMs: status.warnInMs,
    member: true,
    settled: true,
    failure: { stage: status.failedStage, reason: status.failedReason },
    app: status.app,
    sid: status.sid
  });
  if (PROBLEM_PHASES.has(view.phase)) {
    return { message: view.message || FALLBACK_PROBLEM };
  }

  return null;
}

export const GET: RequestHandler = async ({ request, url }) => {
  const header = request.headers.get('authorization');
  const secret = relaySecret();
  if (!secret) {
    return reject('not_configured', Http.Unavailable);
  }
  if (!header?.startsWith(BEARER)) {
    return reject('unauthorized', Http.Unauthorized);
  }

  const verdict = await verifyToken(header.slice(BEARER.length), secret);
  if (verdict.check !== TokenCheck.Valid || verdict.claims.aud !== Audience.Opening) {
    return reject('unauthorized', Http.Unauthorized);
  }

  const { claims } = verdict;
  const db = visitorDb();
  const session = await sessionById(db, claims.sid);
  const projectId = session?.team_project_id;
  if (!session || session.org_id !== claims.org || !projectId) {
    return reject('not_found', Http.NotFound);
  }

  const role = await roleIn(db, session, claims.sub);
  if (!role) {
    return reject('forbidden', Http.Forbidden);
  }
  const member = role === 'host' || (await isOrgMember(db, session.org_id, claims.sub));
  if (!member) {
    return reject('forbidden', Http.Forbidden);
  }
  if (role !== 'host') {
    const orgRole = await orgRoleOf(db, session.org_id, claims.sub);
    if (!orgRole || !can(orgRole, OrgAction.View)) {
      return reject('forbidden', Http.Forbidden);
    }
  }

  const { data } = await db.from('team_projects').select('name').eq('id', projectId).maybeSingle();
  const name = (data as { name?: string } | null)?.name;
  if (!name) {
    return reject('not_found', Http.NotFound);
  }

  const deps = sandboxDeps();
  if (!deps) {
    return reject('not_configured', Http.Unavailable);
  }

  const status = await statusOf(deps, { projectId });
  const problem = problemOf(status, deps.nowMs());
  const moved = status.sid !== null && status.sid !== claims.sid;

  return json(
    { name, steps: status.opening?.steps ?? [], problem, back: `${url.origin}${sandboxPathOf(projectId)}?problem=1`, ...(moved && { next: `${url.origin}/s/${status.sid}` }) },
    { headers: { 'cache-control': 'no-store' } }
  );
};

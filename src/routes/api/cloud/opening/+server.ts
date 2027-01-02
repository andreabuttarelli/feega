import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Phase, viewOf } from '$lib/cloud/client/sandbox-view';
import { sandboxPathOf } from '$lib/projects/paths';
import { Http, reject } from '$lib/server/cloud/access';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import { pictureKey } from '$lib/server/cloud-chats/picture-deps';
import { sandboxDeps } from '$lib/server/cloud-sandbox/deps';
import { statusOf, type Status } from '$lib/server/cloud-sandbox/service';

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
  const caller = await openingCaller(request);
  if (caller instanceof Response) {
    return caller;
  }

  const { db, claims, projectId } = caller;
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
    { name, steps: status.opening?.steps ?? [], problem, pictures: Boolean(pictureKey()), back: `${url.origin}${sandboxPathOf(projectId)}?problem=1`, ...(moved && { next: `${url.origin}/s/${status.sid}` }) },
    { headers: { 'cache-control': 'no-store' } }
  );
};

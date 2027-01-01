import { json } from '@sveltejs/kit';
import { Caller, machineCallerOf } from './machine-auth';
import { machineAuth } from './machine-auth-db';
import { sandboxDeps } from './deps';
import { Verdict } from './autosave';
import { settle } from './settled';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;

export async function settledHandler(request: Request): Promise<Response> {
  const caller = await machineCallerOf(request, machineAuth());
  if (caller.kind !== Caller.Machine) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }

  const deps = sandboxDeps();
  if (!deps?.github) {
    return json({ saved: null });
  }

  const row = (await deps.store.live()).find((one) => one.id === caller.sandboxId);
  const projectId = caller.projectId && caller.projectId !== row?.projectId ? caller.projectId : undefined;
  const verdict = await settle(
    {
      store: deps.store,
      provider: deps.provider,
      saved: deps.saved,
      copies: deps.copies,
      github: deps.github,
      nowMs: deps.nowMs,
      machineProjects: deps.machineProjects,
      repoOf: deps.repoOf
    },
    caller.sandboxId,
    projectId
  );

  return json({ saved: verdict }, { status: verdict === Verdict.Busy ? HTTP_CONFLICT : HTTP_OK });
}

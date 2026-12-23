import { json } from '@sveltejs/kit';
import { Caller, machineCallerOf, type MachineAuth } from './machine-auth';
import { activity, type Deps } from './service';

export enum StopBecause {
  Idle = 'idle',
  Cap = 'cap'
}

export enum LeaseMode {
  Use = 'use',
  Peek = 'peek'
}

const HTTP_UNAUTHORIZED = 401;
const HTTP_BAD_REQUEST = 400;
const HTTP_GONE = 410;

type Ports = { auth: MachineAuth; deps: Deps };

const modeOf = async (request: Request): Promise<LeaseMode | null> => {
  const body = (await request.json().catch(() => null)) as { mode?: unknown } | null;

  return Object.values(LeaseMode).find((mode) => mode === body?.mode) ?? null;
};

export async function leaseHandler(request: Request, { auth, deps }: Ports): Promise<Response> {
  const caller = await machineCallerOf(request, auth);
  if (caller.kind !== Caller.Machine) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }

  const mode = await modeOf(request);
  if (!mode) {
    return json({ error: 'invalid_mode' }, { status: HTTP_BAD_REQUEST });
  }

  const row = (await deps.store.live()).find((entry) => entry.id === caller.sandboxId);
  if (!row) {
    return json({ error: 'not_running' }, { status: HTTP_GONE });
  }

  if (mode === LeaseMode.Use) {
    await activity(deps, { projectId: row.projectId, userId: caller.userId });
  }

  const after = await deps.store.byProject(row.projectId);
  const capMs = after?.capStopAtMs ?? null;
  const idleMs = after?.deadlineAtMs ?? null;
  if (capMs !== null) {
    return json({ stopsInMs: Math.max(0, capMs - deps.nowMs()), because: StopBecause.Cap });
  }

  return json({ stopsInMs: idleMs === null ? null : Math.max(0, idleMs - deps.nowMs()), because: StopBecause.Idle });
}

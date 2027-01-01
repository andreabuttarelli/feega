import { json } from '@sveltejs/kit';
import { savedViewOf } from '$lib/cloud/client/saved-view';
import { savingOf, type Saving } from '$lib/server/cloud-sandbox/autosave';
import { saveOrCopy } from '$lib/server/cloud-sandbox/backstop';
import { Few } from '$lib/server/cloud-sandbox/collect';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { Caller, machineCallerOf, type MachineAuth } from '$lib/server/cloud-sandbox/machine-auth';
import { savingOfHosted } from '$lib/server/cloud-sandbox/neighbours';
import { SaveOutcome } from '$lib/server/cloud-sandbox/save-out';
import { Pull, saveRow } from '$lib/server/cloud-sandbox/save-row';
import { savedSummaryOf, statusOf, type Deps } from '$lib/server/cloud-sandbox/service';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { markAsked } from '$lib/server/cloud-sandbox/write-check';
import { CloudAct, type CloudDone } from '../../../../inspect/src/cloud-work';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_GONE = 410;

const NO_COPY = 'There is no copy to download.';

type Ports = { auth: MachineAuth; deps: Deps };

type Run = (deps: Deps, target: Saving) => Promise<CloudDone | null>;

const saving =
  (pull: Pull): Run =>
  async (deps, target) => {
    const result = await saveRow(deps, target, pull);
    if (result.outcome === SaveOutcome.Saved) {
      return { ok: true, branch: result.branch, pullUrl: result.pullUrl, pullError: result.pullError };
    }

    return { ok: result.outcome === SaveOutcome.Nothing, message: result.message };
  };

const retrying =
  (few: Few): Run =>
  async (deps, target) => {
    await saveOrCopy(deps, target, few);

    return null;
  };

const asked: Run = async (deps, target) => {
  if (deps.saved) {
    await markAsked(deps.saved, { id: target.projectId, orgId: target.row.orgId }, null, deps.nowMs());
  }

  return null;
};

const copy: Run = async (deps, target) => {
  const saved = await deps.saved?.get(target.projectId);
  if (!saved?.copy || !deps.copies || !deps.saved) {
    return { ok: false, message: NO_COPY };
  }

  const url = await deps.copies.link(saved.copy.path);
  await deps.saved.put(target.projectId, { ...saved, copy: { ...saved.copy, downloadedAtMs: deps.nowMs() } });

  return { ok: true, url };
};

const RUNS: Record<CloudAct, Run> = {
  [CloudAct.Status]: async () => null,
  [CloudAct.Save]: saving(Pull.Skip),
  [CloudAct.Pull]: saving(Pull.Open),
  [CloudAct.Retry]: retrying(Few.Doubted),
  [CloudAct.Meant]: retrying(Few.Meant),
  [CloudAct.Asked]: asked,
  [CloudAct.Copy]: copy
};

const actOf = async (request: Request): Promise<CloudAct | null> => {
  const body = (await request.json().catch(() => null)) as { act?: unknown } | null;

  return Object.values(CloudAct).find((act) => act === body?.act) ?? null;
};

async function targetOf(deps: Deps, row: SandboxRow, projectId?: string): Promise<Saving | null> {
  if (!projectId || projectId === row.projectId) {
    return savingOf(row);
  }

  const proj = await deps.machineProjects?.find(row.id, projectId);
  if (!proj || proj.state === SandboxState.Deleted || proj.orgId !== row.orgId) {
    return null;
  }

  return savingOfHosted(deps, row, proj);
}

export async function workHandler(request: Request, { auth, deps }: Ports): Promise<Response> {
  const caller = await machineCallerOf(request, auth);
  if (caller.kind !== Caller.Machine) {
    return json({ error: 'invalid_token' }, { status: HTTP_UNAUTHORIZED });
  }

  const act = await actOf(request);
  if (!act) {
    return json({ error: 'invalid_act' }, { status: HTTP_BAD_REQUEST });
  }

  const row = (await deps.store.live()).find((entry) => entry.id === caller.sandboxId);
  if (!row) {
    return json({ error: 'not_running' }, { status: HTTP_GONE });
  }

  const target = await targetOf(deps, row, caller.projectId);
  if (!target) {
    return json({ error: 'not_running' }, { status: HTTP_GONE });
  }

  const done = await RUNS[act](deps, target);
  const { saved } = target.projectId === row.projectId ? await statusOf(deps, { projectId: row.projectId }) : { saved: await savedSummaryOf(deps, { ...row, projectId: target.projectId, repo: target.repo }) };

  return json({ project: target.projectId, bar: savedViewOf(saved, { nowMs: deps.nowMs(), member: true }), saved, done });
}

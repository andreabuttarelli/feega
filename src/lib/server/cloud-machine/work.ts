import { json } from '@sveltejs/kit';
import { savedViewOf } from '$lib/cloud/client/saved-view';
import { saveOrCopy } from '$lib/server/cloud-sandbox/backstop';
import { Few } from '$lib/server/cloud-sandbox/collect';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { Caller, machineCallerOf, type MachineAuth } from '$lib/server/cloud-sandbox/machine-auth';
import { SaveOutcome } from '$lib/server/cloud-sandbox/save-out';
import { Pull, saveRow } from '$lib/server/cloud-sandbox/save-row';
import { statusOf, type Deps } from '$lib/server/cloud-sandbox/service';
import { markAsked } from '$lib/server/cloud-sandbox/write-check';
import { CloudAct, type CloudDone } from '../../../../inspect/src/cloud-work';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_GONE = 410;

const NO_COPY = 'There is no copy to download.';

type Ports = { auth: MachineAuth; deps: Deps };

type Run = (deps: Deps, row: SandboxRow) => Promise<CloudDone | null>;

const saving =
  (pull: Pull): Run =>
  async (deps, row) => {
    const result = await saveRow(deps, row, pull);
    if (result.outcome === SaveOutcome.Saved) {
      return { ok: true, branch: result.branch, pullUrl: result.pullUrl, pullError: result.pullError };
    }

    return { ok: result.outcome === SaveOutcome.Nothing, message: result.message };
  };

const retrying =
  (few: Few): Run =>
  async (deps, row) => {
    await saveOrCopy(deps, row, few);

    return null;
  };

const asked: Run = async (deps, row) => {
  if (deps.saved) {
    await markAsked(deps.saved, { id: row.projectId, orgId: row.orgId }, null, deps.nowMs());
  }

  return null;
};

const copy: Run = async (deps, row) => {
  const saved = await deps.saved?.get(row.projectId);
  if (!saved?.copy || !deps.copies || !deps.saved) {
    return { ok: false, message: NO_COPY };
  }

  const url = await deps.copies.link(saved.copy.path);
  await deps.saved.put(row.projectId, { ...saved, copy: { ...saved.copy, downloadedAtMs: deps.nowMs() } });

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

  const done = await RUNS[act](deps, row);
  const { saved } = await statusOf(deps, { projectId: row.projectId });

  return json({ project: row.projectId, bar: savedViewOf(saved, { nowMs: deps.nowMs(), member: true }), saved, done });
}

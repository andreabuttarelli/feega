import { Urgency, type Verdict } from './autosave';
import { autosaveMachine, type AutosaveDeps } from './autosave-all';
import { savingOfHosted } from './neighbours';
import { SandboxState } from './states';

const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

export async function settle(deps: AutosaveDeps, sandboxId: string, projectId?: string): Promise<Verdict | null> {
  const row = (await deps.store.live()).find((one) => one.id === sandboxId && one.state === SandboxState.Running);
  if (!row) {
    return null;
  }
  if (!projectId) {
    return row.baseSha ? autosaveMachine(deps, row, Urgency.Now) : null;
  }

  const proj = await deps.machineProjects?.find(row.id, projectId);
  if (!proj?.baseSha || !SERVING.has(proj.state)) {
    return null;
  }

  return autosaveMachine(deps, await savingOfHosted(deps, row, proj), Urgency.Now);
}

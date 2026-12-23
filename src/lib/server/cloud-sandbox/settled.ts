import { Urgency, type Verdict } from './autosave';
import { autosaveMachine, type AutosaveDeps } from './autosave-all';
import { SandboxState } from './states';

export async function settle(deps: AutosaveDeps, sandboxId: string): Promise<Verdict | null> {
  const row = (await deps.store.live()).find((one) => one.id === sandboxId && one.state === SandboxState.Running && one.baseSha);

  return row ? autosaveMachine(deps, row, Urgency.Now) : null;
}

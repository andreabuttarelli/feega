export enum SwitchPhase {
  Idle = 'idle',
  Moving = 'moving',
  Failed = 'failed'
}

export type TreeSwitch = { phase: SwitchPhase; run: string | null; error: string | null };

export const IDLE: TreeSwitch = { phase: SwitchPhase.Idle, run: null, error: null };

export async function switching(post: (state: TreeSwitch) => unknown, run: string | null, work: () => Promise<unknown>): Promise<boolean> {
  post({ phase: SwitchPhase.Moving, run, error: null });

  try {
    await work();
  } catch (error) {
    post({ phase: SwitchPhase.Failed, run, error: error instanceof Error ? error.message : String(error) });

    return false;
  }

  post(IDLE);

  return true;
}

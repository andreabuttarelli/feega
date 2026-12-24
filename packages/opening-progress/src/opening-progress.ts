export enum StepId {
  Saving = 'saving',
  Waking = 'waking',
  Files = 'files',
  Installing = 'installing',
  Starting = 'starting',
  Ready = 'ready'
}

export enum StepState {
  Done = 'done',
  Active = 'active',
  Todo = 'todo'
}

export type Step = { id: StepId; state: StepState; startedAtMs: number | null; usualMs: number | null };

export type Memory = { fraction: number; movedAtMs: number; savedAtMs: number };

export type Progress = { fraction: number; percent: number | null; label: string; note: string | null; memory: Memory };

export type ProgressInput = { steps: Step[]; nowMs: number; memory: Memory | null };

const SECOND = 1000;

export const LABEL: Record<StepId, string> = {
  [StepId.Saving]: 'saving your last changes, then opening',
  [StepId.Waking]: 'waking it up',
  [StepId.Files]: 'getting your files',
  [StepId.Installing]: 'adding what it needs',
  [StepId.Starting]: 'starting your site',
  [StepId.Ready]: 'ready'
};

export const DEFAULT_MS: Record<StepId, number> = {
  [StepId.Saving]: 15 * SECOND,
  [StepId.Waking]: 4 * SECOND,
  [StepId.Files]: 6 * SECOND,
  [StepId.Installing]: 20 * SECOND,
  [StepId.Starting]: 8 * SECOND,
  [StepId.Ready]: 0
};

export const SLOW_NOTE = 'this one takes a little longer, still working';

const STEP_SHARE = 0.9;
const PACE = 0.6;
const SLOW_FACTOR = 2.5;
const NOT_READY_CEILING = 0.99;
const STALL_MS = 2 * SECOND;
const CREEP = 0.003;
const STALE_MS = 10 * 60 * SECOND;
const PERCENT = 100;

const weightOf = ({ id, usualMs }: Step): number => usualMs ?? DEFAULT_MS[id];

const elapsedOf = ({ startedAtMs }: Step, nowMs: number): number => (startedAtMs === null ? 0 : Math.max(0, nowMs - startedAtMs));

const rawOf = (working: Step[], nowMs: number): number => {
  const total = working.reduce((sum, step) => sum + weightOf(step), 0);

  return working.reduce((sum, step) => {
    const share = weightOf(step) / total;
    if (step.state === StepState.Done) {
      return sum + share;
    }

    return step.state === StepState.Active ? sum + share * STEP_SHARE * (1 - Math.exp(-elapsedOf(step, nowMs) / (weightOf(step) * PACE))) : sum;
  }, 0);
};

const fractionOf = (raw: number, usable: boolean, { memory, nowMs }: Pick<ProgressInput, 'memory' | 'nowMs'>): { fraction: number; movedAtMs: number } => {
  if (usable) {
    return { fraction: 1, movedAtMs: nowMs };
  }

  const before = memory?.fraction ?? 0;
  const candidate = Math.min(raw, NOT_READY_CEILING);
  if (candidate > before) {
    return { fraction: candidate, movedAtMs: nowMs };
  }

  const movedAtMs = memory?.movedAtMs ?? nowMs;

  return nowMs - movedAtMs >= STALL_MS ? { fraction: Math.min(NOT_READY_CEILING, before + CREEP), movedAtMs: nowMs } : { fraction: before, movedAtMs };
};

export function progressOf({ steps, nowMs, memory }: ProgressInput): Progress {
  const working = steps.filter((step) => step.id !== StepId.Ready);
  const usable = steps.some((step) => step.id === StepId.Ready && step.state === StepState.Done);
  const active = working.find((step) => step.state === StepState.Active) ?? working.find((step) => step.state === StepState.Todo) ?? null;
  const { fraction, movedAtMs } = fractionOf(rawOf(working, nowMs), usable, { memory, nowMs });
  const known = working.some((step) => step.usualMs !== null);
  const slow = active !== null && active.state === StepState.Active && elapsedOf(active, nowMs) > SLOW_FACTOR * weightOf(active);

  return {
    fraction,
    percent: known ? Math.floor(fraction * PERCENT) : null,
    label: usable ? LABEL[StepId.Ready] : LABEL[active?.id ?? StepId.Waking],
    note: slow && !usable ? SLOW_NOTE : null,
    memory: { fraction, movedAtMs, savedAtMs: nowMs }
  };
}

export const saveMemory = (memory: Memory): string => JSON.stringify(memory);

export function restoreMemory(raw: string | null, nowMs: number): Memory | null {
  try {
    const found = JSON.parse(raw ?? 'null') as Partial<Memory> | null;
    if (!found || typeof found.fraction !== 'number' || typeof found.savedAtMs !== 'number' || nowMs - found.savedAtMs > STALE_MS) {
      return null;
    }

    return { fraction: Math.min(found.fraction, NOT_READY_CEILING), movedAtMs: nowMs, savedAtMs: found.savedAtMs };
  } catch {
    return null;
  }
}

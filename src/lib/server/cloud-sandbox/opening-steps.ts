import { SandboxState } from './states';

export enum StepId {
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

export enum InstallPhase {
  None = 'none',
  Active = 'active',
  Done = 'done'
}

export type OpeningStep = { id: StepId; state: StepState; startedAtMs: number | null; usualMs: number | null };

export type Opening = { steps: OpeningStep[] };

export type Marks = Partial<Record<'begin' | 'first' | 'reopen' | 'host' | 'install' | 'installed' | 'site', number>>;

export type Facts = { hostUp: boolean; install: InstallPhase; siteSettled: boolean; marks: Marks };

export type Usual = { files: number | null; installing: number | null; starting: number | null };

const OPENING: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting, SandboxState.Running]);
const MARK_PREFIX = 'mark ';
const USUAL_PREFIX = 'usual ';
const NO_FACTS: Facts = { hostUp: false, install: InstallPhase.None, siteSettled: false, marks: {} };
const NO_USUAL: Usual = { files: null, installing: null, starting: null };
const INSTALL_OF: Record<string, InstallPhase> = { active: InstallPhase.Active, done: InstallPhase.Done };

type Reached = { waking: StepState; files: StepState; installing: StepState; starting: StepState; ready: StepState };

function reachedBy(state: SandboxState, facts: Facts): Reached {
  const done = StepState.Done;
  const todo = StepState.Todo;
  const active = StepState.Active;

  if (state === SandboxState.Creating) {
    return { waking: active, files: todo, installing: todo, starting: todo, ready: todo };
  }
  if (!facts.hostUp) {
    return { waking: done, files: active, installing: todo, starting: todo, ready: todo };
  }
  if (facts.install === InstallPhase.Active) {
    return { waking: done, files: done, installing: active, starting: todo, ready: todo };
  }
  if (!facts.siteSettled) {
    return { waking: done, files: done, installing: done, starting: active, ready: todo };
  }

  return { waking: done, files: done, installing: done, starting: done, ready: done };
}

export function openingOf({ state, facts, usual, startedAtMs }: { state: SandboxState; facts: Facts | null; usual: Usual; startedAtMs: number | null }): Opening | null {
  if (!OPENING.has(state)) {
    return null;
  }

  const known = facts ?? NO_FACTS;
  const reached = reachedBy(state, known);
  const began = startedAtMs;
  const startedAt: Record<StepId, number | null> = {
    [StepId.Waking]: began,
    [StepId.Files]: began,
    [StepId.Installing]: known.marks.install ?? null,
    [StepId.Starting]: known.marks.installed ?? known.marks.host ?? null,
    [StepId.Ready]: known.marks.site ?? null
  };
  const usualMs: Record<StepId, number | null> = {
    [StepId.Waking]: null,
    [StepId.Files]: usual.files,
    [StepId.Installing]: usual.installing,
    [StepId.Starting]: usual.starting,
    [StepId.Ready]: null
  };
  const shown = [StepId.Waking, StepId.Files, ...(known.install === InstallPhase.None ? [] : [StepId.Installing]), StepId.Starting, StepId.Ready];

  return { steps: shown.map((id) => ({ id, state: reached[id], startedAtMs: reached[id] === StepState.Todo ? null : startedAt[id], usualMs: usualMs[id] })) };
}

export function factsOf(output: string): Facts {
  const lines = output.split('\n').map((line) => line.trim());
  const valueOf = (key: string) => lines.find((line) => line.startsWith(`${key}=`))?.slice(key.length + 1);
  const marks: Marks = {};

  for (const line of lines.filter((one) => one.startsWith(MARK_PREFIX))) {
    const [name, at] = line.slice(MARK_PREFIX.length).split(' ');
    const ms = Number(at);
    if (Number.isFinite(ms) && ms > 0) {
      marks[name as keyof Marks] = ms;
    }
  }

  return { hostUp: valueOf('host') === '1', install: INSTALL_OF[valueOf('install') ?? ''] ?? InstallPhase.None, siteSettled: valueOf('site') === '1', marks };
}

const medianOf = (values: number[]): number | null => {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / 2)];
};

export function usualOf(output: string): Usual {
  const opens: Partial<Record<keyof Usual, unknown>>[] = [];

  for (const line of output.split('\n').filter((one) => one.startsWith(USUAL_PREFIX))) {
    try {
      opens.push(JSON.parse(line.slice(USUAL_PREFIX.length)));
    } catch {
      continue;
    }
  }

  const column = (key: keyof Usual) => opens.map((open) => open[key]).filter((value): value is number => typeof value === 'number');

  return { ...NO_USUAL, files: medianOf(column('files')), installing: medianOf(column('installing')), starting: medianOf(column('starting')) };
}

export type Timing = { event: 'cloud_open_timing'; projectId: string; kind: 'first' | 'reopen'; toShareMs: number; machineMs: Record<string, number> };

export function timingOf({ projectId, startedAtMs, nowMs, marks }: { projectId: string; startedAtMs: number; nowMs: number; marks: Marks }): Timing {
  const since = (at: number | undefined, from: number | undefined) => (at !== undefined && from !== undefined ? { ms: at - from } : null);
  const begin = marks.begin;
  const machine: [string, { ms: number } | null][] = [
    ['toHost', since(marks.host, begin)],
    ['install', since(marks.installed, marks.install)],
    ['toSite', since(marks.site, begin)]
  ];

  return { event: 'cloud_open_timing', projectId, kind: marks.first === undefined ? 'reopen' : 'first', toShareMs: nowMs - startedAtMs, machineMs: Object.fromEntries(machine.flatMap(([name, took]) => (took ? [[name, took.ms]] : []))) };
}

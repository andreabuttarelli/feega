import type { ConfigView } from './agent-session';

export enum ProbeState {
  Ready = 'ready',
  Starting = 'starting',
  SignedOut = 'signed out',
  Failed = 'failed'
}

export enum ProbeWhy {
  Background = 'background',
  Picked = 'picked',
  Again = 'again',
  SignedIn = 'signed-in',
  Focus = 'focus'
}

export type ProbeOutcome = { configs: ConfigView[] } | { signedOut: true } | { error: string } | { busy: true } | { skipped: true };

export type ProbeEntry = { state: ProbeState; configs: ConfigView[]; note?: string; ageMs?: number };

export type Ready = { at: number; configs: ConfigView[]; version?: string };

export type Failure = { at: number; count: number; state: ProbeState.SignedOut | ProbeState.Failed; note?: string; version?: string; retried?: true };

export type SavedProbes = { ready: Record<string, Ready>; failed: Record<string, Failure> };

export type ProbeDeps = {
  run: (id: string) => Promise<ProbeOutcome>;
  store: { load: () => SavedProbes; save: (saved: SavedProbes) => void };
  now: () => number;
  oneMs: number;
  abandonMs: number;
  parallel: number;
  version?: (id: string) => string | undefined;
};

type StoredState = ProbeState.Ready | ProbeState.SignedOut | ProbeState.Failed;

type State = StoredState | 'none';

type Rule = { kept: boolean; due: Record<ProbeWhy, boolean> };

const NO_ANSWER: Rule = { kept: false, due: { [ProbeWhy.Background]: true, [ProbeWhy.Picked]: true, [ProbeWhy.Again]: true, [ProbeWhy.SignedIn]: false, [ProbeWhy.Focus]: false } };

const RETRIED_ONCE: ReadonlySet<ProbeWhy> = new Set([ProbeWhy.SignedIn, ProbeWhy.Focus]);
const VERSION_CHECKS: ReadonlySet<ProbeWhy> = new Set([ProbeWhy.Background, ProbeWhy.SignedIn]);

const RULES: Record<State, Rule> = {
  none: NO_ANSWER,
  [ProbeState.Ready]: { kept: true, due: { [ProbeWhy.Background]: false, [ProbeWhy.Picked]: false, [ProbeWhy.Again]: true, [ProbeWhy.SignedIn]: false, [ProbeWhy.Focus]: false } },
  [ProbeState.SignedOut]: { kept: true, due: { [ProbeWhy.Background]: false, [ProbeWhy.Picked]: true, [ProbeWhy.Again]: true, [ProbeWhy.SignedIn]: true, [ProbeWhy.Focus]: true } },
  [ProbeState.Failed]: { kept: true, due: { [ProbeWhy.Background]: false, [ProbeWhy.Picked]: true, [ProbeWhy.Again]: true, [ProbeWhy.SignedIn]: true, [ProbeWhy.Focus]: false } }
};

const ABANDONED = 'did not start in time';

const STARTING: ProbeEntry = { state: ProbeState.Starting, configs: [] };

export function providerProbes(deps: ProbeDeps) {
  const loaded = deps.store.load();
  const ready: Record<string, Ready> = { ...loaded.ready };
  const failed: Record<string, Failure> = { ...loaded.failed };
  Object.keys(ready).forEach((id) => delete failed[id]);
  const inflight = new Map<string, Promise<void>>();
  const waiting: (() => void)[] = [];
  let running = 0;

  const persist = () => deps.store.save({ ready: { ...ready }, failed: { ...failed } });

  const slot = async (): Promise<void> => {
    if (running < deps.parallel) {
      running++;

      return;
    }
    await new Promise<void>((go) => waiting.push(go));
  };

  const release = () => {
    const next = waiting.shift();
    next ? next() : running--;
  };

  const stateOf = (id: string): State => (ready[id] ? ProbeState.Ready : (failed[id]?.state ?? 'none'));

  const versionOf = (id: string): string | undefined => deps.version?.(id);

  const changedVersion = (id: string, kept: { version?: string }): boolean => (versionOf(id) ?? '') !== (kept.version ?? '');

  const due = (id: string, why: ProbeWhy): boolean => {
    if (inflight.has(id)) {
      return false;
    }
    const kept = ready[id] ?? failed[id];
    if (!kept) {
      return RULES.none.due[why];
    }
    if (VERSION_CHECKS.has(why) && changedVersion(id, kept)) {
      return true;
    }
    if (RETRIED_ONCE.has(why) && failed[id]?.retried) {
      return false;
    }

    return RULES[stateOf(id)].due[why];
  };

  const keptState = (outcome: ProbeOutcome): StoredState | null => {
    if ('configs' in outcome) {
      return ProbeState.Ready;
    }
    if ('signedOut' in outcome) {
      return ProbeState.SignedOut;
    }
    if ('error' in outcome) {
      return ProbeState.Failed;
    }

    return null;
  };

  const record = (id: string, outcome: ProbeOutcome, why: ProbeWhy) => {
    const next = keptState(outcome);
    if (next === null || !RULES[next].kept) {
      return;
    }
    const version = versionOf(id);
    if (next === ProbeState.Ready && 'configs' in outcome) {
      ready[id] = { at: deps.now(), configs: outcome.configs, ...(version !== undefined && { version }) };
      delete failed[id];
      persist();

      return;
    }
    const count = (failed[id]?.count ?? 0) + 1;
    const retried = RETRIED_ONCE.has(why) ? ({ retried: true } as const) : {};
    const note = 'error' in outcome ? outcome.error : '';
    failed[id] = next === ProbeState.SignedOut ? { at: deps.now(), count, state: ProbeState.SignedOut, ...(version !== undefined && { version }), ...retried } : { at: deps.now(), count, state: ProbeState.Failed, note, ...(version !== undefined && { version }), ...retried };
    delete ready[id];
    persist();
  };

  const abandoned = (id: string): Promise<ProbeOutcome> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const gave = new Promise<ProbeOutcome>((done) => (timer = setTimeout(() => done({ error: ABANDONED }), deps.abandonMs)));

    return Promise.race([deps.run(id), gave]).finally(() => clearTimeout(timer));
  };

  const start = (id: string, why: ProbeWhy): Promise<void> => {
    const going = inflight.get(id);
    if (going) {
      return going;
    }
    const job = (async () => {
      await slot();
      try {
        record(id, await abandoned(id), why);
      } catch (error) {
        record(id, { error: error instanceof Error ? error.message : String(error) }, why);
      } finally {
        release();
        inflight.delete(id);
      }
    })();
    inflight.set(id, job);

    return job;
  };

  const peek = (id: string): ProbeEntry => {
    const known = ready[id];
    if (known) {
      return { state: ProbeState.Ready, configs: known.configs, ageMs: deps.now() - known.at };
    }
    const failure = failed[id];

    return failure ? { state: failure.state, configs: [], note: failure.note } : STARTING;
  };

  const refresh = (id: string, why: ProbeWhy) => void (due(id, why) && void start(id, why));

  return {
    known: (id: string): boolean => Boolean(ready[id] ?? failed[id]),
    hasReady: (id: string): boolean => Boolean(ready[id]),
    seed: (id: string, configs: ConfigView[]) => {
      const version = versionOf(id);
      const current = ready[id];
      if (current && !failed[id] && current.version === version && JSON.stringify(current.configs) === JSON.stringify(configs)) {
        return;
      }
      ready[id] = { at: deps.now(), configs, ...(version !== undefined && { version }) };
      delete failed[id];
      persist();
    },
    seedOld: (id: string, configs: ConfigView[], at: number) => {
      if (ready[id] || failed[id]) {
        return;
      }
      ready[id] = { at, configs };
      persist();
    },
    list: async (ids: string[], why: ProbeWhy = ProbeWhy.Background): Promise<Record<string, ProbeEntry>> => {
      ids.forEach((id) => refresh(id, why));

      return Object.fromEntries(ids.map((id) => [id, peek(id)] as const));
    },
    one: async (id: string, why: ProbeWhy = ProbeWhy.Picked): Promise<ProbeEntry> => {
      if (ready[id]) {
        refresh(id, why);

        return peek(id);
      }
      if (!due(id, why) && !inflight.has(id)) {
        return peek(id);
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([start(id, why), new Promise<void>((done) => (timer = setTimeout(done, deps.oneMs)))]);
      clearTimeout(timer);

      return peek(id);
    },
    warm: async (ids: string[], why: ProbeWhy = ProbeWhy.Background): Promise<void> => {
      for (const id of ids) {
        due(id, why) && (await start(id, why));
      }
    },
    signedIn: async (ids?: string[]): Promise<void> => {
      const wanted = ids ?? [...new Set([...Object.keys(ready), ...Object.keys(failed)])];
      await Promise.all(wanted.filter((id) => due(id, ProbeWhy.SignedIn)).map((id) => start(id, ProbeWhy.SignedIn)));
    }
  };
}

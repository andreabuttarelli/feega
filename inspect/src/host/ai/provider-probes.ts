import type { ConfigView } from './agent-session';

export enum ProbeState {
  Ready = 'ready',
  Starting = 'starting',
  SignedOut = 'signed out',
  Failed = 'failed'
}

export type ProbeOutcome = { configs: ConfigView[] } | { signedOut: true } | { error: string } | { busy: true };

export type ProbeEntry = { state: ProbeState; configs: ConfigView[]; note?: string; ageMs?: number };

type Ready = { at: number; configs: ConfigView[] };

type Failure = { at: number; count: number; state: ProbeState.SignedOut | ProbeState.Failed; note?: string };

export type SavedProbes = { ready: Record<string, Ready>; failed: Record<string, Failure> };

export type ProbeDeps = {
  run: (id: string) => Promise<ProbeOutcome>;
  store: { load: () => SavedProbes; save: (saved: SavedProbes) => void };
  now: () => number;
  oneMs: number;
  abandonMs: number;
  parallel: number;
  freshMs: number;
  pauseMs: number;
  pauseMaxMs: number;
};

const ABANDONED = 'did not start in time';

const STARTING: ProbeEntry = { state: ProbeState.Starting, configs: [] };

export function providerProbes(deps: ProbeDeps) {
  const loaded = deps.store.load();
  const ready: Record<string, Ready> = { ...loaded.ready };
  const failed: Record<string, Failure> = { ...loaded.failed };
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

  const pauseOf = (count: number): number => Math.min(deps.pauseMs * 2 ** (count - 1), deps.pauseMaxMs);

  const record = (id: string, outcome: ProbeOutcome) => {
    if ('busy' in outcome) {
      return;
    }
    if ('configs' in outcome) {
      ready[id] = { at: deps.now(), configs: outcome.configs };
      delete failed[id];
      persist();

      return;
    }
    const count = (failed[id]?.count ?? 0) + 1;
    failed[id] = 'signedOut' in outcome ? { at: deps.now(), count, state: ProbeState.SignedOut } : { at: deps.now(), count, state: ProbeState.Failed, note: outcome.error };
    persist();
  };

  const abandoned = (id: string): Promise<ProbeOutcome> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const gave = new Promise<ProbeOutcome>((done) => (timer = setTimeout(() => done({ error: ABANDONED }), deps.abandonMs)));

    return Promise.race([deps.run(id), gave]).finally(() => clearTimeout(timer));
  };

  const start = (id: string): Promise<void> => {
    const going = inflight.get(id);
    if (going) {
      return going;
    }
    const job = (async () => {
      await slot();
      try {
        record(id, await abandoned(id));
      } catch (error) {
        record(id, { error: error instanceof Error ? error.message : String(error) });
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

  const due = (id: string): boolean => {
    const failure = failed[id];
    if (inflight.has(id) || (failure && deps.now() - failure.at < pauseOf(failure.count))) {
      return false;
    }
    const known = ready[id];

    return known ? deps.now() - known.at >= deps.freshMs : true;
  };

  const refresh = (id: string) => void (due(id) && void start(id));

  return {
    seed: (id: string, configs: ConfigView[]) => {
      ready[id] = { at: deps.now(), configs };
      persist();
    },
    list: async (ids: string[]): Promise<Record<string, ProbeEntry>> => {
      ids.forEach(refresh);

      return Object.fromEntries(ids.map((id) => [id, peek(id)] as const));
    },
    one: async (id: string): Promise<ProbeEntry> => {
      if (ready[id]) {
        refresh(id);

        return peek(id);
      }
      if (!due(id) && !inflight.has(id)) {
        return peek(id);
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([start(id), new Promise<void>((done) => (timer = setTimeout(done, deps.oneMs)))]);
      clearTimeout(timer);

      return peek(id);
    },
    warm: async (ids: string[]): Promise<void> => {
      for (const id of ids) {
        due(id) && (await start(id));
      }
    }
  };
}

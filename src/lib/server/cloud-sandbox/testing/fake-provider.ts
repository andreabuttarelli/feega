import { NotRunning, RunState, type Command, type CreateSpec, type ProviderSession, type ProviderSnapshot, type ProviderView, type RunResult, type SandboxProvider } from '../provider';

type Box = { state: RunState; deadlineMs: number | null; tags: Record<string, string>; policy: unknown; sessionSeq: number; files: Map<string, string | Uint8Array>; stage: string | null; app: string | null; changes: number; createdAtMs: number; asleep: boolean };

type Shot = ProviderSnapshot & { sandbox: string | null };

export type FakeProvider = SandboxProvider & {
  boxes: Map<string, Box>;
  shots: Map<string, Shot>;
  addSnapshot: (id: string, sandbox: string | null, createdAtMs: number, sizeBytes?: number) => void;
  calls: { op: string; name: string; args?: unknown }[];
  sessionList: Map<string, ProviderSession[]>;
  clock: { nowMs: number };
  setStage: (name: string, stage: string) => void;
  setApp: (name: string, output: string) => void;
  kill: (name: string) => void;
  setChanges: (name: string, count: number) => void;
  failStart: () => void;
  failSleep: () => void;
  failAdopt: () => void;
  failResize: () => void;
  answer: (when: string, result: RunResult) => void;
  failCreate: () => void;
  emptyDisks: () => void;
  stillFetching: () => void;
  fetched: () => void;
};

const view = (name: string, box: Box): ProviderView => ({ name, state: box.state, sessionId: `sess_${name}_${box.sessionSeq}`, deadlineMs: box.deadlineMs, ...(box.asleep && { asleep: true }) });

export function fakeProvider(nowMs = 1_000_000): FakeProvider {
  const boxes = new Map<string, Box>();
  const calls: FakeProvider['calls'] = [];
  const sessionList = new Map<string, ProviderSession[]>();
  const created = new Map<string, number>();
  const clock = { nowMs };
  const shots = new Map<string, Shot>();

  let startFails = false;
  let sleepFails = false;
  let adoptFails = false;
  let resizeFails = false;
  const answers: { when: string; result: RunResult }[] = [];
  let createFails = false;
  let disksEmpty = false;
  let fetching = false;

  const log = (op: string, name: string, args?: unknown) => calls.push({ op, name, args });

  const running = (name: string): Box => {
    const box = boxes.get(name);
    if (!box || box.state !== RunState.Running) {
      throw new NotRunning(name, box?.state ?? RunState.Missing);
    }

    return box;
  };

  return {
    boxes,
    shots,
    addSnapshot: (id, sandbox, createdAtMs, sizeBytes = 1_000) => void shots.set(id, { id, sandbox, createdAtMs, sizeBytes, expiresAtMs: null }),
    calls,
    sessionList,
    clock,
    setStage: (name, stage) => void (boxes.get(name)!.stage = stage),
    setApp: (name, output) => void (boxes.get(name)!.app = output),
    kill: (name) => void (boxes.get(name)!.state = RunState.Stopped),
    setChanges: (name, count) => void (boxes.get(name)!.changes = count),
    failStart: () => void (startFails = true),
    failSleep: () => void (sleepFails = true),
    failAdopt: () => void (adoptFails = true),
    failResize: () => void (resizeFails = true),
    answer: (when, result) => void answers.push({ when, result }),
    failCreate: () => void (createFails = true),
    emptyDisks: () => void (disksEmpty = true),
    stillFetching: () => void (fetching = true),
    fetched: () => void (fetching = false),

    async view(name) {
      log('view', name);
      const box = boxes.get(name);

      return box ? view(name, box) : { name, state: RunState.Missing, sessionId: null, deadlineMs: null };
    },

    async create(spec: CreateSpec) {
      log('create', spec.name, spec);
      if (createFails) {
        throw new Error('instance limit reached');
      }
      if (boxes.has(spec.name)) {
        throw new Error(`A sandbox with the name '${spec.name}' already exists`);
      }
      const sessionSeq = (created.get(spec.name) ?? 0) + 1;
      created.set(spec.name, sessionSeq);
      const box: Box = { state: RunState.Running, deadlineMs: clock.nowMs + spec.timeoutMs, tags: spec.tags, policy: spec.networkPolicy, sessionSeq, files: new Map(), stage: null, app: null, changes: 0, createdAtMs: clock.nowMs, asleep: false };
      boxes.set(spec.name, box);

      return view(spec.name, box);
    },

    async adopt(from: string, spec: CreateSpec) {
      log('adopt', from, spec);
      if (adoptFails) {
        throw new Error('adopt failed');
      }
      const box = boxes.get(from);
      if (!box) {
        throw new NotRunning(from, RunState.Missing);
      }
      boxes.delete(from);
      box.tags = spec.tags;
      box.policy = spec.networkPolicy;
      box.deadlineMs = clock.nowMs + spec.timeoutMs;
      box.state = RunState.Running;
      box.asleep = false;
      boxes.set(spec.name, box);

      return view(spec.name, box);
    },

    async resize(name, size) {
      running(name);
      log('resize', name, size);
      if (resizeFails) {
        throw new Error('resize failed');
      }
    },

    async stop(name) {
      log('stop', name);
      const box = boxes.get(name);
      if (box?.state === RunState.Running) {
        box.state = RunState.Stopped;
        box.asleep = false;
      }
    },

    async sleep(name) {
      log('sleep', name);
      if (sleepFails) {
        throw new Error('sleep failed');
      }
      const box = boxes.get(name);
      if (box?.state === RunState.Running) {
        box.state = RunState.Stopped;
        box.asleep = true;
      }
    },

    async start(name) {
      log('start', name);
      const box = boxes.get(name);
      if (!box || startFails) {
        throw new NotRunning(name, box?.state ?? RunState.Missing);
      }
      box.state = RunState.Running;
      box.asleep = false;

      return view(name, box);
    },

    async remove(name) {
      log('remove', name);
      boxes.delete(name);
      [...shots.values()].filter((shot) => shot.sandbox === name).forEach((shot) => shots.delete(shot.id));
    },

    async removeSpare(name) {
      log('removeSpare', name);
      const box = boxes.get(name);
      if (!box || !name.startsWith('spare-') || box.tags.app !== 'feega-spare') {
        return;
      }
      boxes.delete(name);
    },

    async snapshots() {
      log('snapshots', '');

      return [...shots.values()];
    },

    async dropSnapshot(id) {
      log('dropSnapshot', id);
      shots.delete(id);
    },

    async extend(name, ms) {
      const box = running(name);
      log('extend', name, ms);
      box.deadlineMs = (box.deadlineMs ?? clock.nowMs) + ms;

      return view(name, box);
    },

    async retarget(name, policy) {
      log('retarget', name, policy);
      boxes.get(name)!.policy = policy;
    },

    async run(name, command: Command): Promise<RunResult> {
      const box = running(name);
      log('run', name, command);
      const script = command.args?.join(' ') ?? '';
      if (script.includes('cat /vercel/.feega-rebuild-of')) {
        return { exitCode: 0, stdout: String(box.files.get('/vercel/.feega-rebuild-of') ?? ''), stderr: '' };
      }
      if (script.includes('rm -f /vercel/.feega-rebuild-of')) {
        box.files.delete('/vercel/.feega-rebuild-of');

        return { exitCode: 0, stdout: '', stderr: '' };
      }
      if (script.includes('/vercel/.feega-relaunched')) {
        const marked = box.files.has('/vercel/.feega-relaunched');
        box.files.set('/vercel/.feega-relaunched', '');

        return { exitCode: 0, stdout: marked ? 'marked' : 'fresh', stderr: '' };
      }
      if (script.includes('feega-reopen-files:')) {
        const override = answers.find((one) => script.includes(one.when));
        if (override) {
          return override.result;
        }
        if (fetching || box.stage === 'installing') {
          return { exitCode: 0, stdout: 'feega-reopen-files:none\n', stderr: '' };
        }
        box.stage = null;
        const missingHost = /\[ -f (\/vercel\/[A-Za-z0-9._-]+\.tgz) \] \|\| exit (\d+)/.exec(script);
        const host = missingHost && !box.files.has(missingHost[1]) ? 'missing' : 'ok';

        return { exitCode: 0, stdout: `feega-reopen-files:ok\nfeega-reopen-host:${host}\n`, stderr: '' };
      }
      if (script.includes('rm -f /vercel/.feega-stage')) {
        box.stage = null;
      }
      if ((fetching || box.stage === 'installing') && script.includes('/vercel/.feega-files')) {
        return { exitCode: 0, stdout: script.includes('-newer') ? '0' : 'none', stderr: '' };
      }
      const answered = answers.find((one) => script.includes(one.when));
      if (answered) {
        return answered.result;
      }
      if (disksEmpty && script.includes('rev-parse --is-inside-work-tree')) {
        return { exitCode: 1, stdout: '', stderr: '' };
      }
      const needed = /\[ -f (\/vercel\/[A-Za-z0-9._-]+\.tgz) \] \|\| exit (\d+)/.exec(script);
      if (needed && !box.files.has(needed[1])) {
        return { exitCode: Number(needed[2]), stdout: '', stderr: '' };
      }
      const stdout = script.includes('-newer') ? String(box.changes) : script.endsWith('app_state') && !script.includes('.feega-stage') ? box.app : script.includes('.feega-stage') || script.includes('feega.pid') ? box.stage : script.includes('app_state') ? box.app : null;

      return { exitCode: 0, stdout: stdout ?? '', stderr: '' };
    },

    async write(name, path, content) {
      const box = running(name);
      log('write', name, path);
      box.files.set(path, content);
    },

    async snapshotBytes(name) {
      log('snapshotBytes', name);

      return 1_000;
    },

    async sessions(name) {
      log('sessions', name);

      return sessionList.get(name) ?? [];
    },

    async all() {
      log('all', '');

      return [...boxes].map(([name, box]) => ({ name, tags: box.tags, createdAtMs: box.createdAtMs }));
    },

    async tagged(tags) {
      log('tagged', JSON.stringify(tags));

      return [...boxes].filter(([, box]) => Object.entries(tags).every(([key, value]) => box.tags[key] === value)).map(([name]) => name);
    }
  };
}

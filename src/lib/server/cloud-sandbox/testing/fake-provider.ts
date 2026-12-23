import { NotRunning, RunState, type Command, type CreateSpec, type ProviderSession, type ProviderSnapshot, type ProviderView, type RunResult, type SandboxProvider } from '../provider';

type Box = { state: RunState; deadlineMs: number | null; tags: Record<string, string>; policy: unknown; sessionSeq: number; files: Map<string, string | Uint8Array>; stage: string | null; app: string | null; changes: number; createdAtMs: number; asleepSinceMs: number | null };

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
  answer: (when: string, result: RunResult) => void;
};

const view = (name: string, box: Box): ProviderView => ({ name, state: box.state, sessionId: `sess_${name}_${box.sessionSeq}`, deadlineMs: box.deadlineMs, ...(box.asleepSinceMs !== null && { asleepSinceMs: box.asleepSinceMs }) });

export function fakeProvider(nowMs = 1_000_000): FakeProvider {
  const boxes = new Map<string, Box>();
  const calls: FakeProvider['calls'] = [];
  const sessionList = new Map<string, ProviderSession[]>();
  const created = new Map<string, number>();
  const clock = { nowMs };
  const shots = new Map<string, Shot>();

  let startFails = false;
  const answers: { when: string; result: RunResult }[] = [];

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
    answer: (when, result) => void answers.push({ when, result }),

    async view(name) {
      log('view', name);
      const box = boxes.get(name);

      return box ? view(name, box) : { name, state: RunState.Missing, sessionId: null, deadlineMs: null };
    },

    async create(spec: CreateSpec) {
      log('create', spec.name, spec);
      if (boxes.has(spec.name)) {
        throw new Error(`A sandbox with the name '${spec.name}' already exists`);
      }
      const sessionSeq = (created.get(spec.name) ?? 0) + 1;
      created.set(spec.name, sessionSeq);
      const box: Box = { state: RunState.Running, deadlineMs: clock.nowMs + spec.timeoutMs, tags: spec.tags, policy: spec.networkPolicy, sessionSeq, files: new Map(), stage: null, app: null, changes: 0, createdAtMs: clock.nowMs, asleepSinceMs: null };
      boxes.set(spec.name, box);

      return view(spec.name, box);
    },

    async stop(name) {
      log('stop', name);
      const box = boxes.get(name);
      if (box?.state === RunState.Running) {
        box.state = RunState.Stopped;
      }
    },

    async sleep(name) {
      log('sleep', name);
      const box = boxes.get(name);
      if (box?.state === RunState.Running) {
        box.state = RunState.Stopped;
        box.asleepSinceMs = clock.nowMs;
      }
    },

    async stopSleeper(name) {
      log('stopSleeper', name);
      const box = boxes.get(name);
      if (box) {
        box.asleepSinceMs = null;
      }
    },

    async start(name) {
      log('start', name);
      const box = boxes.get(name);
      if (!box || startFails) {
        throw new NotRunning(name, box?.state ?? RunState.Missing);
      }
      box.state = RunState.Running;
      box.asleepSinceMs = null;

      return view(name, box);
    },

    async remove(name) {
      log('remove', name);
      boxes.delete(name);
      [...shots.values()].filter((shot) => shot.sandbox === name).forEach((shot) => shots.delete(shot.id));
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
      if (script.includes('rm -f /vercel/.feega-stage')) {
        box.stage = null;
      }
      const answered = answers.find((one) => script.includes(one.when));
      if (answered) {
        return answered.result;
      }
      const needed = /\[ -f (\/vercel\/[A-Za-z0-9._-]+\.tgz) \] \|\| exit (\d+)/.exec(script);
      if (needed && !box.files.has(needed[1])) {
        return { exitCode: Number(needed[2]), stdout: '', stderr: '' };
      }
      const stdout = script.includes('-newer') ? String(box.changes) : script.includes('.feega-stage') || script.includes('feega.pid') ? box.stage : script.includes('app_state') ? box.app : null;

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

import { AGENT37_BASE_TEMPLATE, AGENT37_DISK_GB, AGENT37_IDLE_SECONDS, BYTES_PER_GB } from './limits';
import { MachineSize, SHAPE_OF } from '$lib/machine-rates';
import { NoRoom, NotRunning, RunState, type Command, type CreateSpec, type NetworkPolicy, type ProviderSandbox, type ProviderSession, type ProviderView, type RunResult, type SandboxProvider } from './provider';

export type Reply = { status: number; json: () => Promise<unknown> };

export type Http = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<Reply>;

export enum Agent37Region {
  Us = 'us',
  Eu = 'eu',
  India = 'ap-south'
}

type Config = { http: Http; key: string; region: Agent37Region; nowMs: () => number; template?: string };

type Instance = { id: string; status: string; name: string | null; metadata: Record<string, string> | null; created: number; resources: { cpu: number; memory: number; disk: number }; slept_at?: number };

type Event = { type: string; at: number };

enum Plane {
  Api = 'api',
  Machine = 'machine'
}

const INSTANCE_LIMIT = 'instance_limit_reached';

export class Agent37Error extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(`agent37 ${status} ${code}: ${message}`);
  }
}

const SERVER_ERROR = 500;

export const wasRefused = (error: unknown): boolean => error instanceof NoRoom || (error instanceof Agent37Error && error.status < SERVER_ERROR);

export class CannotBroker extends Error {
  constructor() {
    super('agent37 cannot inject a header into a request: the policy carries a credential, so it is refused');
  }
}

export class Unsupported extends Error {}

const BASE: Record<Plane, string> = { [Plane.Api]: 'https://api.agent37.com/v1', [Plane.Machine]: 'https://sandbox.agent37.app/v1' };

const AUTH: Record<Plane, (key: string) => Record<string, string>> = {
  [Plane.Api]: (key) => ({ Authorization: `Bearer ${key}` }),
  [Plane.Machine]: (key) => ({ 'X-Agent37-Key': key })
};

const NOT_FOUND = 404;
const FAILED_REQUEST = 400;
const SECOND_MS = 1000;
const WAKE_ATTEMPTS = 30;
const WAKE_RETRY_MS = 1000;
const BUSY = 'try_again';
const BILLED_MINUTE_MS = 60 * SECOND_MS;
const DEADLINE_KEY = 'feega_deadline_ms';
const CLAIMED_KEY = 'feega_claimed_ms';
const SPARE_PREFIX = 'spare-';
const SPARE_TAG = 'feega-spare';
const INTERNAL_KEYS: ReadonlySet<string> = new Set([DEADLINE_KEY, CLAIMED_KEY]);
const WRITE_CHUNK_BYTES = 60_000;
const RUNNING_TTL_MS = 5_000;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PLATFORM_ENV: Record<string, string> = { AGENT37_MANAGED_TOKEN: '' };

const STATE_OF: Record<string, RunState> = {
  provisioning: RunState.Pending,
  running: RunState.Running,
  starting: RunState.Pending,
  restarting: RunState.Pending,
  updating: RunState.Pending,
  waking: RunState.Pending,
  stopping: RunState.Stopping,
  deleting: RunState.Stopping,
  stopped: RunState.Stopped,
  sleeping: RunState.Stopped,
  failed: RunState.Failed,
  deleted: RunState.Missing
};

const STOPPABLE: ReadonlySet<string> = new Set(['running', 'starting']);

const STARTABLE: ReadonlySet<string> = new Set(['stopped', 'sleeping']);

const START_EVENTS: ReadonlySet<string> = new Set(['instance.started', 'instance.woke']);

const ENDED: ReadonlySet<RunState> = new Set([RunState.Stopped, RunState.Failed]);

const quoted = (text: string): string => `'${text.replaceAll("'", "'\\''")}'`;

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

const stateOf = (box: Instance): RunState => STATE_OF[box.status] ?? RunState.Failed;

const deadlineOf = (box: Instance): number | null => {
  const value = Number(box.metadata?.[DEADLINE_KEY]);

  return Number.isFinite(value) && value > 0 ? value : null;
};

const claimedOf = (box: Instance): number | null => {
  const value = Number(box.metadata?.[CLAIMED_KEY]);

  return Number.isFinite(value) && value > 0 ? value : null;
};

const viewOf = (box: Instance): ProviderView => ({ name: box.name ?? box.id, state: stateOf(box), sessionId: box.id, deadlineMs: deadlineOf(box), ...(box.status === 'sleeping' && { asleep: true }) });

const publicTags = (box: Instance): Record<string, string> => Object.fromEntries(Object.entries(box.metadata ?? {}).filter(([key]) => !INTERNAL_KEYS.has(key)));

export function networkOf(policy: NetworkPolicy): 'deny-all' | 'allow-all' {
  if (policy === 'deny-all') {
    return 'deny-all';
  }

  const brokers = Object.values(policy.allow).some((rules) => rules.some((rule) => rule.transform.length > 0));
  if (brokers) {
    throw new CannotBroker();
  }

  return 'allow-all';
}

export function commandLine({ cmd, args = [], env = {}, cwd }: Command): string {
  const names = Object.keys(env);
  const bad = names.find((name) => !ENV_NAME.test(name));
  if (bad) {
    throw new Unsupported(`environment name ${bad} is not a shell identifier`);
  }

  const assignments = names.map((name) => `${name}=${quoted(env[name])}`);
  const program = [...(names.length ? ['env', ...assignments] : []), cmd, ...args.map(quoted)].join(' ');

  return `${cwd ? `cd ${quoted(cwd)} && ` : ''}exec ${program}`;
}

type Span = { startedAtMs: number | null; stoppedAtMs: number | null; durationMs: number; openedAtMs: number | null };

function intervalsOf(events: Event[], floorMs = 0): Span {
  let openedAt: number | null = null;
  let first: number | null = null;
  let lastClosed: number | null = null;
  let total = 0;

  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    if (START_EVENTS.has(event.type) && openedAt === null) {
      openedAt = event.at * SECOND_MS;
      continue;
    }
    if (!START_EVENTS.has(event.type) && openedAt !== null) {
      const closedAt = event.at * SECOND_MS;
      if (closedAt > floorMs) {
        const start = Math.max(openedAt, floorMs);
        first ??= start;
        lastClosed = closedAt;
        total += closedAt - start;
      }
      openedAt = null;
    }
  }

  if (openedAt !== null) {
    openedAt = Math.max(openedAt, floorMs);
    first ??= openedAt;
  }

  return { startedAtMs: first, stoppedAtMs: openedAt === null ? lastClosed : null, durationMs: total, openedAtMs: openedAt };
}

const billedEnd = (openedAtMs: number, observedMs: number): number => openedAtMs + Math.max(1, Math.ceil((observedMs - openedAtMs) / BILLED_MINUTE_MS)) * BILLED_MINUTE_MS;

const observedStopOf = (box: Instance, nowMs: number): number => (box.status === 'sleeping' && box.slept_at ? Math.min(nowMs, box.slept_at * SECOND_MS) : nowMs);

function closedByState(span: Span, box: Instance, startMs: number, nowMs: number): Span {
  if (!ENDED.has(stateOf(box))) {
    return span;
  }

  const opened = span.openedAtMs ?? (span.startedAtMs === null ? startMs : null);
  if (opened === null) {
    return span;
  }

  const end = billedEnd(opened, Math.max(opened, observedStopOf(box, nowMs)));

  return { startedAtMs: span.startedAtMs ?? opened, stoppedAtMs: end, durationMs: span.durationMs + (end - opened), openedAtMs: null };
}

const creationKeyOf = ({ name, size = MachineSize.TwoCpuFourGb }: CreateSpec): string => (size === MachineSize.TwoCpuFourGb ? name : `${name}-${size}`);

export function agent37Provider({ http, key, region, nowMs, template = AGENT37_BASE_TEMPLATE }: Config): SandboxProvider {
  const ids = new Map<string, string>();
  const confirmed = new Map<string, { id: string; untilMs: number }>();

  const markRunning = (name: string, id: string): void => {
    confirmed.set(name, { id, untilMs: nowMs() + RUNNING_TTL_MS });
  };

  const forgetRunning = (name: string): void => {
    confirmed.delete(name);
  };

  const confirmedId = (name: string): string | null => {
    const entry = confirmed.get(name);
    if (!entry) {
      return null;
    }
    if (nowMs() >= entry.untilMs) {
      confirmed.delete(name);

      return null;
    }

    return entry.id;
  };

  const call = async <T>(plane: Plane, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> => {
    const reply = await http(`${BASE[plane]}${path}`, {
      method,
      headers: { ...AUTH[plane](key), 'Content-Type': 'application/json', ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) })
    });
    const payload = (await reply.json().catch(() => null)) as { error?: string | { code?: string; message?: string } } | null;
    if (reply.status < FAILED_REQUEST) {
      return payload as T;
    }

    const error = payload?.error;
    const code = typeof error === 'string' ? error : (error?.code ?? 'unknown');
    const message = typeof error === 'string' ? error : (error?.message ?? '');
    throw code === INSTANCE_LIMIT ? new NoRoom() : new Agent37Error(reply.status, code, message);
  };

  const missing = (error: unknown) => error instanceof Agent37Error && error.status === NOT_FOUND;

  const listAll = async (): Promise<Instance[]> => (await call<{ data: Instance[] }>(Plane.Api, 'GET', '/instances')).data.filter((box) => box.status !== 'deleted');

  const find = async (name: string): Promise<Instance | null> => {
    const known = ids.get(name);
    if (known) {
      try {
        return await call<Instance>(Plane.Api, 'GET', `/instances/${known}`);
      } catch (error) {
        if (!missing(error)) {
          throw error;
        }
        ids.delete(name);
      }
    }

    const box = (await listAll()).find((one) => one.name === name) ?? null;
    if (box) {
      ids.set(name, box.id);
    }

    return box;
  };

  const wake = async (id: string): Promise<void> => {
    for (let attempt = 1; ; attempt++) {
      try {
        await call(Plane.Api, 'POST', `/instances/${id}/start`);

        return;
      } catch (error) {
        if (!(error instanceof Agent37Error && error.code === BUSY) || attempt === WAKE_ATTEMPTS) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS));
      }
    }
  };

  const running = async (name: string): Promise<Instance> => {
    const box = await find(name);
    const state = box ? stateOf(box) : RunState.Missing;
    if (!box || state !== RunState.Running) {
      forgetRunning(name);
      throw new NotRunning(name, state);
    }
    markRunning(name, box.id);

    return box;
  };

  const runningId = async (name: string): Promise<string> => {
    const id = confirmedId(name);
    if (id) {
      return id;
    }

    return (await running(name)).id;
  };

  const exec = async (name: string, id: string, body: Record<string, unknown>) => {
    try {
      return await call<{ exit_code?: number; stdout?: string; stderr?: string; pid?: number }>(Plane.Machine, 'POST', `/instances/${id}/exec`, body);
    } catch (error) {
      if (confirmedId(name)) {
        await running(name);
      }
      forgetRunning(name);
      throw error;
    }
  };

  const patchMetadata = (box: Instance, extra: Record<string, string>, more: Record<string, unknown> = {}) => call<Instance>(Plane.Api, 'PATCH', `/instances/${box.id}`, { metadata: { ...box.metadata, ...extra }, ...more });

  return {
    async view(name) {
      const box = await find(name);
      if (box && stateOf(box) === RunState.Running) {
        markRunning(name, box.id);
      } else {
        forgetRunning(name);
      }

      return box ? { ...viewOf(box), name } : { name, state: RunState.Missing, sessionId: null, deadlineMs: null };
    },

    async create(spec: CreateSpec) {
      const deadline = nowMs() + spec.timeoutMs;
      const body = {
        type: 'vm',
        resources: { ...SHAPE_OF[spec.size ?? MachineSize.TwoCpuFourGb], disk: AGENT37_DISK_GB },
        region,
        name: spec.name,
        env: PLATFORM_ENV,
        metadata: { ...spec.tags, [DEADLINE_KEY]: String(deadline) },
        network: networkOf(spec.networkPolicy),
        auto_sleep: true,
        auto_wake: false,
        idle_timeout_seconds: AGENT37_IDLE_SECONDS
      };
      const box = await call<Instance>(Plane.Api, 'POST', '/instances', { ...body, template }, { 'Idempotency-Key': creationKeyOf(spec) });
      ids.set(spec.name, box.id);
      if (stateOf(box) === RunState.Running) {
        markRunning(spec.name, box.id);
      } else {
        forgetRunning(spec.name);
      }

      return { ...viewOf(box), name: spec.name, deadlineMs: deadline };
    },

    async adopt(from: string, spec: CreateSpec) {
      forgetRunning(from);
      forgetRunning(spec.name);
      const box = await find(from);
      if (!box || box.metadata?.app !== SPARE_TAG) {
        throw new NotRunning(from, RunState.Missing);
      }

      const now = nowMs();
      const deadline = now + spec.timeoutMs;

      try {
        const patched = await call<Instance>(Plane.Api, 'PATCH', `/instances/${box.id}`, {
          name: spec.name,
          metadata: { ...spec.tags, [DEADLINE_KEY]: String(deadline), [CLAIMED_KEY]: String(now) },
          network: networkOf(spec.networkPolicy),
          auto_wake: false,
          auto_sleep: true,
          idle_timeout_seconds: AGENT37_IDLE_SECONDS
        });
        ids.delete(from);
        ids.set(spec.name, box.id);
        await wake(box.id);
        const fresh = (await find(spec.name)) ?? patched;

        return { ...viewOf(fresh), name: spec.name, deadlineMs: deadline };
      } catch (error) {
        ids.delete(from);
        ids.delete(spec.name);
        await call(Plane.Api, 'DELETE', `/instances/${box.id}`).catch(() => undefined);
        throw error;
      }
    },

    async resize(name, size) {
      const { id, resources } = await running(name);
      const { cpu, memory } = SHAPE_OF[size];
      if (resources.cpu === cpu && resources.memory === memory) {
        return;
      }

      forgetRunning(name);
      await call(Plane.Api, 'POST', `/instances/${id}/resize`, { cpu, memory });
    },

    async stop(name) {
      forgetRunning(name);
      const box = await find(name);
      if (!box || !STOPPABLE.has(box.status)) {
        return;
      }

      await call(Plane.Api, 'POST', `/instances/${box.id}/stop`);
    },

    async sleep(name) {
      forgetRunning(name);
      const box = await find(name);
      if (box?.status !== 'running') {
        return;
      }

      await call(Plane.Api, 'PATCH', `/instances/${box.id}`, { auto_wake: false });
      await call(Plane.Api, 'POST', `/instances/${box.id}/sleep`);
    },

    async start(name) {
      forgetRunning(name);
      const box = await find(name);
      if (!box) {
        throw new NotRunning(name, RunState.Missing);
      }
      if (STARTABLE.has(box.status)) {
        await wake(box.id);
      }

      const next = (await find(name)) ?? box;
      if (stateOf(next) === RunState.Running) {
        markRunning(name, next.id);
      }

      return { ...viewOf(next), name };
    },

    async remove(name) {
      forgetRunning(name);
      const box = await find(name);
      if (!box) {
        return;
      }

      try {
        await call(Plane.Api, 'DELETE', `/instances/${box.id}`);
      } catch (error) {
        if (!missing(error)) {
          throw error;
        }
      }
      ids.delete(name);
    },

    async removeSpare(name) {
      const listed = (await listAll()).find((one) => one.name === name);
      if (!listed) {
        return;
      }

      let current: Instance;
      try {
        current = await call<Instance>(Plane.Api, 'GET', `/instances/${listed.id}`);
      } catch (error) {
        if (missing(error)) {
          return;
        }
        throw error;
      }

      if (!current.name?.startsWith(SPARE_PREFIX) || current.metadata?.app !== SPARE_TAG) {
        return;
      }

      try {
        await call(Plane.Api, 'DELETE', `/instances/${current.id}`);
      } catch (error) {
        if (!missing(error)) {
          throw error;
        }
      }
      ids.delete(name);
    },

    async extend(name, ms) {
      const box = await running(name);
      const deadline = Math.max(deadlineOf(box) ?? 0, nowMs()) + ms;

      await patchMetadata(box, { [DEADLINE_KEY]: String(deadline) }, { idle_timeout_seconds: AGENT37_IDLE_SECONDS });
      await exec(name, box.id, { command: 'true' });

      return { name, state: RunState.Running, sessionId: box.id, deadlineMs: deadline };
    },

    async retarget(name, policy) {
      const box = await find(name);
      if (!box) {
        throw new NotRunning(name, RunState.Missing);
      }

      await call(Plane.Api, 'PATCH', `/instances/${box.id}`, { network: networkOf(policy) });
    },

    async run(name, command): Promise<RunResult> {
      const id = await runningId(name);
      const done = await exec(name, id, { command: commandLine(command), background: command.detached === true });
      if (command.detached) {
        return { exitCode: null, stdout: '', stderr: '' };
      }

      return { exitCode: done.exit_code ?? null, stdout: done.stdout ?? '', stderr: done.stderr ?? '' };
    },

    async write(name, path, content) {
      const id = await runningId(name);
      const bytes = Buffer.from(typeof content === 'string' ? new TextEncoder().encode(content) : content);
      const target = quoted(path);
      const total = Math.max(1, Math.ceil(bytes.length / WRITE_CHUNK_BYTES));

      for (let index = 0; index < total; index++) {
        const chunk = bytes.subarray(index * WRITE_CHUNK_BYTES, (index + 1) * WRITE_CHUNK_BYTES).toString('base64');
        const redirect = index === 0 ? '>' : '>>';
        const prepare = index === 0 ? `mkdir -p "$(dirname ${target})" && ` : '';
        const done = await exec(name, id, { command: `${prepare}printf %s ${quoted(chunk)} | base64 -d ${redirect} ${target}` });
        if (done.exit_code !== 0) {
          throw new Agent37Error(FAILED_REQUEST, 'write_failed', `chunk ${index + 1} of ${total} exited ${done.exit_code}: ${done.stderr ?? ''}`);
        }
      }
    },

    async snapshotBytes(name) {
      const box = await find(name);

      return box ? box.resources.disk * BYTES_PER_GB : 0;
    },

    async sessions(name): Promise<ProviderSession[]> {
      const box = await find(name);
      if (!box) {
        return [];
      }

      const createdMs = box.created * SECOND_MS;
      const claimedMs = claimedOf(box);
      const startMs = Math.max(createdMs, claimedMs ?? 0);
      const query = `from=${dayOf(createdMs)}&to=${dayOf(nowMs())}`;
      const { events } = await call<{ events: Event[] }>(Plane.Api, 'GET', `/instances/${box.id}/events?${query}`);
      const span = closedByState(intervalsOf(events, claimedMs ?? 0), box, startMs, nowMs());

      return [{ id: box.id, startedAtMs: span.startedAtMs ?? startMs, stoppedAtMs: span.stoppedAtMs, durationMs: span.stoppedAtMs === null ? null : span.durationMs, activeCpuMs: null, ingressBytes: null, egressBytes: null, stopReason: null }];
    },

    async snapshots() {
      return [];
    },

    async dropSnapshot() {
      throw new Unsupported('agent37 keeps no snapshots to drop');
    },

    async tagged(tags) {
      return (await listAll()).filter((box) => box.name && Object.entries(tags).every(([key, value]) => box.metadata?.[key] === value)).map((box) => box.name as string);
    },

    async all(): Promise<ProviderSandbox[]> {
      return (await listAll()).filter((box) => box.name).map((box) => ({ name: box.name as string, tags: publicTags(box), createdAtMs: box.created * SECOND_MS }));
    }
  };
}

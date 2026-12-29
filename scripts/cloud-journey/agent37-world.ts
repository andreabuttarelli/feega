import { JOURNEY_ENV, fromAgent37, idempotencyOf, isJourneyBox, towardsAgent37, type Listed } from './namespace';
import { forward, type Call, type Handler } from './world';

export const MAX_LIVE_MACHINES = 2;
const DEFAULT_COST_CAP_USD = 1.5;
export const VM_USD_PER_HOUR = 0.0162;

export function costCapOf(raw: string | undefined): number {
  if (raw === undefined) {
    return DEFAULT_COST_CAP_USD;
  }

  const cap = Number(raw);
  if (!(cap > 0)) {
    throw new Error(`JOURNEY_COST_CAP_USD must be a positive number, got ${raw}`);
  }

  return cap;
}

export const COST_CAP_USD = costCapOf(process.env.JOURNEY_COST_CAP_USD);

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const KILL_LEAD_MS = 20_000;
const FORBIDDEN = 403;
const INSTANCES = '/v1/instances';
const LIMIT_CODE = 'instance_limit_reached';
const ID_IN_PATH = /^\/v1\/instances\/([a-z0-9]+)(?:\/(stop|start))?/;

export type Tracked = { id: string; name: string; runningSinceMs: number | null; billedMin: number };

export type Ledger = { machines: Map<string, Tracked>; tripped: boolean; unreadable: Set<string> };

export type Edges = { relayUrl: string; webUrl: string };

const HOST_START = 'FEEGA_SHARE_SID=';
const EXEC_ENV = 'exec env ';

export const newLedger = (): Ledger => ({ machines: new Map(), tripped: false, unreadable: new Set() });

const startedMinutes = (ms: number): number => Math.max(1, Math.ceil(ms / MINUTE_MS));

const billedMinutesOf = (one: Tracked, nowMs: number): number => one.billedMin + (one.runningSinceMs === null ? 0 : startedMinutes(nowMs - one.runningSinceMs));

export const billedMinutes = (ledger: Ledger, nowMs: number): number => [...ledger.machines.values()].reduce((sum, one) => sum + billedMinutesOf(one, nowMs), 0);

export const spentUsd = (ledger: Ledger, nowMs: number): number => (billedMinutes(ledger, nowMs) / MINUTES_PER_HOUR) * VM_USD_PER_HOUR;

function stopped(one: Tracked, nowMs: number): void {
  if (one.runningSinceMs === null) {
    return;
  }

  one.billedMin = billedMinutesOf(one, nowMs);
  one.runningSinceMs = null;
}

type Guard = { ledger: Ledger; capUsd: number; nowMs: () => number; removeAll: () => Promise<unknown> };

export function capGuard({ ledger, capUsd, nowMs, removeAll }: Guard): () => Promise<boolean> {
  return async () => {
    if (ledger.tripped) {
      return true;
    }
    if (spentUsd(ledger, nowMs() + KILL_LEAD_MS) <= capUsd) {
      return false;
    }

    ledger.tripped = true;
    ledger.machines.forEach((one) => stopped(one, nowMs()));
    await removeAll();

    return true;
  };
}

const refusal = (message: string): Response => Response.json({ error: { code: LIMIT_CODE, message } }, { status: FORBIDDEN });

const jsonOf = (call: Call): Record<string, unknown> | null => {
  try {
    return call.body.length ? JSON.parse(call.body.toString('utf8')) : null;
  } catch {
    return null;
  }
};

const headersOf = (call: Call, body: unknown): Headers => {
  const headers = new Headers(call.headers);
  const key = headers.get('idempotency-key');
  key && headers.set('idempotency-key', idempotencyOf(key));
  body !== null && headers.set('content-type', 'application/json');

  return headers;
};

const quoted = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`;

function pointedAt(moved: Record<string, unknown>, edges: Edges): Record<string, unknown> {
  const command = moved.command;
  if (typeof command !== 'string' || !command.includes(HOST_START)) {
    return moved;
  }

  const added = `${EXEC_ENV}FEEGA_RELAY_URL=${quoted(edges.relayUrl)} FEEGA_WEB_URL=${quoted(edges.webUrl)} `;

  return { ...moved, command: command.replace(EXEC_ENV, added) };
}

function outgoing(call: Call, edges: Edges): Call {
  const body = jsonOf(call);
  if (body === null) {
    return call;
  }

  const moved = towardsAgent37(body as never) as Record<string, unknown>;
  const created = call.method === 'POST' && call.path === INSTANCES ? { ...moved, env: { ...(moved.env as object), ...JOURNEY_ENV } } : moved;
  const withEnv = pointedAt(created, edges);

  return { ...call, body: Buffer.from(JSON.stringify(withEnv)) };
}

function answer(reply: Response, text: string, listing: boolean): Response {
  const parsed = (() => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  if (parsed === null) {
    return new Response(text, { status: reply.status, headers: reply.headers });
  }

  const shown = listing && Array.isArray(parsed.data) ? { ...parsed, data: (parsed.data as Listed[]).filter(isJourneyBox) } : parsed;

  return Response.json(fromAgent37(shown), { status: reply.status });
}

function noted(ledger: Ledger, call: Call, text: string, nowMs: number): void {
  if (call.method === 'POST' && call.path === INSTANCES) {
    const box = JSON.parse(text) as { id?: string; name?: string };
    box.id && ledger.machines.set(box.id, { id: box.id, name: box.name ?? box.id, runningSinceMs: nowMs, billedMin: 0 });

    return;
  }

  const found = ID_IN_PATH.exec(call.path);
  const one = found ? ledger.machines.get(found[1]) : undefined;
  if (!one) {
    return;
  }

  const starting = call.method === 'POST' && found?.[2] === 'start';
  const stopping = (call.method === 'POST' && found?.[2] === 'stop') || call.method === 'DELETE';
  stopping && stopped(one, nowMs);
  starting && one.runningSinceMs === null && (one.runningSinceMs = nowMs);
}

const AT_REST = new Set(['stopped', 'deleted', 'deleting']);

async function runningNow(call: Call, origin: string): Promise<number> {
  const listed = await forward({ ...call, method: 'GET', path: INSTANCES, body: Buffer.alloc(0) }, origin, call.headers);
  const body = (await listed.json().catch(() => ({}))) as { data?: Listed[] };

  return (body.data ?? []).filter((box) => isJourneyBox(box) && !AT_REST.has(String((box as { status?: string }).status))).length;
}

const DISK_READ = /feega-private\.list|git write-tree/;
const SERVER_ERROR = 500;

const readsUnreadable = (ledger: Ledger, call: Call): boolean => {
  const id = call.path.endsWith('/exec') ? ID_IN_PATH.exec(call.path)?.[1] : undefined;

  return id !== undefined && ledger.unreadable.has(id) && DISK_READ.test(String(jsonOf(call)?.command));
};

export function agent37World(ledger: Ledger, origin: string, edges: Edges, nowMs: () => number): Handler {
  return async (call) => {
    const creating = call.method === 'POST' && call.path === INSTANCES;
    if (creating && (await runningNow(call, origin)) >= MAX_LIVE_MACHINES) {
      return refusal(`journey allows ${MAX_LIVE_MACHINES} machines at once`);
    }
    const starting = creating || (call.method === 'POST' && ID_IN_PATH.exec(call.path)?.[2] === 'start');
    if (starting && (ledger.tripped || spentUsd(ledger, nowMs()) >= COST_CAP_USD)) {
      return refusal(`journey cost cap of ${COST_CAP_USD} USD reached`);
    }

    if (readsUnreadable(ledger, call)) {
      return Response.json({ error: { message: 'journey: this disk cannot be read' } }, { status: SERVER_ERROR });
    }

    const sent = outgoing(call, edges);
    const reply = await forward(sent, origin, headersOf(call, jsonOf(call)));
    const text = await reply.text();
    reply.ok && noted(ledger, call, text || '{}', nowMs());

    return answer(reply, text, call.method === 'GET' && call.path.split('?')[0] === INSTANCES);
  };
}

import { HostAction, PROOF_HEADER, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { loadHooks, saveHook, type Hook } from '../../../inspect/src/host/routines/hooks';
import { TRIGGERS, TriggerKind, type RoutineEvent } from '../../../inspect/src/host/routines/routine';
import { loadRoutines } from '../../../inspect/src/host/routines/store';

export const FEED_INTERVAL_MS = 30_000;

const JSON_HEADERS = { 'content-type': 'application/json' };

export type Incoming = { id: string; routine: string; kind: 'webhook' | 'github'; event: string | null; action: string | null; payload: unknown; receivedAt: string };

export type RoutineFeedApi = {
  hook: (id: string, proof: string, routine: string) => Promise<Hook | null>;
  events: (id: string, proof: string) => Promise<Incoming[] | null>;
};

export function routineFeedApi(web: string, send: typeof fetch): RoutineFeedApi {
  const base = `${web.replace(/\/+$/, '')}/api/v1/hosts`;

  async function post(id: string, path: string, proof: string, body: unknown): Promise<Record<string, unknown> | null> {
    try {
      const response = await send(`${base}/${id}/routines/${path}`, { method: 'POST', headers: { ...JSON_HEADERS, [PROOF_HEADER]: proof }, body: JSON.stringify(body) });

      return response.ok ? ((await response.json()) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  return {
    hook: async (id, proof, routine) => {
      const answer = await post(id, 'hook', proof, { routine });

      return answer && typeof answer.url === 'string' && typeof answer.secret === 'string' ? { url: answer.url, secret: answer.secret } : null;
    },
    events: async (id, proof) => {
      const answer = await post(id, 'events', proof, {});

      return answer && Array.isArray(answer.events) ? (answer.events as Incoming[]) : null;
    }
  };
}

const EVENTS: Record<Incoming['kind'], (incoming: Incoming, at: number) => RoutineEvent> = {
  webhook: (incoming, at) => ({ kind: TriggerKind.Webhook, routineId: incoming.routine, payload: incoming.payload, at }),
  github: (incoming, at) => ({ kind: TriggerKind.Github, routineId: incoming.routine, event: incoming.event ?? '', ...(incoming.action && { action: incoming.action }), payload: incoming.payload, at })
};

export type RoutineFeed = { id: string; privateKey: string; root: string; api: RoutineFeedApi; fire: (event: RoutineEvent) => Promise<unknown>; now: () => number };

export function routineFeed({ id, privateKey, root, api, fire, now }: RoutineFeed) {
  let chain: Promise<unknown> = Promise.resolve();
  const proof = () => proofHeader(privateKey, id, HostAction.Routines, now());

  async function register(): Promise<void> {
    const known = await loadHooks(root);

    for (const routine of await loadRoutines(root)) {
      if (!TRIGGERS[routine.trigger.kind].fed || known[routine.id]) {
        continue;
      }
      const hook = await api.hook(id, await proof(), routine.id);
      hook && (await saveHook(root, routine.id, hook));
    }
  }

  async function poll(): Promise<void> {
    await register();

    for (const incoming of (await api.events(id, await proof())) ?? []) {
      const event = EVENTS[incoming.kind]?.(incoming, Date.parse(incoming.receivedAt));
      event && (chain = chain.then(() => fire(event)).catch(() => undefined));
    }
  }

  return { poll, settled: () => chain };
}

export async function runRoutineFeed(feed: RoutineFeed, signal: AbortSignal, sleep: (ms: number) => Promise<void>): Promise<void> {
  const polling = routineFeed(feed);

  while (!signal.aborted) {
    await polling.poll().catch(() => undefined);
    await sleep(FEED_INTERVAL_MS);
  }
}

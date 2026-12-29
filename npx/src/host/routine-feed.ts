import { HostAction, PROOF_HEADER, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { ANY_EVENT } from '../../../inspect/src/host/events/app-event';
import { passes } from '../../../inspect/src/host/routines/filter';
import { loadHooks, saveHook, type Hook } from '../../../inspect/src/host/routines/hooks';
import { TRIGGERS, TriggerKind, type Routine, type RoutineEvent } from '../../../inspect/src/host/routines/routine';
import { loadRoutines } from '../../../inspect/src/host/routines/store';

export const FEED_INTERVAL_MS = 30_000;

export const APP_PAYLOADS_KEPT = 20;

const JSON_HEADERS = { 'content-type': 'application/json' };

export type Incoming = { id: string; routine: string; kind: 'webhook' | 'github' | 'app'; event: string | null; action: string | null; payload: unknown; receivedAt: string };

export type AppWanted = { routine: string; app: string; event: string; config: Record<string, unknown> };

export type RoutineFeedApi = {
  hook: (id: string, proof: string, routine: string) => Promise<Hook | null>;
  events: (id: string, proof: string) => Promise<Incoming[] | null>;
  apps: (id: string, proof: string, routines: AppWanted[]) => Promise<boolean>;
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
    },
    apps: async (id, proof, routines) => (await post(id, 'apps', proof, { routines })) !== null
  };
}

const EVENTS: Record<'webhook' | 'github', (incoming: Incoming, at: number) => RoutineEvent> = {
  webhook: (incoming, at) => ({ kind: TriggerKind.Webhook, routineId: incoming.routine, payload: incoming.payload, at }),
  github: (incoming, at) => ({ kind: TriggerKind.Github, routineId: incoming.routine, event: incoming.event ?? '', ...(incoming.action && { action: incoming.action }), payload: incoming.payload, at })
};

type AppRoutine = Routine & { trigger: Extract<Routine['trigger'], { kind: TriggerKind.App }> };

const isApp = (routine: Routine): routine is AppRoutine => routine.trigger.kind === TriggerKind.App;

export type RoutineFeed = { id: string; privateKey: string; root: string; api: RoutineFeedApi; fire: (event: RoutineEvent) => Promise<unknown>; now: () => number };

export function routineFeed({ id, privateKey, root, api, fire, now }: RoutineFeed) {
  let chain: Promise<unknown> = Promise.resolve();
  let told: string | undefined;
  const proof = () => proofHeader(privateKey, id, HostAction.Routines, now());

  async function register(): Promise<Routine[]> {
    const known = await loadHooks(root);
    const routines = await loadRoutines(root);

    for (const routine of routines) {
      if (!TRIGGERS[routine.trigger.kind].fed || known[routine.id]) {
        continue;
      }
      const hook = await api.hook(id, await proof(), routine.id);
      hook && (await saveHook(root, routine.id, hook));
    }

    return routines;
  }

  async function tellApps(routines: Routine[]): Promise<void> {
    const wanted: AppWanted[] = routines.filter(isApp).filter((routine) => routine.enabled && routine.trigger.event !== ANY_EVENT).map(({ id: routine, trigger }) => ({ routine, app: trigger.app, event: trigger.event, config: trigger.config }));
    const text = JSON.stringify(wanted);
    if (text === told) {
      return;
    }
    const accepted = await api.apps(id, await proof(), wanted);
    told = accepted || wanted.length === 0 ? text : told;
  }

  function fireApp(routines: Routine[], incoming: Incoming[]): void {
    for (const routine of routines.filter((one) => isApp(one) && one.enabled) as AppRoutine[]) {
      const mine = incoming.filter((one) => one.routine === routine.id);
      const kept = mine.filter((one) => passes(one.payload, routine.trigger.filter));
      if (kept.length === 0) {
        continue;
      }
      const event: RoutineEvent = { kind: TriggerKind.App, routineId: routine.id, app: routine.trigger.app, event: routine.trigger.event, payloads: kept.slice(0, APP_PAYLOADS_KEPT).map((one) => one.payload), count: kept.length, at: Date.parse(kept[kept.length - 1].receivedAt) };
      chain = chain.then(() => fire(event)).catch(() => undefined);
    }
  }

  async function poll(): Promise<void> {
    const routines = await register();
    await tellApps(routines);
    const arrived = (await api.events(id, await proof())) ?? [];

    for (const incoming of arrived.filter((one) => one.kind !== 'app')) {
      const event = EVENTS[incoming.kind as 'webhook' | 'github']?.(incoming, Date.parse(incoming.receivedAt));
      event && (chain = chain.then(() => fire(event)).catch(() => undefined));
    }
    fireApp(routines, arrived.filter((one) => one.kind === 'app'));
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

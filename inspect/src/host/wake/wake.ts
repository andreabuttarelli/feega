import { splitReply } from '../proposals/decision-brief';
import { ProposalState, type Proposal } from '../proposals/proposal';
import type { ProposalRequest } from '../signals/gate';
import { Delivery } from './announce';
import type { RunInfo } from './run-status';
import { Verdict, admit, awake, spend, type WakeSettings } from './settings';

export enum WakeResult {
  Busy = 'busy',
  Idle = 'idle',
  Asked = 'asked'
}

const LINE_MAX = 120;
const TOUCHED_BASE = 'The agent changed project files, so nothing was offered.';

export type WorkRequest = { agent: string; signal: { kind: string; route: string; fingerprint: string } };

export type Brief = { task: string; context: string; untrusted?: string; scope: string[] };

export type Extra = { brief?: Brief; routine?: string; provider?: string; model?: string; onUsage?: (tokens: number) => void };

export type Job = Extra & { request: WorkRequest; variant: string; tokenCap: number };

export type WakePorts = {
  project: string;
  announce: (proposal: Proposal, delivery: Delivery) => Promise<void>;
  run: { set: (info: RunInfo | null) => Promise<void> };
  settings: { load: () => Promise<WakeSettings>; save: (settings: WakeSettings) => Promise<void> };
  lock: { take: () => Promise<boolean>; free: () => Promise<void> };
  data?: () => Promise<Proposal[]>;
  due: () => Promise<ProposalRequest[]>;
  ask: (request: ProposalRequest) => Promise<void>;
  settle: (request: ProposalRequest) => Promise<void>;
  server: { start: () => Promise<() => void> };
  variants: { create: (name: string, route: string) => Promise<string>; changed: (id: string) => Promise<boolean>; discard: (id: string) => Promise<void> };
  tree: () => Promise<string>;
  agent: { run: (job: Job) => Promise<string> };
  start?: (agent: string) => Promise<string | null>;
  spend?: { admit: (role: string, routine?: string) => Promise<string | null> };
  save: (proposal: Proposal) => Promise<void>;
  now: () => string;
  newId: () => string;
};

export const lineOf = (reply: string): string => (reply.split('\n').find((line) => line.trim()) ?? '').trim().slice(0, LINE_MAX);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const recordOf = (ports: WakePorts, { request }: Job, variant: string, line: string, state: ProposalState): Proposal => ({
  id: ports.newId(),
  agent: request.agent,
  project: ports.project,
  route: request.signal.route,
  line,
  variant,
  signal: { kind: request.signal.kind, fingerprint: request.signal.fingerprint },
  state,
  at: ports.now()
});

export async function work(ports: WakePorts, request: WorkRequest, tokenCap: number, extra: Extra = {}): Promise<Proposal | null> {
  const variant = await ports.variants.create(`${request.agent} ${request.signal.kind}`, request.signal.route);
  const job = { request, variant, tokenCap, ...extra };
  let before = '';
  let stop: () => void = () => undefined;
  let reply = '';
  let failure = '';

  try {
    await ports.run.set({ agent: request.agent, line: `${request.signal.kind} on ${request.signal.route}` });
    stop = await ports.server.start();
    before = await ports.tree();
    reply = await ports.agent.run(job);
  } catch (error) {
    failure = messageOf(error);
  } finally {
    stop();
    await ports.run.set(null);
  }

  if (failure || (await ports.tree()) !== before) {
    await ports.variants.discard(variant);
    const failed = recordOf(ports, job, variant, failure || TOUCHED_BASE, ProposalState.Failed);
    await ports.save(failed);

    return failed;
  }
  if (!(await ports.variants.changed(variant))) {
    await ports.variants.discard(variant);

    return null;
  }
  const { said, brief } = splitReply(reply);
  const offered = { ...recordOf(ports, job, variant, lineOf(said), ProposalState.Ready), ...(brief ? { brief } : {}) };
  await ports.save(offered);

  return offered;
}

export async function approve(ports: WakePorts, request: WorkRequest): Promise<Proposal | null> {
  if (!(await ports.lock.take())) {
    return null;
  }

  try {
    if (await ports.start?.(request.agent)) {
      return null;
    }
    const now = Date.parse(ports.now());
    const settings = await ports.settings.load();
    if ((await ports.spend?.admit(request.agent)) ?? null) {
      return null;
    }
    await ports.settings.save(spend(settings, now));
    const offered = await work(ports, request, settings.tokenCap);
    if (offered?.state === ProposalState.Ready) {
      await ports.announce(offered, settings.autoOpen ? Delivery.Open : Delivery.Notify);
    }

    return offered;
  } finally {
    await ports.lock.free();
  }
}

export async function wake(ports: WakePorts): Promise<WakeResult> {
  if (!(await ports.lock.take())) {
    return WakeResult.Busy;
  }

  try {
    const now = Date.parse(ports.now());
    let settings = await ports.settings.load();
    let asked = 0;

    settings = { ...settings, held: null };
    if (settings.data && awake(settings, now) && ports.data) {
      for (const proposal of await ports.data()) {
        await ports.announce(proposal, Delivery.Notify);
      }
    }
    for (const request of await ports.due()) {
      const { verdict, hold } = admit(settings, request.signal.kind, now);
      if (verdict === Verdict.Drop) {
        await ports.settle(request);
        continue;
      }
      if (verdict === Verdict.Hold) {
        settings = { ...settings, held: hold };
        continue;
      }
      await ports.ask(request);
      await ports.settle(request);
      asked += 1;
    }
    await ports.settings.save(settings);

    return asked ? WakeResult.Asked : WakeResult.Idle;
  } finally {
    await ports.lock.free();
  }
}

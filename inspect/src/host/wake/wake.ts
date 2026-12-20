import { ProposalState, type Proposal } from '../proposals/proposal';
import type { ProposalRequest } from '../signals/gate';
import { Delivery } from './announce';
import type { RunInfo } from './run-status';
import { Hold, Verdict, admit, awake, spend, type WakeSettings } from './settings';

export enum WakeResult {
  Busy = 'busy',
  Idle = 'idle',
  Worked = 'worked'
}

export const MAX_RUNS = 1;

const LINE_MAX = 120;
const TOUCHED_BASE = 'The agent changed project files, so nothing was offered.';

export type Job = { request: ProposalRequest; variant: string; tokenCap: number };

export type WakePorts = {
  project: string;
  announce: (proposal: Proposal, delivery: Delivery) => Promise<void>;
  run: { set: (info: RunInfo | null) => Promise<void> };
  settings: { load: () => Promise<WakeSettings>; save: (settings: WakeSettings) => Promise<void> };
  lock: { take: () => Promise<boolean>; free: () => Promise<void> };
  data?: () => Promise<Proposal[]>;
  due: () => Promise<ProposalRequest[]>;
  settle: (request: ProposalRequest) => Promise<void>;
  server: { start: () => Promise<() => void> };
  variants: { create: (name: string, route: string) => Promise<string>; changed: (id: string) => Promise<boolean>; discard: (id: string) => Promise<void> };
  tree: () => Promise<string>;
  agent: { run: (job: Job) => Promise<string> };
  spend?: { admit: (role: string) => Promise<string | null> };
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

async function work(ports: WakePorts, request: ProposalRequest, tokenCap: number): Promise<Proposal | null> {
  const variant = await ports.variants.create(`${request.agent} ${request.signal.kind}`, request.signal.route);
  const job = { request, variant, tokenCap };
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
    await ports.save(recordOf(ports, job, variant, failure || TOUCHED_BASE, ProposalState.Failed));

    return null;
  }
  if (!(await ports.variants.changed(variant))) {
    await ports.variants.discard(variant);

    return null;
  }
  const offered = recordOf(ports, job, variant, lineOf(reply), ProposalState.Ready);
  await ports.save(offered);

  return offered;
}

export async function wake(ports: WakePorts): Promise<WakeResult> {
  if (!(await ports.lock.take())) {
    return WakeResult.Busy;
  }

  try {
    const now = Date.parse(ports.now());
    let settings = await ports.settings.load();
    let worked = 0;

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
      if (worked >= MAX_RUNS) {
        break;
      }
      if ((await ports.spend?.admit(request.agent)) ?? null) {
        settings = { ...settings, held: Hold.Capped };
        continue;
      }
      settings = spend(settings, now);
      await ports.settings.save(settings);
      const offered = await work(ports, request, settings.tokenCap);
      if (offered) {
        await ports.announce(offered, settings.autoOpen ? Delivery.Open : Delivery.Notify);
      }
      await ports.settle(request);
      worked += 1;
    }
    await ports.settings.save(settings);

    return worked ? WakeResult.Worked : WakeResult.Idle;
  } finally {
    await ports.lock.free();
  }
}

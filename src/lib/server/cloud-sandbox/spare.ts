import { randomBytes } from 'node:crypto';
import { MachineSize } from '$lib/machine-rates';
import { wasRefused } from './agent37-provider';
import { HOST_TARBALL, waitingHostScript, waitingProbeScript } from './bootstrap';
import { agent37RegionOf, agent37TemplateOf, type Env } from './config';
import { NotReady } from './ledger-db';
import { DAY_WINDOW_MS, HOUR_MS, SANDBOX_TIMEOUT_MS } from './limits';
import { ProviderKind, RunState, type CreateSpec, type ProviderView, type SandboxProvider } from './provider';
import type { Spares, SpareRow } from './spares-db';

export const SPARE_TAG = 'feega-spare';
export const SPARE_PREFIX = 'spare-';

const KILL_ON = '1';
const MAX_SPARES = 2;
const SPARE_HEX_BYTES = 12;
const SPARE_MAX_AGE_MS = 7 * DAY_WINDOW_MS;
const UNTRACKED_AGE_MS = HOUR_MS;
const WAIT_ATTEMPTS = 30;
const WAIT_MS = 500;
const HOST_SEP = '#';

export type SpareDeps = {
  provider: SandboxProvider;
  kind?: ProviderKind;
  spares?: Spares;
  host?: { spec: string; bytes?: Uint8Array };
  env: Env;
  nowMs: () => number;
};

export type AdoptedView = ProviderView & { adopted?: true };

export type SpareTally = { created: number; dropped: number; removed: number };

const newSpareName = (): string => `${SPARE_PREFIX}${randomBytes(SPARE_HEX_BYTES).toString('hex')}`;

const spareKey = (template: string, hostSpec?: string): string => (hostSpec ? `${template}${HOST_SEP}${hostSpec}` : template);

export function spareTargetOf(env: Env): number {
  const parsed = Number(env.SANDBOX_SPARES);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return Math.min(MAX_SPARES, Math.floor(parsed));
}

async function removeSpareSafe(provider: SandboxProvider, name: string): Promise<void> {
  if (!provider.removeSpare) {
    return;
  }

  await provider.removeSpare(name);
}

async function waitRunning(provider: SandboxProvider, name: string): Promise<void> {
  for (let attempt = 0; attempt < WAIT_ATTEMPTS; attempt++) {
    const view = await provider.view(name);
    if (view.state === RunState.Running) {
      return;
    }
    if (view.state !== RunState.Pending) {
      throw new Error(`spare ${name} entered ${view.state} before sleep`);
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }

  throw new Error(`spare ${name} did not reach running in time`);
}

function splitRows(rows: SpareRow[], template: string, region: string, target: number, nowMs: number): { keep: SpareRow[]; drop: SpareRow[] } {
  const drop: SpareRow[] = [];
  const valid: SpareRow[] = [];

  for (const row of rows) {
    const wrongShape = row.template !== template || row.region !== region;
    const tooOld = nowMs - row.createdAtMs > SPARE_MAX_AGE_MS;
    if (wrongShape || tooOld) {
      drop.push(row);
      continue;
    }
    valid.push(row);
  }

  valid.sort((a, b) => b.createdAtMs - a.createdAtMs);
  const keep = valid.slice(0, target);
  drop.push(...valid.slice(target));

  return { keep, drop };
}

const SMALLEST = MachineSize.TwoCpuFourGb;

export async function machineFor(deps: SpareDeps, spec: CreateSpec): Promise<AdoptedView & { size: MachineSize }> {
  const size = spec.size ?? SMALLEST;
  if (size === SMALLEST) {
    return { ...(await smallestFor(deps, { ...spec, size })), size };
  }

  try {
    return { ...(await deps.provider.create(spec)), size };
  } catch (error) {
    if (!wasRefused(error)) {
      throw error;
    }
    console.error(JSON.stringify({ event: 'sandbox_size_refused', machine: spec.name, wanted: size, started: SMALLEST, message: error instanceof Error ? error.message : String(error) }));

    return { ...(await smallestFor(deps, { ...spec, size: SMALLEST })), size: SMALLEST };
  }
}

async function smallestFor(deps: SpareDeps, spec: CreateSpec): Promise<AdoptedView> {
  const canAdopt = (deps.kind ?? ProviderKind.Vercel) === ProviderKind.Agent37 && deps.spares && deps.provider.adopt;
  if (!canAdopt) {
    return deps.provider.create(spec);
  }

  const template = spareKey(agent37TemplateOf(deps.env), deps.host?.spec);
  const region = agent37RegionOf(deps.env);
  const spare = await deps.spares!.claim(template, region).catch(() => null);
  if (!spare) {
    return deps.provider.create(spec);
  }

  try {
    const view = await deps.provider.adopt!(spare.name, spec);

    return deps.host ? { ...view, adopted: true } : view;
  } catch (error) {
    console.error(JSON.stringify({ event: 'sandbox_spare_adopt_failed', spare: spare.name, machine: spec.name, message: error instanceof Error ? error.message : String(error) }));
    await removeSpareSafe(deps.provider, spare.name).catch(() => undefined);

    return deps.provider.create(spec);
  }
}

async function listed(spares: Spares): Promise<SpareRow[] | null> {
  try {
    return await spares.list();
  } catch (error) {
    if (error instanceof NotReady) {
      return null;
    }
    throw error;
  }
}

async function prepareWaitingEditor(deps: SpareDeps, name: string): Promise<void> {
  if (!deps.host) {
    return;
  }

  const hostPackage = deps.host.bytes ? HOST_TARBALL : deps.host.spec;
  if (deps.host.bytes) {
    await deps.provider.write(name, HOST_TARBALL, deps.host.bytes);
  }

  const start = await deps.provider.run(name, { cmd: 'bash', args: ['-c', waitingHostScript(hostPackage)] });
  if (start.exitCode !== 0) {
    throw new Error(`spare ${name} failed to start waiting editor (${start.exitCode})`);
  }

  const probe = await deps.provider.run(name, { cmd: 'bash', args: ['-c', waitingProbeScript()] });
  if (probe.exitCode !== 0) {
    throw new Error(`spare ${name} waiting editor did not answer (${probe.exitCode})`);
  }
}

async function createOne(deps: SpareDeps, template: string, region: string, nowMs: number): Promise<void> {
  const name = newSpareName();

  try {
    const view = await deps.provider.create({ name, tags: { app: SPARE_TAG }, timeoutMs: SANDBOX_TIMEOUT_MS, networkPolicy: 'deny-all' });
    if (view.state !== RunState.Running) {
      await waitRunning(deps.provider, name);
    }
    await prepareWaitingEditor(deps, name);
    await deps.provider.sleep(name);
    await deps.spares!.add({ name, template, region, createdAtMs: nowMs });
  } catch (error) {
    await removeSpareSafe(deps.provider, name).catch(() => undefined);
    throw error;
  }
}

export async function keepSpares(deps: SpareDeps, inTime: () => boolean = () => true): Promise<SpareTally> {
  const tally: SpareTally = { created: 0, dropped: 0, removed: 0 };
  if ((deps.kind ?? ProviderKind.Vercel) !== ProviderKind.Agent37 || !deps.spares || deps.env.SANDBOX_KILL === KILL_ON) {
    return tally;
  }

  const nowMs = deps.nowMs();
  const target = spareTargetOf(deps.env);
  const template = spareKey(agent37TemplateOf(deps.env), deps.host?.spec);
  const region = agent37RegionOf(deps.env);
  const rows = await listed(deps.spares);
  if (!rows) {
    return tally;
  }

  const { keep, drop } = splitRows(rows, template, region, target, nowMs);

  for (const row of drop) {
    if (!inTime()) {
      return tally;
    }
    const owned = await deps.spares.drop(row.name);
    if (!owned) {
      continue;
    }
    tally.dropped++;
    await removeSpareSafe(deps.provider, row.name);
    tally.removed++;
  }

  const tracked = new Set(keep.map((row) => row.name));
  for (const box of await deps.provider.all()) {
    if (!inTime()) {
      return tally;
    }
    if (box.tags.app !== SPARE_TAG || tracked.has(box.name) || nowMs - box.createdAtMs < UNTRACKED_AGE_MS) {
      continue;
    }
    await removeSpareSafe(deps.provider, box.name);
    tally.removed++;
  }

  const needed = target - keep.length;
  for (let index = 0; index < needed; index++) {
    if (!inTime()) {
      return tally;
    }
    await createOne(deps, template, region, deps.nowMs());
    tally.created++;
  }

  return tally;
}

import type { AppStore, Subscription } from './store';
import { Check, syncOrg, type SyncReport } from './sync';
import type { EventKind, TriggerPort } from './trigger-port';

export const MAX_APP_ROUTINES = 50;

const ROUTINE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const TOOLKIT = /^[a-z0-9_]{1,64}$/;
const SLUG = /^[A-Z0-9_]{1,128}$/;

export type Wanted = { routine?: unknown; app?: unknown; event?: unknown; config?: unknown };

export type Applied = { ok: true; skipped: string[]; pending: boolean } | { ok: false; error: string };

const isConfig = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function validated(orgId: string, hostId: string, wanted: Wanted): Subscription | null {
  const { routine, app, event, config = {} } = wanted;
  if (typeof routine !== 'string' || !ROUTINE_ID.test(routine) || typeof app !== 'string' || !TOOLKIT.test(app) || typeof event !== 'string' || !SLUG.test(event) || !isConfig(config)) {
    return null;
  }

  return { orgId, hostId, routineId: routine, toolkit: app, slug: event, config };
}

export async function applyApps(deps: { store: AppStore; port: TriggerPort }, host: { id: string; orgId: string }, routines: unknown): Promise<Applied> {
  if (!Array.isArray(routines) || routines.length > MAX_APP_ROUTINES) {
    return { ok: false, error: 'invalid_routines' };
  }
  const subscriptions = routines.map((one) => validated(host.orgId, host.id, one as Wanted));
  if (subscriptions.some((one) => one === null)) {
    return { ok: false, error: 'invalid_routines' };
  }
  await deps.store.replaceHost(host.id, host.orgId, subscriptions as Subscription[]);

  try {
    const report: SyncReport = await syncOrg(deps, host.orgId, Check.Local);

    return { ok: true, skipped: report.skipped, pending: false };
  } catch {
    return { ok: true, skipped: [], pending: true };
  }
}

export async function catalogOf(port: TriggerPort, orgId: string): Promise<{ app: string; events: EventKind[] }[]> {
  const connected = await port.connected(orgId);
  const kinds = await port.kinds(connected);

  return connected.map((app) => ({ app, events: kinds.filter((kind) => kind.toolkit === app).map(({ slug, name, description, config }) => ({ slug, name, description, config })) }));
}

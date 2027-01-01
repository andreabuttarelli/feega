import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { creditLedger, planLedger } from '$lib/server/ai-credits/ledger-db';
import { cronAuthorized } from '$lib/server/cron-auth';
import { chargeAndStop } from './charge-and-stop';
import { machineCharging } from './machine-billing-db';
import { sandboxDb } from './service-db';
import { sandboxDeps } from './deps';
import { NotReady } from './ledger-db';
import { globalGate, ownerAlertPort } from '../spend/global-gate-db';
import { paidAlertMicrosOf } from '../spend/global-cap';
import { AlertKind, alertOwner, spendAlerts } from '../spend/owner-alert';
import { autosaveAll } from './autosave-all';
import { purgePictures } from '../cloud-chats/picture-cleanup';
import { pictureKey, pictureStore } from '../cloud-chats/picture-deps';
import { REAP_BUDGET_MS } from './limits';
import { reap, stopAll } from './reaper';
import { keepSpares } from './spare';
import type { Deps } from './service';

const UNAUTHORIZED = 401;

enum Skipped {
  NotConfigured = 'not_configured',
  NotReady = 'not_ready'
}

async function guarded(request: Request, work: (deps: Deps) => Promise<object>): Promise<Response> {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  try {
    await purgePictures({ key: pictureKey, pictures: pictureStore }, Date.now());
  } catch (error) {
    console.error('[cloud-chats] unused picture cleanup failed', error);
  }

  const deps = sandboxDeps();
  if (!deps) {
    return json({ skipped: Skipped.NotConfigured });
  }

  try {
    return json(await work(deps));
  } catch (error) {
    if (error instanceof NotReady) {
      return json({ skipped: Skipped.NotReady });
    }
    throw error;
  }
}

async function watchSpend(deps: Deps, capped: number): Promise<void> {
  const port = ownerAlertPort();

  try {
    const reading = await globalGate().read();
    await spendAlerts(port, { ...reading, paid: { dayMicros: reading.paidDayMicros, alertMicros: paidAlertMicrosOf(env) } }, deps.nowMs());
    capped > 0 && (await alertOwner(port, AlertKind.TeamCap, `${capped} running machine(s) stopped at a team or global cap.`, deps.nowMs()));
  } catch (error) {
    console.error('[spend] alerts failed', error);
  }
}

async function tendSpares(deps: Deps, startedAtMs: number): Promise<void> {
  try {
    await keepSpares(deps, () => deps.nowMs() - startedAtMs < REAP_BUDGET_MS);
  } catch (error) {
    console.error(JSON.stringify({ event: 'sandbox_spare_failed', message: error instanceof Error ? error.message : String(error) }));
  }
}

async function reapAndCharge(deps: Deps): Promise<object> {
  const startedAtMs = deps.nowMs();
  const tally = await reap(deps);
  await tendSpares(deps, startedAtMs);
  await watchSpend(deps, tally.capped);
  const charging = aiOffered(env) ? machineCharging(sandboxDb(), creditLedger(), planLedger()) : null;

  const charged = await chargeAndStop(deps, charging);

  return charged ? { ...tally, charged } : tally;
}

export const reapHandler = (request: Request) => guarded(request, reapAndCharge);

export const stopAllHandler = (request: Request) => guarded(request, stopAll);

export const autosaveHandler = (request: Request) => guarded(request, (deps) => autosaveAll({ store: deps.store, provider: deps.provider, saved: deps.saved, copies: deps.copies, github: deps.github ?? (async () => null), nowMs: deps.nowMs, machineProjects: deps.machineProjects, repoOf: deps.repoOf }));

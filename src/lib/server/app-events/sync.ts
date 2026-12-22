import { configKeyOf, type AppStore, type HeldTrigger, type Subscription } from './store';
import { TriggerError, TriggerFailure, type TriggerPort } from './trigger-port';

export enum Check {
  Local = 'local',
  Remote = 'remote'
}

export type SyncReport = { created: number; removed: number; restored: number; orphans: number; foreign: number; skipped: string[] };

type Deps = { store: AppStore; port: TriggerPort };

const keyOf = (item: { toolkit: string; slug: string; configKey: string }): string => `${item.toolkit}|${item.slug}|${item.configKey}`;

const wantedOf = (subscriptions: Subscription[]): Map<string, Subscription> => new Map(subscriptions.map((sub) => [keyOf({ ...sub, configKey: configKeyOf(sub.config) }), sub]));

export async function syncOrg({ store, port }: Deps, orgId: string, check: Check): Promise<SyncReport> {
  const report: SyncReport = { created: 0, removed: 0, restored: 0, orphans: 0, foreign: 0, skipped: [] };
  const wanted = wantedOf(await store.subscriptions(orgId));
  let held = await store.triggers(orgId);

  if (check === Check.Remote) {
    const alive = new Set((await port.active(held.map((one) => one.connectedAccountId))).map((one) => one.triggerId));
    for (const lost of held.filter((one) => !alive.has(one.triggerId))) {
      await store.dropTrigger(lost.triggerId);
      report.restored += wanted.has(keyOf(lost)) ? 1 : 0;
    }
    held = held.filter((one) => alive.has(one.triggerId));
    const known = new Set(held.map((one) => one.triggerId));
    const attempts = await store.attempts(orgId);
    for (const stray of (await port.active(await port.accounts(orgId))).filter((one) => !known.has(one.triggerId))) {
      const ours = attempts.filter((one) => one.slug === stray.slug);
      if (ours.length === 0) {
        report.foreign += 1;
        continue;
      }
      await port.remove(stray.triggerId);
      report.orphans += 1;
      for (const one of ours) {
        await store.clearAttempt(one);
      }
    }
  }

  for (const unneeded of held.filter((one) => !wanted.has(keyOf(one)))) {
    await port.remove(unneeded.triggerId);
    await store.dropTrigger(unneeded.triggerId);
    report.removed += 1;
  }

  const kept = new Set(held.map(keyOf));
  for (const [key, sub] of wanted) {
    if (kept.has(key)) {
      continue;
    }
    const attempt = { orgId, toolkit: sub.toolkit, slug: sub.slug, configKey: configKeyOf(sub.config) };
    await store.noteAttempt(attempt);
    const added = await created(port, orgId, sub, report);
    if (!added) {
      await store.clearAttempt(attempt);
      continue;
    }
    await store.addTrigger(added);
    await store.clearAttempt(attempt);
  }

  return report;
}

async function created(port: TriggerPort, orgId: string, sub: Subscription, report: SyncReport): Promise<HeldTrigger | null> {
  try {
    const made = await port.create(orgId, { toolkit: sub.toolkit, slug: sub.slug, config: sub.config });
    report.created += 1;

    return { orgId, toolkit: sub.toolkit, slug: sub.slug, configKey: configKeyOf(sub.config), ...made };
  } catch (error) {
    if (error instanceof TriggerError && error.kind === TriggerFailure.NotConnected) {
      report.skipped.push(`${sub.toolkit} is not connected`);

      return null;
    }
    throw error;
  }
}

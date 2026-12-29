import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { env } from '$env/dynamic/private';
import { watchSubscriptions } from '$lib/server/proactive/db-store';
import { switchedOn } from '$lib/server/proactive/rules';
import { configKeyOf, Queued, type AppStore, type HeldTrigger, type Subscription } from './store';

const APP_DB_PATH = 'src/lib/server/app-events/app-db.ts';
const UNIQUE_VIOLATION = '23505';
const APP_KIND = 'app';

export function appDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(APP_DB_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${APP_DB_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

type SubRow = { org_id: string; host_id: string; routine_id: string; toolkit: string; slug: string; config: Record<string, unknown> };

type TriggerRow = { trigger_id: string; org_id: string; toolkit: string; slug: string; config_key: string; connected_account_id: string };

type AttemptRow = { org_id: string; toolkit: string; slug: string; config_key: string };

const subOf = (row: SubRow): Subscription => ({ orgId: row.org_id, hostId: row.host_id, routineId: row.routine_id, toolkit: row.toolkit, slug: row.slug, config: row.config });

const heldOf = (row: TriggerRow): HeldTrigger => ({ orgId: row.org_id, toolkit: row.toolkit, slug: row.slug, configKey: row.config_key, triggerId: row.trigger_id, connectedAccountId: row.connected_account_id });

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(`app events: ${result.error.message}`);
  }

  return result.data;
}

export const appStoreOf = (db: SupabaseClient): AppStore => ({
  subscriptions: async (orgId) => [...(check(await db.from('app_subscriptions').select('*').eq('org_id', orgId)) as SubRow[]).map(subOf), ...(switchedOn(env) ? await watchSubscriptions(db, orgId) : [])],

  async replaceHost(hostId, orgId, subscriptions) {
    check(await db.from('app_subscriptions').delete().eq('host_id', hostId).eq('org_id', orgId));
    if (subscriptions.length === 0) {
      return;
    }
    check(await db.from('app_subscriptions').insert(subscriptions.map((sub) => ({ host_id: hostId, org_id: orgId, routine_id: sub.routineId, toolkit: sub.toolkit, slug: sub.slug, config: sub.config, config_key: configKeyOf(sub.config) }))));
  },

  triggers: async (orgId) => (check(await db.from('app_triggers').select('*').eq('org_id', orgId)) as TriggerRow[]).map(heldOf),

  async triggerById(triggerId) {
    const row = check(await db.from('app_triggers').select('*').eq('trigger_id', triggerId).maybeSingle()) as TriggerRow | null;

    return row ? heldOf(row) : null;
  },

  addTrigger: async (held) => void check(await db.from('app_triggers').upsert({ trigger_id: held.triggerId, org_id: held.orgId, toolkit: held.toolkit, slug: held.slug, config_key: held.configKey, connected_account_id: held.connectedAccountId }, { onConflict: 'org_id,toolkit,slug,config_key' })),

  dropTrigger: async (triggerId) => void check(await db.from('app_triggers').delete().eq('trigger_id', triggerId)),

  attempts: async (orgId) => (check(await db.from('app_trigger_attempts').select('*').eq('org_id', orgId)) as AttemptRow[]).map((row) => ({ orgId: row.org_id, toolkit: row.toolkit, slug: row.slug, configKey: row.config_key })),

  noteAttempt: async (one) => void check(await db.from('app_trigger_attempts').upsert({ org_id: one.orgId, toolkit: one.toolkit, slug: one.slug, config_key: one.configKey }, { onConflict: 'org_id,toolkit,slug,config_key' })),

  clearAttempt: async (one) => void check(await db.from('app_trigger_attempts').delete().eq('org_id', one.orgId).eq('toolkit', one.toolkit).eq('slug', one.slug).eq('config_key', one.configKey)),

  async subscribers(held) {
    const subs = check(await db.from('app_subscriptions').select('host_id, routine_id, config_key').eq('org_id', held.orgId).eq('toolkit', held.toolkit).eq('slug', held.slug).eq('config_key', held.configKey)) as { host_id: string; routine_id: string }[];
    const found = await Promise.all(
      subs.map(async (sub) => {
        const hook = check(await db.from('routine_hooks').select('hook_id').eq('org_id', held.orgId).eq('host_id', sub.host_id).eq('routine_id', sub.routine_id).maybeSingle()) as { hook_id: string } | null;

        return hook ? [{ hookId: hook.hook_id, hostId: sub.host_id, routineId: sub.routine_id }] : [];
      })
    );

    return found.flat();
  },

  async orgs() {
    const rows = [...(check(await db.from('app_subscriptions').select('org_id')) as { org_id: string }[]), ...(check(await db.from('app_triggers').select('org_id')) as { org_id: string }[])];

    return [...new Set(rows.map((row) => row.org_id))];
  },

  async queue(event) {
    const { error } = await db.from('routine_events').insert({ org_id: event.orgId, host_id: event.hostId, hook_id: event.hookId, routine_id: event.routineId, kind: APP_KIND, event: event.slug, action: event.toolkit, payload: event.payload, dedupe_key: event.dedupe, received_at: event.receivedAt });
    if (error?.code === UNIQUE_VIOLATION) {
      return Queued.Replayed;
    }
    if (error) {
      throw new Error(`app events: ${error.message}`);
    }

    return Queued.Queued;
  }
});

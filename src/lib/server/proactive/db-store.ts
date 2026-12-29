import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { Subscription } from '../app-events/store';
import { RunState, type HeldEvent, type NewRun, type ProactiveStore, type Project, type Run, type AppRead, type ReadOutcome } from './store';

const USE_PATH = 'src/lib/server/proactive/db-store.ts';
const UNIQUE_VIOLATION = '23505';
const OPEN_FILTER = `state.in.(${[RunState.Waiting, RunState.Starting, RunState.Running].join(',')}),in_chat.is.false`;

export function proactiveDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(USE_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${USE_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(`proactive: ${result.error.message}`);
  }

  return result.data;
}

type ProjectRow = { project_id: string; org_id: string; state: Project };

const iso = (at: number): string => new Date(at).toISOString();

const time = (at: string | null): number | null => (at === null ? null : Date.parse(at));

const RUN_COLUMNS: Record<keyof Run, { column: string; write: (value: never) => unknown; read: (value: never) => unknown }> = (() => {
  const plain = (column: string) => ({ column, write: (value: never) => value, read: (value: never) => value });
  const stamp = (column: string) => ({ column, write: (value: never) => (value === null ? null : iso(value)), read: (value: never) => time(value) });

  return {
    id: plain('id'),
    projectId: plain('project_id'),
    orgId: plain('org_id'),
    key: plain('dedupe_key'),
    kind: plain('kind'),
    state: plain('state'),
    agent: plain('agent'),
    wokeBy: plain('woke_by'),
    routineId: plain('routine_id'),
    content: plain('content'),
    line: plain('line'),
    result: plain('result'),
    attempts: plain('attempts'),
    createdAt: stamp('created_at'),
    movedAt: stamp('moved_at'),
    startedAt: stamp('started_at'),
    finishedAt: stamp('finished_at'),
    tokens: plain('tokens'),
    inChat: plain('in_chat'),
    aiSpent: plain('ai_spent'),
    charged: plain('charged'),
    machineId: plain('machine_id'),
    machineFrom: plain('machine_from'),
    settled: plain('settled')
  };
})();

const rowOf = (run: Partial<Run>): Record<string, unknown> => Object.fromEntries(Object.entries(run).map(([key, value]) => [RUN_COLUMNS[key as keyof Run].column, RUN_COLUMNS[key as keyof Run].write(value as never)]));

const runOf = (row: Record<string, unknown>): Run => Object.fromEntries(Object.entries(RUN_COLUMNS).map(([key, { column, read }]) => [key, read(row[column] as never)])) as unknown as Run;

export function proactiveStoreOf(db: SupabaseClient): ProactiveStore {
  const runs = (rows: unknown): Run[] => (rows as Record<string, unknown>[]).map(runOf);

  return {
    projects: async () => (check(await db.from('proactive_projects').select('*')) as ProjectRow[]).map((row) => row.state),

    async project(projectId) {
      const row = check(await db.from('proactive_projects').select('*').eq('project_id', projectId).maybeSingle()) as ProjectRow | null;

      return row?.state ?? null;
    },

    save: async (project) => void check(await db.from('proactive_projects').upsert({ project_id: project.projectId, org_id: project.orgId, state: project }, { onConflict: 'project_id' })),

    addEvent: async (orgId, event) => void check(await db.from('proactive_events').upsert({ project_id: event.projectId, org_id: orgId, dedupe_key: event.key, app: event.app, event: event.event, content: event.content, received_at: iso(event.at) }, { onConflict: 'project_id,dedupe_key', ignoreDuplicates: true })),

    events: async (projectId) =>
      (check(await db.from('proactive_events').select('*').eq('project_id', projectId)) as Record<string, string>[]).map((row): HeldEvent => ({ key: row.dedupe_key, projectId, app: row.app, event: row.event, at: Date.parse(row.received_at), content: row.content })),

    dropEvents: async (projectId, keys) => void check(await db.from('proactive_events').delete().eq('project_id', projectId).in('dedupe_key', keys)),

    logRead: async (read) => void check(await db.from('proactive_run_reads').insert({ run_id: read.runId, org_id: read.orgId, tool: read.tool, outcome: read.outcome, chars: read.chars, read_at: iso(read.at) })),

    reads: async (runId) =>
      (check(await db.from('proactive_run_reads').select('*').eq('run_id', runId).order('id')) as Record<string, string>[]).map((row): AppRead => ({ runId, orgId: row.org_id, tool: row.tool, outcome: row.outcome as ReadOutcome, chars: Number(row.chars), at: Date.parse(row.read_at) })),

    async addRun(run: NewRun) {
      const { data, error } = await db.from('proactive_runs').insert(rowOf({ ...run, movedAt: run.createdAt })).select('*').single();
      if (error?.code === UNIQUE_VIOLATION) {
        return null;
      }

      return runOf(check({ data, error }) as Record<string, unknown>);
    },

    async run(id) {
      const row = check(await db.from('proactive_runs').select('*').eq('id', id).maybeSingle()) as Record<string, unknown> | null;

      return row ? runOf(row) : null;
    },

    runsSince: async (orgId, since) => runs(check(await db.from('proactive_runs').select('*').eq('org_id', orgId).gte('created_at', iso(since)).order('created_at'))),

    open: async (projectId) => runs(check(await db.from('proactive_runs').select('*').eq('project_id', projectId).or(OPEN_FILTER).order('created_at'))),

    move: async (id, from, patch) => (check(await db.from('proactive_runs').update(rowOf(patch)).eq('id', id).eq('state', from).select('id')) as unknown[]).length > 0,

    claimRun: async (run, now, limits) =>
      check(
        await db.rpc('proactive_claim_run', {
          _run: run.id,
          _now: iso(now),
          _since: iso(limits.since),
          _project_runs: limits.projectRuns,
          _team_runs: limits.teamRuns,
          _project_minutes: limits.projectMinutes,
          _team_minutes: limits.teamMinutes,
          _run_minutes: limits.runMinutes,
          _project_tokens: limits.projectTokens,
          _team_tokens: limits.teamTokens,
          _run_tokens: limits.runTokens,
          _month: iso(limits.month),
          _project_credits: limits.projectCredits,
          _team_credits: limits.teamCredits,
          _run_credits: limits.runCredits,
          _look_credits: limits.lookCredits
        })
      ) as boolean,

    claimLook: async (orgId, projectId, at, slot, limits) => check(await db.rpc('proactive_claim_look', { _org: orgId, _project: projectId, _at: iso(at), _slot: slot, _since: iso(limits.since), _project_cap: limits.project, _team_cap: limits.team, _month: iso(limits.month), _project_credits: limits.projectCredits, _team_credits: limits.teamCredits, _run_credits: limits.runCredits, _look_credits: limits.lookCredits })) as boolean,

    lease: async (projectId, now, until) => (check(await db.from('proactive_projects').update({ lease_until: iso(until) }).eq('project_id', projectId).or(`lease_until.is.null,lease_until.lte.${iso(now)}`).select('project_id')) as unknown[]).length > 0,

    release: async (projectId) => void check(await db.from('proactive_projects').update({ lease_until: null }).eq('project_id', projectId)),

    async claimEvent(orgId, key, projectId) {
      const { error } = await db.from('proactive_claims').insert({ org_id: orgId, dedupe_key: key, project_id: projectId });
      if (error?.code === UNIQUE_VIOLATION) {
        return false;
      }
      check({ data: null, error });

      return true;
    },

    spent: async (orgId, projectId, month, reserve, look) => (check(await db.rpc('proactive_month', { _org: orgId, _project: projectId, _month: iso(month), _run_credits: reserve, _look_credits: look })) as { project: number; team: number }[])[0],

    unsettled: async (projectId) => runs(check(await db.from('proactive_runs').select('*').eq('project_id', projectId).is('settled', false).not('started_at', 'is', null).in('state', [RunState.Done, RunState.Failed, RunState.Expired]))),

    holdAi: async (runId, requestId, millicredits, cap) => check(await db.rpc('proactive_hold_ai', { _run: runId, _request: requestId, _millicredits: millicredits, _cap: cap })) as boolean,

    settleAi: async (requestId, millicredits) => void check(await db.rpc('proactive_settle_ai', { _request: requestId, _millicredits: millicredits }))
  };
}

export async function watchSubscriptions(db: SupabaseClient, orgId: string): Promise<Subscription[]> {
  const rows = check(await db.from('proactive_projects').select('*').eq('org_id', orgId)) as ProjectRow[];

  return rows.flatMap(({ state }) => state.watches.map((watch) => ({ orgId, hostId: state.projectId, routineId: '', ...watch })));
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { SandboxState } from './states';

export type MachineProjectRow = {
  id: string;
  sandboxId: string;
  projectId: string;
  orgId: string;
  state: SandboxState;
  failedStage: string | null;
  baseSha: string | null;
  headSha: string | null;
  appDir: string | null;
  shareSessionId: string | null;
  port: number;
  createdBy: string;
  createdAtMs: number;
  startedAtMs: number | null;
  stoppedAtMs: number | null;
  lastActivityAtMs: number | null;
};

export type MachineProjectPatch = Partial<{
  state: SandboxState;
  failedStage: string | null;
  baseSha: string | null;
  headSha: string | null;
  appDir: string | null;
  shareSessionId: string | null;
  startedAtMs: number | null;
  stoppedAtMs: number | null;
  lastActivityAtMs: number | null;
}>;

export interface MachineProjects {
  find(sandboxId: string, projectId: string): Promise<MachineProjectRow | null>;
  list(sandboxId: string): Promise<MachineProjectRow[]>;
  byProject(projectId: string): Promise<MachineProjectRow[]>;
  sharesOf(projectId: string): Promise<string[]>;
  claim(sandboxId: string, projectId: string, orgId: string, userId: string): Promise<MachineProjectRow | null>;
  move(id: string, fromState: SandboxState, patch: MachineProjectPatch): Promise<MachineProjectRow | null>;
}

type Raw = Record<string, unknown>;
type Failure = { code?: string; message: string };

const TABLE = 'cloud_machine_projects';
const FIRST_PORT = 4702;
const LAST_PORT = 4799;
const PORT_COUNT = LAST_PORT - FIRST_PORT + 1;
const UNIQUE_VIOLATION = '23505';
const TABLE_MISSING: ReadonlySet<string | undefined> = new Set(['42P01', 'PGRST205']);

const COLUMNS: Record<keyof MachineProjectPatch, string> = {
  state: 'state',
  failedStage: 'failed_stage',
  baseSha: 'base_sha',
  headSha: 'head_sha',
  appDir: 'app_dir',
  shareSessionId: 'share_session_id',
  startedAtMs: 'started_at',
  stoppedAtMs: 'stopped_at',
  lastActivityAtMs: 'last_activity_at'
};

const TIMES: ReadonlySet<keyof MachineProjectPatch> = new Set(['startedAtMs', 'stoppedAtMs', 'lastActivityAtMs']);

const iso = (ms: number | null | undefined): string | null => (ms === null || ms === undefined ? null : new Date(ms).toISOString());
const ms = (value: unknown): number | null => (typeof value === 'string' ? Date.parse(value) : null);
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function columnsOf(patch: MachineProjectPatch): Raw {
  return Object.fromEntries(
    (Object.keys(patch) as (keyof MachineProjectPatch)[]).map((key) => [COLUMNS[key], TIMES.has(key) ? iso(patch[key] as number | null) : patch[key]])
  );
}

function rowOf(raw: Raw): MachineProjectRow {
  return {
    id: raw.id as string,
    sandboxId: raw.sandbox_id as string,
    projectId: raw.project_id as string,
    orgId: raw.org_id as string,
    state: raw.state as SandboxState,
    failedStage: text(raw.failed_stage),
    baseSha: text(raw.base_sha),
    headSha: text(raw.head_sha),
    appDir: text(raw.app_dir),
    shareSessionId: text(raw.share_session_id),
    port: raw.port as number,
    createdBy: raw.created_by as string,
    createdAtMs: ms(raw.created_at) ?? 0,
    startedAtMs: ms(raw.started_at),
    stoppedAtMs: ms(raw.stopped_at),
    lastActivityAtMs: ms(raw.last_activity_at)
  };
}

function check(error: Failure | null): void {
  if (!error) {
    return;
  }

  throw new Error(`cloud machine projects: ${error.message}`);
}

function lowestFree(rows: MachineProjectRow[]): number | null {
  const used = new Set(rows.map((row) => row.port));
  for (let port = FIRST_PORT; port <= LAST_PORT; port += 1) {
    if (!used.has(port)) {
      return port;
    }
  }

  return null;
}

export function machineProjectsDb(db: SupabaseClient): MachineProjects {
  const table = () => db.from(TABLE);

  const one = async (query: PromiseLike<{ data: unknown; error: Failure | null }>): Promise<MachineProjectRow | null> => {
    const { data, error } = await query;
    check(error);
    const first = (Array.isArray(data) ? data[0] : data) as Raw | null | undefined;

    return first ? rowOf(first) : null;
  };

  const many = async (query: PromiseLike<{ data: unknown; error: Failure | null }>): Promise<Raw[]> => {
    const { data, error } = await query;
    if (TABLE_MISSING.has(error?.code)) {
      return [];
    }
    check(error);

    return (data ?? []) as Raw[];
  };

  const find = async (sandboxId: string, projectId: string): Promise<MachineProjectRow | null> => {
    const { data, error } = await table().select('*').eq('sandbox_id', sandboxId).eq('project_id', projectId).maybeSingle();
    if (TABLE_MISSING.has(error?.code)) {
      return null;
    }
    check(error);
    const first = (Array.isArray(data) ? data[0] : data) as Raw | null | undefined;

    return first ? rowOf(first) : null;
  };

  const list = async (sandboxId: string): Promise<MachineProjectRow[]> => {
    const rows = await many(table().select('*').eq('sandbox_id', sandboxId));

    return rows.map(rowOf).sort((a, b) => a.port - b.port);
  };

  const byProject = async (projectId: string): Promise<MachineProjectRow[]> => {
    const rows = await many(table().select('*').eq('project_id', projectId));

    return rows.map(rowOf);
  };

  const sharesOf = async (projectId: string): Promise<string[]> =>
    (await byProject(projectId)).flatMap((row) => row.shareSessionId ?? []);

  const claim = async (sandboxId: string, projectId: string, orgId: string, userId: string): Promise<MachineProjectRow | null> => {
    for (let tries = 0; tries <= PORT_COUNT; tries += 1) {
      const existing = await find(sandboxId, projectId);
      if (existing) {
        return existing;
      }
      const port = lowestFree(await list(sandboxId));
      if (port === null) {
        return null;
      }
      const { data, error } = await table()
        .insert({ sandbox_id: sandboxId, project_id: projectId, org_id: orgId, port, state: SandboxState.Creating, created_by: userId })
        .select('*')
        .maybeSingle();
      if (!error) {
        return data ? rowOf(data as Raw) : null;
      }
      if (error.code !== UNIQUE_VIOLATION) {
        check(error);
      }
    }

    return null;
  };

  return {
    find,
    list,
    byProject,
    sharesOf,
    claim,
    move: (id, fromState, patch) => one(table().update(columnsOf(patch)).eq('id', id).eq('state', fromState).select('*').maybeSingle())
  };
}

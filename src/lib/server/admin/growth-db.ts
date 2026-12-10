import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { serviceRpc } from './service-rpc';
import { GrowthMetric, firstDayCounts, type Entity, type GrowthSource } from './stats-growth';
import { sqlGrowth } from './stats-sql';

const GROWTH_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/admin/growth-db.ts'));

const PAGE_SIZE = 1000;
const MAX_PAGES = 100;
const SEMVER = '^\\d+\\.\\d+\\.\\d+';

type Filter = { column: string; operator: 'eq' | 'match' | 'not.is'; value: string };
type Source = { table: string; key: string; at: string; filters: Filter[] };

const INSTALL_VERSION: Filter = { column: 'ext_version', operator: 'match', value: SEMVER };
const present = (column: string): Filter => ({ column, operator: 'not.is', value: 'null' });
const eventIs = (value: string): Filter => ({ column: 'event', operator: 'eq', value });

const SOURCES: Record<GrowthMetric, Source> = {
  [GrowthMetric.Installs]: { table: 'usage_events', key: 'install_id', at: 'created_at', filters: [INSTALL_VERSION] },
  [GrowthMetric.Devices]: { table: 'usage_events', key: 'device_id', at: 'created_at', filters: [INSTALL_VERSION, present('device_id')] },
  [GrowthMetric.Users]: { table: 'profiles', key: 'id', at: 'created_at', filters: [] },
  [GrowthMetric.Teams]: { table: 'orgs', key: 'id', at: 'created_at', filters: [] },
  [GrowthMetric.RelayShares]: { table: 'share_sessions', key: 'host_user_id', at: 'started_at', filters: [] },
  [GrowthMetric.Collaborations]: { table: 'share_members', key: 'session_id', at: 'joined_at', filters: [] },
  [GrowthMetric.CloudProjects]: { table: 'cloud_projects', key: 'org_id', at: 'created_at', filters: [] },
  [GrowthMetric.FirstEdits]: { table: 'usage_events', key: 'install_id', at: 'created_at', filters: [INSTALL_VERSION, eventIs('first_edit')] },
  [GrowthMetric.SignIns]: { table: 'usage_events', key: 'install_id', at: 'created_at', filters: [INSTALL_VERSION, eventIs('sign_in')] },
  [GrowthMetric.GithubConnections]: { table: 'github_connections', key: 'user_id', at: 'connected_at', filters: [] }
};

type Query = PromiseLike<{ data: Record<string, string>[] | null; error: unknown }> & {
  filter: (column: string, operator: string, value: string) => Query;
  order: (column: string) => Query;
  range: (from: number, to: number) => Query;
};
type Db = { from: (table: string) => { select: (columns: string) => Query } };

const MISSING_COLUMN = '42703';

const isMissingColumn = (error: unknown) => (error as { code?: string } | null)?.code === MISSING_COLUMN;

async function read({ table, key, at, filters }: Source): Promise<Entity[]> {
  if (!GROWTH_USE) {
    throw new Error('admin growth service role use not declared');
  }

  const db = createServiceRoleDb(GROWTH_USE) as unknown as Db;
  const entities: Entity[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const filtered = filters.reduce((query, filter) => query.filter(filter.column, filter.operator, filter.value), db.from(table).select(`${key}, ${at}`));
    const { data, error } = await filtered.order(at).range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (isMissingColumn(error)) {
      return [];
    }
    if (error || data === null) {
      throw error ?? new Error(`${table} returned nothing`);
    }

    entities.push(...data.map((row) => ({ key: row[key], at: row[at] })));
    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  return entities;
}

export const growthPaged: GrowthSource = { firstDays: async (metric) => firstDayCounts(await read(SOURCES[metric])) };

export const growthSql: GrowthSource = sqlGrowth(serviceRpc(GROWTH_USE));

import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { serviceRpc } from './service-rpc';
import { pagedProjects, type ProjectEventRow, type ProjectsSource } from './stats-projects';
import { sqlProjects } from './stats-sql';

const PROJECTS_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/admin/projects-db.ts'));

const PAGE_SIZE = 1000;
const MAX_PAGES = 100;
const SEMVER = '^\\d+\\.\\d+\\.\\d+';
const MISSING_COLUMN_CODES = ['42703', 'PGRST204'];
const EVENTS = ['project_detected', 'opened'];
const NOT_CI = 'ci.is.null,ci.eq.false';

const COLUMNS = [
  'install_id',
  'device_id',
  'event',
  'created_at',
  'editor',
  'os',
  'framework',
  'framework_version',
  'package_manager',
  'monorepo',
  'typescript',
  'size_bucket',
  'repo_name',
  'repo_hash',
  'repo_visibility',
  'repo_host',
  'browser',
  'browser_major',
  'form_factor',
  'viewport_bucket',
  'node_major',
  'cpu_bucket',
  'ram_bucket',
  'host_version'
].join(', ');

type Page = PromiseLike<{ data: ProjectEventRow[] | null; error: { code?: string } | null }>;
type Query = {
  in: (column: string, values: string[]) => Query;
  filter: (column: string, operator: string, value: string) => Query;
  or: (filters: string) => Query;
  order: (column: string) => Query;
  range: (from: number, to: number) => Page;
};
type Db = { from: (table: 'usage_events') => { select: (columns: string) => Query } };

async function events(): Promise<ProjectEventRow[]> {
  if (!PROJECTS_USE) {
    throw new Error('admin projects service role use not declared');
  }

  const db = createServiceRoleDb(PROJECTS_USE) as unknown as Db;
  const rows: ProjectEventRow[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const query = db.from('usage_events').select(COLUMNS).in('event', EVENTS).filter('ext_version', 'match', SEMVER).or(NOT_CI).order('created_at');
    const { data, error } = await query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error && MISSING_COLUMN_CODES.includes(error.code ?? '')) {
      return [];
    }
    if (error || data === null) {
      throw error ?? new Error('usage_events returned nothing');
    }

    rows.push(...data);
    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

export const projectsPaged: ProjectsSource = pagedProjects(events);

export const projectsSql: ProjectsSource = sqlProjects(serviceRpc(PROJECTS_USE));

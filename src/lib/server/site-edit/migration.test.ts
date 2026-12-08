import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OrgAction, rolesThatCan } from '$lib/org-roles';

const SQL = readFileSync('supabase/migrations/20261208150000_site_drafts.sql', 'utf8');
const TABLES = ['site_drafts', 'site_schedules'];

describe.each(TABLES)('%s migration', (table) => {
  it('turns row level security on and hides the table from anon', () => {
    expect(SQL).toContain(`alter table public.${table} enable row level security`);
    expect(SQL).toContain(`revoke all on public.${table} from anon, authenticated`);
  });

  it('has an org_id that cascades with the org', () => {
    expect(SQL).toMatch(new RegExp(`create table if not exists public\\.${table} \\([\\s\\S]*?org_id uuid not null references public\\.orgs \\(id\\) on delete cascade`));
  });

  it('lets only the roles that use Studio read and write', () => {
    expect(SQL).toMatch(new RegExp(`create policy ${table}_read[\\s\\S]*?using \\(org_id in \\(select public\\.auth_studio_org_ids\\(\\)\\)\\)`));
    expect(SQL).toMatch(new RegExp(`create policy ${table}_write[\\s\\S]*?with check \\(org_id in \\(select public\\.auth_studio_org_ids\\(\\)\\)\\)`));
  });
});

describe('site_schedules', () => {
  it('only holds the statuses the runner knows', () => {
    expect(SQL).toContain("status in ('scheduled', 'running', 'published', 'failed', 'cancelled')");
  });

  it('indexes the rows that are due', () => {
    expect(SQL).toMatch(/create index if not exists site_schedules_due_idx on public\.site_schedules \(run_at\) where status = 'scheduled'/);
  });
});

describe('auth_studio_org_ids', () => {
  it('lists the roles the role table lets use Studio', () => {
    const roles = SQL.match(/auth_studio_org_ids\(\)[\s\S]*?role in \(([^)]*)\)/)?.[1].split(',').map((one) => one.trim().replace(/'/g, ''));

    expect(roles?.sort()).toEqual([...rolesThatCan(OrgAction.UseStudio)].sort());
  });
});

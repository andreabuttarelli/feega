import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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

  it('lets members read through auth_org_ids and keeps viewers from writing', () => {
    expect(SQL).toContain(`create policy ${table}_read on public.${table}`);
    expect(SQL).toMatch(new RegExp(`create policy ${table}_write[\\s\\S]*?role <> 'viewer'`));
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

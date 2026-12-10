import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = join(process.cwd(), 'supabase/migrations');

const files = () => readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
const textOf = (file: string) => readFileSync(join(MIGRATIONS, file), 'utf8');
const all = () => files().map(textOf).filter((text) => text.includes('share_')).join('\n');

function lastPolicy(table: string, policy: string): string {
  const created = new RegExp(`create policy\\s+${policy}\\s+on\\s+public\\.${table}[\\s\\S]*?;\\s*(?=\\n\\s*\\n|create |drop |alter |commit)`, 'gi');

  return all().match(created)?.at(-1) ?? '';
}

describe('share table policies as the migrations leave them', () => {
  it.each([
    ['share_comments', 'share_comments_insert'],
    ['share_verdicts', 'share_verdicts_insert'],
    ['share_members', 'share_members_join'],
    ['share_revisions', 'share_revisions_insert']
  ])('%s: %s ties the row to the org of its session, naming the row org column', (table, policy) => {
    const sql = lastPolicy(table, policy);

    expect(sql).not.toBe('');
    expect(sql).toContain(`s.org_id = ${table}.org_id`);
    expect(sql).not.toMatch(/s\.org_id = org_id/);
  });

  it('lets only the author update a comment', () => {
    const sql = lastPolicy('share_comments', 'share_comments_update');

    expect(sql).toContain('author_id = auth.uid()');
    expect(sql).not.toContain('auth_editor_org_ids');
  });

  it('refuses a comment or a verdict from someone the host removed', () => {
    expect(lastPolicy('share_comments', 'share_comments_insert')).toContain('removed_at is not null');
    expect(lastPolicy('share_verdicts', 'share_verdicts_insert')).toContain('removed_at is not null');
  });
});

describe('what a host may rewrite on a session', () => {
  const sql = all();

  it('keeps the terms of a session fixed once it started', () => {
    for (const column of ['expires_at', 'org_id', 'visibility', 'visitor_role', 'host_user_id']) {
      expect(sql).toMatch(new RegExp(`new\\.${column} is distinct from old\\.${column}`));
    }
    expect(sql).toMatch(/create trigger share_sessions_lock_terms[\s\S]*?on public\.share_sessions/i);
  });

  it('never reopens a closed session', () => {
    expect(sql).toMatch(/old\.status = 'closed' and new\.status = 'live'/);
  });

  it('keeps the author, session and org of a comment fixed', () => {
    for (const column of ['author_id', 'session_id', 'org_id']) {
      expect(sql).toMatch(new RegExp(`new\\.${column} is distinct from old\\.${column}`));
    }
    expect(sql).toMatch(/create trigger share_comments_lock_identity[\s\S]*?on public\.share_comments/i);
  });
});

describe('the newest share migration', () => {
  it('sets lock and statement timeouts like the others', () => {
    const newest = files().filter((f) => f.includes('share_rls')).at(-1) ?? '';

    expect(newest).not.toBe('');
    expect(textOf(newest)).toMatch(/set local lock_timeout/);
    expect(textOf(newest)).toMatch(/set local statement_timeout/);
  });
});

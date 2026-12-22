import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { exportAccount } from './export-account';

const USER = 'user-1';
const ORG = 'org-1';

const SECRET_COLUMNS = ['token_hash', 'sealed_grant', 'access_hash', 'refresh_hash', 'lock_hash', 'key_hash', 'pairing_code', 'tokens_sealed', 'other_holders', 'connected_account_id'];

type Query = { table: string; columns: string; filters: [string, unknown][] };

function recordingDb() {
  const queries: Query[] = [];
  const db = {
    from(table: string) {
      const query: Query = { table, columns: '', filters: [] };
      queries.push(query);
      const result = () => Promise.resolve({ data: table === 'orgs_members' ? [{ org_id: ORG, role: 'owner' }] : [], error: null });
      const chain = {
        select: (columns: string) => ((query.columns = columns), chain),
        eq: (column: string, value: unknown) => (query.filters.push([column, value]), chain),
        in: (column: string, value: unknown) => (query.filters.push([column, value]), chain),
        then: (resolve: (value: unknown) => unknown) => resolve(result())
      };
      return chain;
    }
  };
  return { db: db as unknown as SupabaseClient, queries };
}

describe('account export', () => {
  it.each(['sites', 'siteDrafts', 'siteEntryDrafts', 'siteSchedules', 'shares', 'shareSessions', 'hosts', 'connectedApps', 'connectedAccounts', 'githubLink', 'cloudSessions'])('holds %s', async (key) => {
    const { db } = recordingDb();

    const out = await exportAccount(db, USER);

    expect(Array.isArray((out as unknown as Record<string, unknown>)[key])).toBe(true);
  });

  it('never selects a secret column', async () => {
    const { db, queries } = recordingDb();

    await exportAccount(db, USER);

    const selected = queries.map((q) => q.columns).join(',');
    for (const secret of SECRET_COLUMNS) {
      expect(selected).not.toContain(secret);
    }
  });

  it('never selects every column of a table it adds', async () => {
    const { db, queries } = recordingDb();

    await exportAccount(db, USER);

    const added = queries.filter((q) => ['hosts', 'github_connections', 'mcp_oauth_grants', 'page_shares', 'cloud_sandboxes'].includes(q.table));
    expect(added.length).toBeGreaterThan(0);
    added.forEach((q) => expect(q.columns).not.toBe('*'));
  });

  it.each([
    ['site_drafts', 'updated_by'],
    ['site_entry_drafts', 'updated_by'],
    ['site_schedules', 'created_by'],
    ['page_shares', 'owner_user_id'],
    ['hosts', 'owner_user_id'],
    ['mcp_oauth_grants', 'user_id'],
    ['github_connections', 'user_id'],
    ['cloud_sandboxes', 'created_by']
  ])('keeps only the person\'s own rows of %s', async (table, column) => {
    const { db, queries } = recordingDb();

    await exportAccount(db, USER);

    const query = queries.find((q) => q.table === table);
    expect(query?.filters).toContainEqual([column, USER]);
  });

  it('leaves out other holders of a team GitHub link', async () => {
    const { db, queries } = recordingDb();

    await exportAccount(db, USER);

    const query = queries.find((q) => q.table === 'org_github_connections');
    expect(query?.filters).toContainEqual(['connected_by', USER]);
  });
});

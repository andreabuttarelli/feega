import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

export type AccountExport = {
  exportedAt: string;
  profile: Row | null;
  memberships: Row[];
  orgs: Row[];
  projects: Row[];
  chatMessages: Row[];
  creditLedger: Row[];
  sites: Row[];
  siteDrafts: Row[];
  siteEntryDrafts: Row[];
  siteSchedules: Row[];
  shares: Row[];
  shareSessions: Row[];
  hosts: Row[];
  connectedApps: Row[];
  connectedAccounts: Row[];
  githubLink: Row[];
  teamGithubLinks: Row[];
  cloudSessions: Row[];
};

type OwnKey = 'siteDrafts' | 'siteEntryDrafts' | 'siteSchedules' | 'shares' | 'shareSessions' | 'hosts' | 'connectedApps' | 'connectedAccounts' | 'githubLink' | 'teamGithubLinks' | 'cloudSessions';

type OwnSection = { key: OwnKey; table: string; columns: string; ownerColumn: string };

const OWN_SECTIONS: OwnSection[] = [
  { key: 'siteDrafts', table: 'site_drafts', columns: 'org_id, origin, route, kind, field_key, original, text, status, updated_at', ownerColumn: 'updated_by' },
  { key: 'siteEntryDrafts', table: 'site_entry_drafts', columns: 'org_id, origin, path, op, text, updated_at', ownerColumn: 'updated_by' },
  { key: 'siteSchedules', table: 'site_schedules', columns: 'id, org_id, origin, surface, status, run_at, snapshot, error, created_at, started_at, finished_at', ownerColumn: 'created_by' },
  { key: 'shares', table: 'page_shares', columns: 'id, org_id, title, html, created_at, revoked_at', ownerColumn: 'owner_user_id' },
  { key: 'shareSessions', table: 'share_sessions', columns: 'id, org_id, project_name, status, visibility, visitor_role, started_at, closed_at', ownerColumn: 'host_user_id' },
  { key: 'hosts', table: 'hosts', columns: 'id, org_id, project_id, name, kind, platform, version, shared, remote_enabled, created_at, paired_at, last_seen_at, revoked_at', ownerColumn: 'owner_user_id' },
  { key: 'connectedApps', table: 'mcp_oauth_grants', columns: 'client_id, resource, created_at, access_expires_at, refresh_expires_at', ownerColumn: 'user_id' },
  { key: 'connectedAccounts', table: 'user_connected_accounts', columns: 'org_id, toolkit, account_label, status, created_at, updated_at', ownerColumn: 'user_id' },
  { key: 'githubLink', table: 'github_connections', columns: 'login, avatar_url, github_user_id, installation_ids, connected_at, updated_at', ownerColumn: 'user_id' },
  { key: 'teamGithubLinks', table: 'org_github_connections', columns: 'org_id, login, avatar_url, github_user_id, installation_ids, connected_at, updated_at', ownerColumn: 'connected_by' },
  { key: 'cloudSessions', table: 'cloud_sandboxes', columns: 'id, org_id, project_id, repo, provider, region, state, created_at, started_at, stopped_at, failed_stage', ownerColumn: 'created_by' }
];

const OWNER = 'owner';

async function rows(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row[]> {
  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }
  return (data as Row[] | null) ?? [];
}

export async function exportAccount(db: SupabaseClient, userId: string): Promise<AccountExport> {
  const [profile] = await rows(db.from('profiles').select('*').eq('id', userId));
  const memberships = await rows(db.from('orgs_members').select('org_id, role, created_at').eq('user_id', userId));
  const orgIds = memberships.map((m) => String(m.org_id));
  const ownedOrgIds = memberships.filter((m) => m.role === OWNER).map((m) => String(m.org_id));

  const own = await Promise.all(OWN_SECTIONS.map(async (section) => [section.key, await rows(db.from(section.table).select(section.columns).eq(section.ownerColumn, userId))] as const));

  return {
    ...(Object.fromEntries(own) as Pick<AccountExport, OwnKey>),
    sites: await rows(db.from('org_sites').select('org_id, origin, repo, branch, root, publish_policy, updated_at').in('org_id', orgIds)),
    exportedAt: new Date().toISOString(),
    profile: profile ?? null,
    memberships,
    orgs: await rows(db.from('orgs').select('id, name, slug, created_at').in('id', orgIds)),
    projects: await rows(db.from('projects').select('id, org_id, name, slug, created_at').in('org_id', orgIds)),
    chatMessages: await rows(db.from('chat_messages').select('*').eq('actor_id', userId)),
    creditLedger: await rows(db.from('credit_ledger').select('*').in('org_id', ownedOrgIds))
  };
}

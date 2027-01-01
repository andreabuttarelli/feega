import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsageKind, type PersonUsage } from '$lib/server/ai-credits/usage-by-person';

const ME = 'user-me';
const OTHER = 'user-other';
const PROJ_A = 'proj-a';

type Facts = {
  bearerError: Response | null;
  visible: boolean;
  role: string | null;
  rows: PersonUsage[];
  sinceSeen: number | null;
};

const facts = vi.hoisted(() => ({ bearerError: null, visible: true, role: 'owner', rows: [], sinceSeen: null }) as Facts);

const tableOf = (table: string) => {
  const rows: Record<string, () => unknown> = {
    orgs: () => (facts.visible ? { id: 'org-1' } : null),
    orgs_members: () => (facts.role ? { role: facts.role } : null)
  };
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.maybeSingle = async () => ({ data: rows[table]?.() ?? null, error: null });

  return chain;
};

vi.mock('$lib/server/api/bearer-page', () => ({
  ORG_PARAM: 'org',
  bearerOf: async () => facts.bearerError ?? { db: { from: tableOf }, user: { id: ME } }
}));
vi.mock('$lib/server/ai-credits/ledger-db', () => ({
  usageDb: () => ({ rpc: async () => ({ data: [], error: null }) })
}));
vi.mock('$lib/server/ai-credits/usage-by-person', async (importOriginal) => {
  const actual = await importOriginal<typeof import('$lib/server/ai-credits/usage-by-person')>();

  return {
    ...actual,
    usageByPerson: async (_db: unknown, _orgId: string, sinceMs: number) => {
      facts.sinceSeen = sinceMs;

      return facts.rows;
    }
  };
});

import { GET } from './+server';

const call = async (query = 'org=org-1') => {
  const url = new URL(`https://feega.test/api/v1/billing/usage?${query}`);

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });
};

beforeEach(() => {
  Object.assign(facts, {
    bearerError: null,
    visible: true,
    role: 'owner',
    rows: [
      { person: ME, project: PROJ_A, kind: UsageKind.Ai, millicredits: 1000 },
      { person: OTHER, project: PROJ_A, kind: UsageKind.Cloud, millicredits: 500 }
    ],
    sinceSeen: null
  });
});

describe('GET /api/v1/billing/usage', () => {
  it('returns the bearer failure when unauthenticated', async () => {
    facts.bearerError = Response.json({ error: 'missing_bearer' }, { status: 401 });

    const response = await call();

    expect(response.status).toBe(401);
  });

  it('requires the org parameter', async () => {
    const response = await call('');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'missing_org' });
  });

  it('rejects a non member the same as an unknown team', async () => {
    facts.visible = false;
    facts.role = null;

    const response = await call();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'no_organization' });
  });

  it('rejects an invalid since parameter', async () => {
    const response = await call('org=org-1&since=not-a-date');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_since' });
  });

  it('lets an owner see every member usage row', async () => {
    facts.role = 'owner';

    const { data } = await (await call('org=org-1&since=2026-12-01T00:00:00.000Z')).json();

    expect(data.usage).toEqual(facts.rows);
    expect(facts.sinceSeen).toBe(Date.parse('2026-12-01T00:00:00.000Z'));
  });

  it('lets an admin see every member usage row', async () => {
    facts.role = 'admin';

    const { data } = await (await call()).json();

    expect(data.usage).toEqual(facts.rows);
  });

  it.each(['developer', 'content_editor', 'viewer'])('limits a %s to only their own usage rows', async (role) => {
    facts.role = role;

    const { data } = await (await call()).json();

    expect(data.usage).toEqual([{ person: ME, project: PROJ_A, kind: UsageKind.Ai, millicredits: 1000 }]);
  });
});

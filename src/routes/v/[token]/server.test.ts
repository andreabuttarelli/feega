import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';

const mocks = vi.hoisted(() => ({ db: null as unknown }));

vi.mock('$lib/server/page-shares/public-db', () => ({ pageShareDb: () => mocks.db }));

import { createShare } from '$lib/server/page-shares/page-shares';
import { GET } from './+server';

const open = (token: string) => GET({ params: { token } } as never);

async function shared(html = '<p>Q4</p>') {
  const db: FakeDb = fakeDb();
  mocks.db = db;
  const made = (await createShare(db, { orgId: 'o', userId: 'ada', title: 'Q4 report', html })) as { token: string };

  return { db, token: made.token };
}

beforeEach(() => {
  mocks.db = fakeDb();
});

describe('GET /v/:token', () => {
  it('serves the snapshot as a page nobody can run code in, and nobody can index', async () => {
    const { token } = await shared('<script>alert(1)</script><p>Q4</p>');

    const response = await open(token);
    const csp = response.headers.get('content-security-policy') ?? '';

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('sandbox');
    expect(csp).not.toContain('allow-scripts');
    expect(csp).toContain("form-action 'none'");
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toContain('<p>Q4</p>');
  });

  it('answers 404 for a token that was never made', async () => {
    expect((await open('nope')).status).toBe(404);
  });

  it('answers 404 once the owner revoked the link', async () => {
    const { db, token } = await shared();
    db.tables.page_shares[0].revoked_at = '2026-12-20T00:00:00Z';

    expect((await open(token)).status).toBe(404);
  });
});

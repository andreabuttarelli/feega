import { describe, expect, it, vi } from 'vitest';

vi.mock('./free-org-limit', () => ({ assertFreeOrgLimit: async () => undefined }));
vi.mock('$lib/server/analytics', () => ({ orgIdentify: () => undefined }));

import { createFirstOrgWith } from './bootstrap';

function fakeDb() {
  const writes: string[] = [];
  const chain = (table: string, result: unknown) => {
    const link: Record<string, unknown> = {};
    for (const name of ['select', 'eq', 'limit', 'delete']) {
      link[name] = () => link;
    }
    link.insert = () => {
      writes.push(table);

      return link;
    };
    link.single = async () => ({ data: result, error: null });
    link.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });

    return link;
  };

  return { writes, db: { from: (table: string) => chain(table, { id: 'org-1', slug: 'acme' }) } };
}

describe('a new team', () => {
  it('starts with no credits of any kind', async () => {
    const { db, writes } = fakeDb();

    await createFirstOrgWith(db as never, { userId: 'user-1', name: 'Acme' });

    expect(writes).not.toContain('credit_ledger');
  });
});

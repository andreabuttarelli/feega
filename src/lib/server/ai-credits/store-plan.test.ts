import { describe, expect, it } from 'vitest';
import type { Db } from '$lib/server/db/client';
import { storePlanActive } from './store-plan';

function ledger(rows: unknown[]) {
  const asked: [string, unknown][] = [];
  const query: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'like', 'gt', 'limit']) {
    query[name] = (...args: unknown[]) => {
      asked.push([name, args.slice(0, 2)]);

      return name === 'limit' ? Promise.resolve({ data: rows, error: null }) : query;
    };
  }

  return { db: { from: () => query } as unknown as Db, asked };
}

describe('storePlanActive', () => {
  it('looks only at monthly grants of the app stores that have not ended', async () => {
    const { db, asked } = ledger([{ id: 1 }]);

    expect(await storePlanActive(db, 'org-1')).toBe(true);
    expect(asked).toContainEqual(['like', ['stripe_invoice_id', 'rc:%']]);
    expect(asked).toContainEqual(['eq', ['source', 'monthly_credits']]);
    expect(asked.find(([name]) => name === 'gt')?.[1]).toEqual(['expires_at', expect.any(String)]);
  });

  it('is false when no such grant is left, so the web plan can start the day the store plan ends', async () => {
    expect(await storePlanActive(ledger([]).db, 'org-1')).toBe(false);
  });
});

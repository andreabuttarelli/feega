import { describe, expect, it } from 'vitest';
import { CODE_TTL_S, hashOf, issueCode, redeemCode, type CodeRow, type CodeStore } from './session-code';

const NOW = 1_800_000_000_000;
const TARGET = 'https://abcdefghij.feega.cloud/__feega/auth?token=ticket';

function memoryStore(): CodeStore & { rows: CodeRow[] } {
  const rows: CodeRow[] = [];

  return {
    rows,
    async put(row) {
      rows.push({ ...row });
    },
    async take(hash) {
      const row = rows.find((one) => one.hash === hash && !one.used);
      if (!row) {
        return null;
      }

      row.used = true;

      return { ...row };
    }
  };
}

const issue = (store: CodeStore, userId = 'ada') => issueCode(store, { userId, orgId: 'org-1', target: TARGET, nowMs: NOW });

describe('mobile session code', () => {
  it('opens once and then never again', async () => {
    const store = memoryStore();
    const code = await issue(store);

    expect(await redeemCode(store, code, NOW + 1000)).toBe(TARGET);
    expect(await redeemCode(store, code, NOW + 2000)).toBeNull();
  });

  it('lasts 60 seconds', async () => {
    const store = memoryStore();
    const code = await issue(store);

    expect(CODE_TTL_S).toBe(60);
    expect(await redeemCode(store, code, NOW + 61_000)).toBeNull();
  });

  it('is bound to the person who asked and keeps only a hash', async () => {
    const store = memoryStore();
    const code = await issue(store, 'ada');

    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]).toMatchObject({ userId: 'ada', orgId: 'org-1', hash: hashOf(code) });
    expect(JSON.stringify(store.rows)).not.toContain(code);
  });

  it('does not open a code nobody issued', async () => {
    expect(await redeemCode(memoryStore(), 'made-up', NOW)).toBeNull();
  });

  it('gives each request its own code', async () => {
    const store = memoryStore();

    expect(await issue(store)).not.toBe(await issue(store));
  });
});

import { describe, expect, it } from 'vitest';
import { connectionOf, githubVault } from './github-connections';

type Call = { table: string; op: string; args: unknown[] };

function fakeClient(rows: Record<string, unknown>[] | Record<string, unknown> | null, calls: Call[] = []) {
  const chain = (table: string, op: string, first: unknown[]): any => {
    calls.push({ table, op, args: first });
    const link: any = {
      eq: (...args: unknown[]) => (calls.push({ table, op: 'eq', args }), link),
      select: (...args: unknown[]) => (calls.push({ table, op: 'select', args }), link),
      maybeSingle: async () => ({ data: rows, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null })
    };
    return link;
  };

  return {
    from: (table: string) => ({
      select: (...args: unknown[]) => chain(table, 'select', args),
      upsert: (...args: unknown[]) => chain(table, 'upsert', args),
      update: (...args: unknown[]) => chain(table, 'update', args),
      delete: (...args: unknown[]) => chain(table, 'delete', args)
    })
  };
}

const ROW = { github_user_id: 42, login: 'ada', avatar_url: 'https://a/x.png', installation_ids: [7, 9] };

describe('connectionOf', () => {
  it('maps the row of the signed-in user and never asks for the sealed grant', async () => {
    const calls: Call[] = [];
    const found = await connectionOf(fakeClient(ROW, calls) as never, 'user-1');

    expect(found).toEqual({ githubUserId: 42, login: 'ada', avatar: 'https://a/x.png', installationIds: [7, 9] });
    const columns = String(calls.find((c) => c.op === 'select')?.args[0]);
    expect(columns).not.toContain('sealed_grant');
  });

  it('is null when the user has not connected', async () => {
    expect(await connectionOf(fakeClient(null) as never, 'user-1')).toBeNull();
  });
});

describe('githubVault', () => {
  const vault = (rows: any, calls: Call[] = []) => githubVault(() => fakeClient(rows, calls) as never);

  it('hands back the sealed grant of that user only', async () => {
    const calls: Call[] = [];

    expect(await vault({ sealed_grant: 'sealed' }, calls).sealedGrantOf('user-1')).toBe('sealed');
    expect(calls.find((c) => c.op === 'eq')?.args).toEqual(['user_id', 'user-1']);
  });

  it('saves one row per user, keyed by user id', async () => {
    const calls: Call[] = [];
    await vault(null, calls).save('user-1', { githubUserId: 42, login: 'ada', avatar: 'a', installationIds: [7] }, 'sealed');

    const upsert = calls.find((c) => c.op === 'upsert');
    expect(upsert?.args[0]).toMatchObject({ user_id: 'user-1', github_user_id: 42, login: 'ada', avatar_url: 'a', installation_ids: [7], sealed_grant: 'sealed' });
    expect(upsert?.args[1]).toEqual({ onConflict: 'user_id' });
  });

  it('removes the row of that user', async () => {
    const calls: Call[] = [];
    await vault(null, calls).remove('user-1');

    expect(calls.map((c) => c.op)).toEqual(['delete', 'eq']);
  });

  it('lists the installations of that user', async () => {
    expect(await vault({ installation_ids: [7, 9] }).installationIdsOf('user-1')).toEqual([7, 9]);
    expect(await vault(null).installationIdsOf('user-1')).toEqual([]);
  });
});

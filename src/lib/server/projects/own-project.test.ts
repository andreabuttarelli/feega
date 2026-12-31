import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, env: {} as Record<string, string>, role: 'developer' }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: 'ada', email: 'ada@feega.app' }, orgId: 'org-1' } })
}));

vi.mock('./who', () => ({ whoIs: async () => ({ id: 'ada', name: 'Ada' }) }));

import type { SupabaseClient } from '@supabase/supabase-js';
import { POST } from '../../../routes/api/v1/projects/own/+server';
import { createOwnProject } from './own-project';

type Row = { id: string; org_id: string; name: string; repo: string | null; created_by: string; last_opened_at: string };

function ownDb() {
  const rows: Row[] = [];
  let seq = 0;

  const db = {
    from: (table: string) => {
      if (table === 'orgs_members') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { role: mocks.role }, error: null })
              })
            })
          })
        };
      }

      return {
        insert: (value: Omit<Row, 'id'>) => ({
          select: () => ({
            single: async () => {
              const taken = rows.some((row) => row.repo === null && value.repo === null && row.org_id === value.org_id && row.created_by === value.created_by && row.name === value.name);
              if (taken) {
                return { data: null, error: { code: '23505', message: 'duplicate key value' } };
              }
              const row = { ...value, id: `p-${++seq}` };
              rows.push(row);

              return { data: { id: row.id }, error: null };
            }
          })
        })
      };
    }
  };

  return { db: db as unknown as SupabaseClient, rows };
}

const requestOf = (body: unknown) =>
  new Request('https://oh.feega.app/api/v1/projects/own', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });

beforeEach(() => {
  mocks.role = 'developer';
  delete mocks.env.CLOUD_OWN_PROJECTS;
});

describe('createOwnProject', () => {
  it('inserts a team_projects row with repo null and adds a number on duplicate names', async () => {
    const { db, rows } = ownDb();
    const who = { id: 'ada', name: 'Ada' };
    const now = new Date('2026-12-31T12:00:00Z');

    const first = await createOwnProject(db, 'org-1', who, 'shop', now);
    const second = await createOwnProject(db, 'org-1', who, 'shop', now);
    const third = await createOwnProject(db, 'org-1', who, 'shop', now);

    expect(new Set([first, second, third]).size).toBe(3);
    expect(rows.map((row) => [row.name, row.repo])).toEqual([
      ['shop', null],
      ['shop 2', null],
      ['shop 3', null]
    ]);
  });
});

describe('POST /api/v1/projects/own', () => {
  it('answers 404 when CLOUD_OWN_PROJECTS is off', async () => {
    mocks.db = ownDb().db;

    const response = await POST({ request: requestOf({ name: 'shop' }) } as never);

    expect(response.status).toBe(404);
  });

  it('trims the name and validates 1 to 80 characters', async () => {
    mocks.env.CLOUD_OWN_PROJECTS = '1';
    const made = ownDb();
    mocks.db = made.db;

    expect((await POST({ request: requestOf({ name: '   ' }) } as never)).status).toBe(400);
    expect((await POST({ request: requestOf({ name: 'a'.repeat(81) }) } as never)).status).toBe(400);
    expect((await POST({ request: requestOf({ name: 42 }) } as never)).status).toBe(400);

    const created = await POST({ request: requestOf({ name: '  My App  ' }) } as never);
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ id: 'p-1' });
    expect(made.rows[0].name).toBe('My App');
    expect(made.rows[0].repo).toBeNull();
  });
});

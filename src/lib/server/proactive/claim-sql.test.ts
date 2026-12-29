import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20261229100000_proactive_wake.sql');
const ORG = '11111111-1111-4111-8111-111111111111';
const NOON = '2026-12-29T12:00:00Z';
const SINCE = '2026-12-28T12:00:00Z';
const MONTH = '2026-12-01T00:00:00Z';
const id = (at: number) => `22222222-2222-4222-8222-${String(at).padStart(12, '0')}`;

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create table public.orgs (id uuid primary key);
  create table public.team_projects (id uuid primary key);
  insert into public.orgs values ('${ORG}');
`;

const db = new PGlite();

const project = async (at: number) => {
  await db.query('insert into public.team_projects values ($1)', [id(at)]);
  await db.query(`insert into public.proactive_projects (project_id, org_id, state) values ($1, $2, '{}')`, [id(at), ORG]);
};

const run = async (at: number) => {
  const { rows } = await db.query<{ id: string }>(`insert into public.proactive_runs (project_id, org_id, dedupe_key, kind, state, agent, woke_by) values ($1, $2, 'k', 'work', 'waiting', 'a', 'x') returning id`, [id(at), ORG]);

  return rows[0].id;
};

const claim = async (runId: string, projectCredits = 300000, teamCredits = 1000000) => (await db.query<{ ok: boolean }>('select public.proactive_claim_run($1, $2, $3, 3, 10, 45, 120, 15, 300000, 1000000, 100000, $4, $5, $6, 57000, 1000) as ok', [runId, NOON, SINCE, MONTH, projectCredits, teamCredits])).rows[0].ok;

const look = async (at: number, slot: string) => (await db.query<{ ok: boolean }>('select public.proactive_claim_look($1, $2, $3, $4, $5, 20, 60, $6, 300000, 1000000, 57000, 1000) as ok', [ORG, id(at), NOON, slot, SINCE, MONTH])).rows[0].ok;

beforeAll(async () => {
  await db.exec(STUBS);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  for (let at = 0; at < 10; at++) {
    await project(at);
  }
});

describe('the claims of the clock', () => {
  it('counts runs from the moment they are claimed against the team cap', async () => {
    const claimed = [];
    for (let at = 0; at < 10; at++) {
      claimed.push(await claim(await run(at)));
    }

    expect(claimed.filter(Boolean)).toHaveLength(8);
  });

  it('gives one look per project and time slot', async () => {
    expect([await look(0, 'check:1'), await look(0, 'check:1'), await look(0, 'check:2')]).toEqual([true, false, true]);
  });
});

describe('the money of the month in SQL', () => {
  it('lets only one of two runs take the last room of the project', async () => {
    await db.exec('delete from public.proactive_runs; delete from public.proactive_looks');
    await project(20);
    await project(21);
    const first = await run(20);
    const second = await run(21);
    const { rows } = await db.query<{ team: string }>(`select team from public.proactive_month($1, $2, $3, 57000, 1000)`, [ORG, id(20), MONTH]);
    const room = Number(rows[0].team) + 57000;

    const claimed = await Promise.all([claim(first, 300000, room), claim(second, 300000, room)]);

    expect(claimed.filter(Boolean)).toHaveLength(1);
  });

  it('keeps the reserve of a working run out of what a look may spend', async () => {
    await db.exec('delete from public.proactive_runs; delete from public.proactive_looks');
    await project(25);
    const working = await run(25);
    await db.query(`update public.proactive_runs set state = 'running' where id = $1`, [working]);
    const { rows } = await db.query<{ ok: boolean }>('select public.proactive_claim_look($1, $2, $3, $4, $5, 20, 60, $6, 57500, 1000000, 57000, 1000) as ok', [ORG, id(25), NOON, 'check:25', SINCE, MONTH]);

    expect(rows[0].ok).toBe(false);
  });

  it('refuses an AI request past the reserve of the run and keeps the real charge', async () => {
    await project(30);
    const held = await run(30);
    const hold = async (request: string, millicredits: number) => (await db.query<{ ok: boolean }>('select public.proactive_hold_ai($1, $2, $3, 50000) as ok', [held, request, millicredits])).rows[0].ok;

    expect(await Promise.all([hold('a', 30000), hold('b', 30000)])).toEqual([true, false]);
    await db.query(`select public.proactive_settle_ai('a', 2000)`);

    expect(await hold('c', 48000)).toBe(true);
    expect((await db.query<{ ai_spent: number }>('select ai_spent from public.proactive_runs where id = $1', [held])).rows[0].ai_spent).toBeGreaterThanOrEqual(2000);
  });
});

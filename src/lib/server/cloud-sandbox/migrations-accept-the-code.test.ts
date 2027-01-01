import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MachineSize } from '$lib/machine-rates';
import type { TurnRole } from '$lib/server/cloud-chats/ports';
import { loadSchema } from '../../../../scripts/pglite-schema.mjs';
import { Subject } from './anomaly';
import { ProviderKind } from './provider';
import { SandboxState } from './states';

const ORG = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';
const SCHEMA_LOAD_TIMEOUT_MS = 120_000;
const PROVIDERS_MIGRATION = join(process.cwd(), 'supabase/migrations/20261228110000_cloud_sandbox_providers.sql');
const SWITCH_ON_BY_HAND = join(process.cwd(), 'docs/runbooks/agent37-switch-on.sql');

const values = (enumeration: Record<string, string>): string[] => Object.values(enumeration);

const TURN_ROLES: Record<TurnRole, string> = { user: 'user', assistant: 'assistant' };

const WRITTEN_BY_CODE: Record<string, string[]> = {
  'cloud_sandboxes.provider': values(ProviderKind),
  'cloud_sandboxes.size': values(MachineSize),
  'cloud_sandboxes.state': values(SandboxState),
  'cloud_machine_projects.state': values(SandboxState),
  'cloud_sandbox_flags.subject_kind': values(Subject),
  'cloud_chat_turns.role': Object.values(TURN_ROLES)
};

const TEXT_FROM_THE_PROVIDER = ['cloud_sandbox_sessions.stop_reason'];

type Allowed = { column: string; values: string[] };

const ANY_OF = /^CHECK \(\((\w+) = ANY \(ARRAY\[(.*)\]\)\)\)$/;
const EQUAL_TO = /^CHECK \(\((\w+) = ('.*'::text)\)\)$/;

function allowedBy(definition: string): Allowed | null {
  const found = definition.match(ANY_OF) ?? definition.match(EQUAL_TO);
  if (!found) {
    return null;
  }

  return { column: found[1], values: [...found[2].matchAll(/'([^']*)'::text/g)].map((one) => one[1]) };
}

let db: PGlite;
let allowed: Map<string, string[]>;
let projects = 0;

async function readAllowed(): Promise<Map<string, string[]>> {
  const { rows } = await db.query<{ table: string; definition: string }>(
    `select c.conrelid::regclass::text as "table", pg_get_constraintdef(c.oid) as definition from pg_constraint c where c.contype = 'c' and c.conrelid::regclass::text like 'cloud\\_%'`
  );
  const found = new Map<string, string[]>();
  for (const { table, definition } of rows) {
    const one = allowedBy(definition);
    if (one) {
      found.set(`${table}.${one.column}`, one.values);
    }
  }

  return found;
}

async function insertSandbox(provider: string, state: string) {
  projects += 1;
  const repo = `acme/site-${projects}`;
  const project = (await db.query<{ id: string }>(`insert into public.team_projects (org_id, name, repo, created_by) values ($1, $2, $3, $4) returning id`, [ORG, `p${projects}`, repo, USER])).rows[0].id;

  return db.query(
    `insert into public.cloud_sandboxes (org_id, project_id, provider, state, provider_name, region, repo, host_version, created_by) values ($1, $2, $3, $4, $5, 'eu', $6, 'feega@0.9.1', $7)`,
    [ORG, project, provider, state, `fs-test-${projects}`, repo, USER]
  );
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto, uuid_ossp } });
  await loadSchema(db);
  await db.exec(`insert into auth.users (id) values ('${USER}'); insert into public.profiles (id, email) values ('${USER}', 'u@feega.test'); insert into public.orgs (id, name, slug) values ('${ORG}', 'Acme', 'acme')`);
  allowed = await readAllowed();
}, SCHEMA_LOAD_TIMEOUT_MS);

afterAll(() => db.close());

describe('the migrations alone accept what the code writes to the cloud tables', () => {
  it('leaves no enumerated column of a cloud table without a list of what the code writes', () => {
    const known = new Set([...Object.keys(WRITTEN_BY_CODE), ...TEXT_FROM_THE_PROVIDER]);

    expect([...allowed.keys()].filter((column) => !known.has(column))).toEqual([]);
  });

  it.each(Object.entries(WRITTEN_BY_CODE))('lets %s take every value the code writes', (column, written) => {
    expect(allowed.has(column)).toBe(true);
    expect(written.filter((value) => !allowed.get(column)?.includes(value))).toEqual([]);
  });

  it.each(values(ProviderKind))('stores a sandbox of the %s provider', async (provider) => {
    await expect(insertSandbox(provider, SandboxState.Creating)).resolves.toBeDefined();
  });

  it.each(values(SandboxState))('stores a sandbox in the %s state', async (state) => {
    await expect(insertSandbox(ProviderKind.Vercel, state)).resolves.toBeDefined();
  });

  it('has the table of tarball tickets the Agent37 machines need', async () => {
    const { rows } = await db.query<{ present: boolean }>(`select to_regclass('public.cloud_tarball_tickets') is not null as present`);

    expect(rows[0].present).toBe(true);
  });

  it('changes nothing where the switch-on SQL was already applied by hand, and runs twice', async () => {
    const sandboxes = (await db.query<{ n: number }>(`select count(*)::int as n from public.cloud_sandboxes`)).rows;

    await db.exec(readFileSync(SWITCH_ON_BY_HAND, 'utf8'));
    await db.exec(readFileSync(PROVIDERS_MIGRATION, 'utf8'));
    await db.exec(readFileSync(PROVIDERS_MIGRATION, 'utf8'));

    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.cloud_sandboxes`)).rows).toEqual(sandboxes);
    await expect(insertSandbox(ProviderKind.Agent37, SandboxState.Running)).resolves.toBeDefined();
  });

  it('leaves the constraint untouched when it already allows agent37', async () => {
    const oidOf = async () => (await db.query<{ oid: number }>(`select oid::int from pg_constraint where conname = 'cloud_sandboxes_provider_check'`)).rows[0].oid;
    const before = await oidOf();

    await db.exec(readFileSync(PROVIDERS_MIGRATION, 'utf8'));

    expect(await oidOf()).toBe(before);
  });
});

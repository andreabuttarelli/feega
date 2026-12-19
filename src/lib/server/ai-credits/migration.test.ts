import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SQL = readFileSync('supabase/migrations/20261213130000_org_ai_keys.sql', 'utf8');
const FUNCTIONS = ['org_ai_key_save(uuid, text, text)', 'org_ai_key_find(uuid)'];

describe('org_ai_keys migration', () => {
  it('sets lock and statement timeouts', () => {
    expect(SQL).toMatch(/set local lock_timeout/);
    expect(SQL).toMatch(/set local statement_timeout/);
  });

  it('turns row level security on and grants clients nothing', () => {
    expect(SQL).toMatch(/alter table public\.org_ai_keys enable row level security/);
    expect(SQL).toMatch(/revoke all on public\.org_ai_keys from anon, authenticated/);
    expect(SQL).not.toMatch(/grant (all|select|insert|update|delete)[^;]*org_ai_keys/i);
  });

  it('keeps the hash in the table and the key in the vault only', () => {
    const table = SQL.slice(SQL.indexOf('create table'), SQL.indexOf(');'));

    expect(table).toMatch(/key_hash text not null/);
    expect(table).toMatch(/secret_id uuid not null/);
    expect(table).not.toMatch(/\bkey text|ciphertext|value/i);
  });

  it('is one key per org, removed with the org', () => {
    expect(SQL).toMatch(/org_id uuid primary key references public\.orgs \(id\) on delete cascade/);
  });

  it.each(FUNCTIONS)('runs %s as definer with an empty search_path', (signature) => {
    const body = SQL.slice(SQL.indexOf(`function public.${signature.split('(')[0]}`));

    expect(body.slice(0, body.indexOf('$$;'))).toMatch(/security definer\s+set search_path = ''|set search_path = ''\s+stable/);
  });

  it.each(FUNCTIONS)('grants %s to service_role only', (signature) => {
    expect(SQL).toContain(`revoke all on function public.${signature} from public, anon, authenticated`);
    expect(SQL).toContain(`grant execute on function public.${signature} to service_role`);
  });
});

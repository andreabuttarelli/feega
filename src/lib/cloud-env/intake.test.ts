import { describe, expect, it } from 'vitest';
import { Kind } from './keys';
import { Refusal, intakeOf, saveLabel, tickedOf, type Source } from './intake';

const WANTED = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY'];
const NEEDED = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY'];

const file = (name: string, text: string): Source => ({ name, text });

describe('reading dropped files', () => {
  it('keeps only the names this site uses, the ones it needs to start first', () => {
    const read = intakeOf([file('.env', ['STRIPE_SECRET_KEY=sk_test_1', 'UNRELATED=1', 'PUBLIC_SUPABASE_ANON_KEY=anon', 'PUBLIC_SUPABASE_URL=https://a.supabase.co'].join('\n'))], WANTED, NEEDED);

    expect(read).toMatchObject({ ok: true });
    expect(read.ok && read.found.map((key) => key.name)).toEqual(['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'STRIPE_SECRET_KEY']);
  });

  it('says which needed ones the file does not hold', () => {
    const read = intakeOf([file('.env', 'PUBLIC_SUPABASE_URL=https://a.supabase.co')], WANTED, NEEDED);

    expect(read.ok && read.missing).toEqual(['PUBLIC_SUPABASE_ANON_KEY']);
  });

  it('merges several files and lets .env.local win over .env, whichever order they come in', () => {
    const base = file('.env', 'PUBLIC_SUPABASE_URL=base\nPUBLIC_SUPABASE_ANON_KEY=base-anon');
    const local = file('.env.local', 'PUBLIC_SUPABASE_URL=local');

    for (const order of [[base, local], [local, base]]) {
      const read = intakeOf(order, WANTED, NEEDED);

      expect(read.ok && Object.fromEntries(read.found.map((key) => [key.name, key.value]))).toEqual({ PUBLIC_SUPABASE_URL: 'local', PUBLIC_SUPABASE_ANON_KEY: 'base-anon' });
    }
  });

  it('accepts any file name, a pasted text included', () => {
    expect(intakeOf([file('env.txt', 'PUBLIC_SUPABASE_URL=x')], WANTED, NEEDED).ok).toBe(true);
    expect(intakeOf([file('pasted', 'PUBLIC_SUPABASE_URL=x')], WANTED, NEEDED).ok).toBe(true);
  });

  it('turns public and test keys on and secret ones off', () => {
    const read = intakeOf([file('.env', 'PUBLIC_SUPABASE_URL=x\nSUPABASE_SERVICE_ROLE_KEY=svc\nSTRIPE_SECRET_KEY=sk_test_1')], WANTED, NEEDED);

    expect(read.ok && Object.fromEntries(read.found.map((key) => [key.name, [key.kind, key.include]]))).toEqual({ PUBLIC_SUPABASE_URL: [Kind.Public, true], SUPABASE_SERVICE_ROLE_KEY: [Kind.Secret, false], STRIPE_SECRET_KEY: [Kind.Test, true] });
  });

  it('says plainly that a file with no keys is the wrong file', () => {
    expect(intakeOf([file('notes.txt', 'buy milk\ncall mum')], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.NoKeys });
    expect(intakeOf([file('.env', '# nothing here\n')], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.NoKeys });
  });

  it('says plainly that a file with none of this site\'s keys is the wrong file', () => {
    expect(intakeOf([file('.env', 'OTHER_APP_KEY=1')], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.NoneUsed });
  });

  it('refuses a binary or a huge file without reading it as keys', () => {
    expect(intakeOf([file('logo.png', '\u0000PNG\u0000\u0001')], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.NotText });
    expect(intakeOf([file('big', 'A=1\n'.repeat(100_000))], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.TooBig });
  });

  it('refuses when nothing was given', () => {
    expect(intakeOf([], WANTED, NEEDED)).toEqual({ ok: false, refusal: Refusal.NoKeys });
  });
});

describe('what the ticks leave to save', () => {
  it('is the ticked keys and what was typed for the missing ones, nothing blank', () => {
    const read = intakeOf([file('.env', 'PUBLIC_SUPABASE_URL=x\nSUPABASE_SERVICE_ROLE_KEY=svc')], WANTED, NEEDED);
    if (!read.ok) {
      throw new Error('read');
    }

    expect(tickedOf(read.found, { PUBLIC_SUPABASE_ANON_KEY: ' anon ', STRIPE_SECRET_KEY: '' })).toEqual([
      { key: 'PUBLIC_SUPABASE_ANON_KEY', value: 'anon' },
      { key: 'PUBLIC_SUPABASE_URL', value: 'x' }
    ]);
  });

  it('leaves out what was unticked', () => {
    const read = intakeOf([file('.env', 'PUBLIC_SUPABASE_URL=x')], WANTED, NEEDED);
    if (!read.ok) {
      throw new Error('read');
    }

    expect(tickedOf(read.found.map((key) => ({ ...key, include: false })), {})).toEqual([]);
  });
});

describe('the main button', () => {
  it('says how many keys it saves', () => {
    expect(saveLabel(1)).toBe('Save 1 key and start the site');
    expect(saveLabel(2)).toBe('Save 2 keys and start the site');
  });
});

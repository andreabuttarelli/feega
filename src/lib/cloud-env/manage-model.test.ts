import { describe, expect, it } from 'vitest';
import { Kind } from './keys';
import { Change, Standing, droppedOf, manageRowsOf, planOf, replaceLine, statusLine } from './manage-model';

describe('the rows of the keys a site has', () => {
  it('lists what is stored as set, and what the site needs but lacks as missing', () => {
    const rows = manageRowsOf({ stored: ['PUBLIC_SITE_URL'], needed: ['PUBLIC_SITE_URL', 'REDDIT_FEED_TOKEN'] });

    expect(rows.map(({ name, standing }) => [name, standing])).toEqual([
      ['PUBLIC_SITE_URL', Standing.Set],
      ['REDDIT_FEED_TOKEN', Standing.Missing]
    ]);
  });

  it('keeps the keys the site does not name, so they can still be replaced or removed', () => {
    expect(manageRowsOf({ stored: ['OLD_KEY'], needed: [] }).map(({ name }) => name)).toEqual(['OLD_KEY']);
  });

  it('puts the secret keys apart from the rest', () => {
    const rows = manageRowsOf({ stored: ['PUBLIC_SUPABASE_URL', 'STRIPE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'DATABASE_URL'], needed: [] });

    expect(rows.filter(({ secret }) => secret).map(({ name }) => name)).toEqual(['STRIPE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'DATABASE_URL']);
    expect(rows.filter(({ secret }) => !secret).map(({ name }) => name)).toEqual(['PUBLIC_SUPABASE_URL']);
  });
});

describe('the line that says how the keys stand', () => {
  it.each([
    [0, 'all set'],
    [1, '1 missing'],
    [2, '2 missing']
  ])('says "%s missing" as "%s"', (missing, line) => {
    expect(statusLine(missing)).toBe(line);
  });
});

describe('what saving does', () => {
  const stored = ['PUBLIC_SITE_URL', 'STRIPE_SECRET_KEY'];

  it('changes nothing and does not restart the site when nothing was touched', () => {
    expect(planOf({ stored, changes: [] })).toEqual({ puts: [], removes: [], restarts: false });
  });

  it('writes a replaced value and restarts the site', () => {
    expect(planOf({ stored, changes: [{ kind: Change.Replace, name: 'PUBLIC_SITE_URL', value: 'https://a.test' }] })).toEqual({ puts: [{ key: 'PUBLIC_SITE_URL', value: 'https://a.test' }], removes: [], restarts: true });
  });

  it('removes a key', () => {
    expect(planOf({ stored, changes: [{ kind: Change.Remove, name: 'STRIPE_SECRET_KEY' }] })).toEqual({ puts: [], removes: ['STRIPE_SECRET_KEY'], restarts: true });
  });

  it('writes a new key', () => {
    expect(planOf({ stored, changes: [{ kind: Change.Add, name: 'EMAIL_FROM', value: 'a@b.test' }] }).puts).toEqual([{ key: 'EMAIL_FROM', value: 'a@b.test' }]);
  });

  it('ignores a replacement left empty', () => {
    expect(planOf({ stored, changes: [{ kind: Change.Replace, name: 'PUBLIC_SITE_URL', value: '  ' }] })).toEqual({ puts: [], removes: [], restarts: false });
  });

  it('keeps the last thing said about one key', () => {
    const plan = planOf({
      stored,
      changes: [
        { kind: Change.Replace, name: 'PUBLIC_SITE_URL', value: 'https://a.test' },
        { kind: Change.Remove, name: 'PUBLIC_SITE_URL' }
      ]
    });

    expect(plan).toEqual({ puts: [], removes: ['PUBLIC_SITE_URL'], restarts: true });
  });

  it('does not try to remove a key that was never stored', () => {
    expect(planOf({ stored, changes: [{ kind: Change.Remove, name: 'NEVER_THERE' }] })).toEqual({ puts: [], removes: [], restarts: false });
  });
});

describe('a .env file dropped on a site that already has keys', () => {
  const stored = ['PUBLIC_SITE_URL', 'PUBLIC_SUPABASE_ANON_KEY'];
  const found = [
    { name: 'PUBLIC_SUPABASE_ANON_KEY', value: 'x', kind: Kind.Public, include: true },
    { name: 'EMAIL_FROM', value: 'a@b.test', kind: Kind.Public, include: true },
    { name: 'STRIPE_SECRET_KEY', value: 'sk', kind: Kind.Secret, include: false }
  ];

  it('tells which ticked keys replace one and which are new, and leaves out the unticked', () => {
    expect(droppedOf(found, stored)).toEqual([
      { name: 'PUBLIC_SUPABASE_ANON_KEY', replaces: true },
      { name: 'EMAIL_FROM', replaces: false }
    ]);
  });

  it.each([
    [0, 'It will not change anything.'],
    [1, 'It will replace 1 key you already have.'],
    [2, 'It will replace 2 keys you already have.']
  ])('says %i replaced as "%s"', (count, line) => {
    expect(replaceLine(count)).toBe(line);
  });
});

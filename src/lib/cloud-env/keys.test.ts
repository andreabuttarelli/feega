import { describe, expect, it } from 'vitest';
import { Kind, hintOf, keysToSave, kindOf, pastedKeys, plainName } from './keys';

const jwt = (claims: object) => `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify(claims))}.sig`.replace(/=/g, '');

describe('which kind of key it is', () => {
  it.each(['PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_STRIPE_KEY', 'VITE_API_URL', 'EXPO_PUBLIC_X', 'PUBLIC_SUPABASE_ANON_KEY'])('treats %s as public by its name', (name) => {
    expect(kindOf(name, 'anything')).toBe(Kind.Public);
  });

  it.each(['SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'DATABASE_URL', 'OPENAI_API_KEY', 'JWT_SECRET', 'SMTP_PASSWORD'])('treats %s as secret by its name', (name) => {
    expect(kindOf(name, 'x')).toBe(Kind.Secret);
  });

  it('treats a name nobody knows as secret, the careful side', () => {
    expect(kindOf('SOMETHING_ELSE', 'x')).toBe(Kind.Secret);
  });

  it.each(['sk_live_abc123', 'rk_live_abc123', 'whsec_abc123', 'sk-ant-api03-abc', 'ghp_abc123', 'AKIAABCDEFGHIJKLMNOP', 'sk-proj-abc'])('treats a value like %s as secret even under a public name', (value) => {
    expect(kindOf('PUBLIC_THING', value)).toBe(Kind.Secret);
  });

  it('treats a Supabase token whose role is service_role as secret under any name', () => {
    expect(kindOf('PUBLIC_SUPABASE_ANON_KEY', jwt({ role: 'service_role' }))).toBe(Kind.Secret);
  });

  it('treats a Supabase token whose role is anon as public under a public name', () => {
    expect(kindOf('PUBLIC_SUPABASE_ANON_KEY', jwt({ role: 'anon' }))).toBe(Kind.Public);
  });

  it('treats a test Stripe key as safe to share', () => {
    expect(kindOf('STRIPE_SECRET_KEY', 'sk_test_abc')).toBe(Kind.Test);
  });
});

describe('the plain hint of a well known key', () => {
  it('says what it is and where to find it', () => {
    expect(hintOf('PUBLIC_SUPABASE_URL')).toMatch(/Supabase/);
    expect(hintOf('PUBLIC_SUPABASE_ANON_KEY')).toMatch(/Project Settings/);
    expect(hintOf('SUPABASE_SERVICE_ROLE_KEY')).toMatch(/Supabase/);
    expect(hintOf('SUPABASE_SERVICE_ROLE_KEY')).toMatch(/leave this empty/);
    expect(hintOf('STRIPE_SECRET_KEY')).toMatch(/Stripe/);
  });

  it('is nothing for a key nobody knows', () => {
    expect(hintOf('SOMETHING_ELSE')).toBeNull();
  });
});

describe('a pasted .env file', () => {
  const file = ['# my keys', 'PUBLIC_SUPABASE_URL=https://abc.supabase.co', 'PUBLIC_SUPABASE_ANON_KEY="anon-value"', 'SUPABASE_SERVICE_ROLE_KEY=service-value', 'UNRELATED=1', 'STRIPE_SECRET_KEY=sk_live_abc'].join('\n');
  const wanted = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY', 'MISSING_ONE'];

  it('keeps only the names this project uses', () => {
    expect(pastedKeys(file, wanted).map((key) => key.name)).toEqual(['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'STRIPE_SECRET_KEY']);
  });

  it('turns public keys on and secret ones off', () => {
    const picked = Object.fromEntries(pastedKeys(file, wanted).map((key) => [key.name, key.include]));

    expect(picked).toEqual({ PUBLIC_SUPABASE_URL: true, PUBLIC_SUPABASE_ANON_KEY: true, SUPABASE_SERVICE_ROLE_KEY: false, STRIPE_SECRET_KEY: false });
  });

  it('turns a test key on, it is safe to share', () => {
    const [key] = pastedKeys('STRIPE_SECRET_KEY=sk_test_abc', ['STRIPE_SECRET_KEY']);

    expect(key).toMatchObject({ kind: Kind.Test, include: true });
  });

  it('drops empty values, nothing to save', () => {
    expect(pastedKeys('PUBLIC_SUPABASE_URL=', ['PUBLIC_SUPABASE_URL'])).toEqual([]);
  });

  it('keeps the value for saving only, never in a label', () => {
    const [key] = pastedKeys('PUBLIC_SUPABASE_URL=https://abc.supabase.co', ['PUBLIC_SUPABASE_URL']);

    expect(key.value).toBe('https://abc.supabase.co');
    expect(JSON.stringify({ ...key, value: undefined })).not.toContain('abc.supabase');
  });
});

describe('what gets saved', () => {
  it('is what was typed and what was ticked in a pasted file, nothing blank', () => {
    const pasted = pastedKeys('PUBLIC_A=1\nSECRET_B=2\nPUBLIC_C=3', ['PUBLIC_A', 'SECRET_B', 'PUBLIC_C']).map((key) => (key.name === 'PUBLIC_C' ? { ...key, include: false } : key));

    expect(keysToSave({ PUBLIC_D: ' typed ', PUBLIC_E: '   ', PUBLIC_F: '' }, pasted)).toEqual([
      { key: 'PUBLIC_D', value: 'typed' },
      { key: 'PUBLIC_A', value: '1' }
    ]);
  });

  it('keeps what was typed over what was pasted for the same name', () => {
    const pasted = pastedKeys('PUBLIC_A=pasted', ['PUBLIC_A']);

    expect(keysToSave({ PUBLIC_A: 'typed' }, pasted)).toEqual([{ key: 'PUBLIC_A', value: 'typed' }]);
  });
});

describe('plain names', () => {
  it.each([
    ['PUBLIC_SUPABASE_URL', 'Supabase address'],
    ['NEXT_PUBLIC_SUPABASE_URL', 'Supabase address'],
    ['PUBLIC_SUPABASE_ANON_KEY', 'Supabase public key'],
    ['SUPABASE_SERVICE_ROLE_KEY', 'Supabase admin key'],
    ['STRIPE_SECRET_KEY', 'Stripe secret key'],
    ['STRIPE_WEBHOOK_SECRET', 'Stripe webhook secret'],
    ['DATABASE_URL', 'Database address']
  ])('names the well known %s', (name, plain) => {
    expect(plainName(name)).toBe(plain);
  });

  it.each([
    ['REDDIT_FEED_TOKEN', 'Reddit feed token'],
    ['MAILGUN_API_KEY', 'Mailgun API key'],
    ['SENTRY_DSN_URL', 'Sentry DSN URL'],
    ['x', 'X']
  ])('turns the unknown %s into words', (name, plain) => {
    expect(plainName(name)).toBe(plain);
  });
});

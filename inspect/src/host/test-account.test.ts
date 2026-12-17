import { describe, expect, it } from 'vitest';
import { testAccountOf } from './test-account';

describe('testAccountOf', () => {
  it('reads the test account an env example documents', () => {
    const text = 'DATABASE_URL=postgres://x\nTEST_USER_EMAIL=demo@example.com\nTEST_USER_PASSWORD=demo-password\n';

    expect(testAccountOf(text)).toEqual({ email: 'demo@example.com', password: 'demo-password' });
  });

  it('knows the other usual names', () => {
    expect(testAccountOf('E2E_EMAIL="qa@example.com"\nE2E_PASSWORD=\'qa-pass\'')).toEqual({ email: 'qa@example.com', password: 'qa-pass' });
    expect(testAccountOf('DEMO_USERNAME=demo\nDEMO_PASSWORD=pw')).toEqual({ email: 'demo', password: 'pw' });
  });

  it('is none when the password is missing or empty', () => {
    expect(testAccountOf('TEST_USER_EMAIL=demo@example.com')).toBeNull();
    expect(testAccountOf('TEST_USER_EMAIL=demo@example.com\nTEST_USER_PASSWORD=')).toBeNull();
  });

  it('ignores comments and unrelated keys', () => {
    expect(testAccountOf('# TEST_USER_EMAIL=a@b.c\nAPI_KEY=abc')).toBeNull();
  });

  it('is none for an empty file', () => {
    expect(testAccountOf('')).toBeNull();
  });
});

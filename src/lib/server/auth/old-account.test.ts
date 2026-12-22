import { describe, expect, it } from 'vitest';
import { PROVEN_MARK, emailUnproven, linkedToProvider } from './old-account';

const old = { confirmation_sent_at: null, app_metadata: {}, identities: [{ provider: 'email' }] };

describe('emailUnproven', () => {
  it('flags an account made with a password and never sent a confirmation', () => {
    expect(emailUnproven(old)).toBe(true);
  });

  it('trusts an account that was sent a confirmation link', () => {
    expect(emailUnproven({ ...old, confirmation_sent_at: '2026-12-01T10:00:00Z' })).toBe(false);
  });

  it('trusts an account that opened a link since', () => {
    expect(emailUnproven({ ...old, app_metadata: { [PROVEN_MARK]: 1 } })).toBe(false);
  });

  it('ignores a provider-only account, it has no password to take over', () => {
    expect(emailUnproven({ ...old, identities: [{ provider: 'google' }] })).toBe(false);
  });
});

describe('linkedToProvider', () => {
  it('sees a provider next to the password', () => {
    expect(linkedToProvider({ ...old, identities: [{ provider: 'email' }, { provider: 'github' }] })).toBe(true);
  });

  it('does not count the password itself', () => {
    expect(linkedToProvider(old)).toBe(false);
  });
});

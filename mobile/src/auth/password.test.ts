import { describe, expect, it } from 'vitest';
import { PasswordResult, passwordResultOf } from './password';

describe('passwordResultOf', () => {
  it('signs in when there is no error', () => {
    expect(passwordResultOf(null)).toBe(PasswordResult.SignedIn);
  });

  it('tells a person to confirm the email first', () => {
    expect(passwordResultOf({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe(PasswordResult.ConfirmEmail);
  });

  it('says wrong email or password without telling which', () => {
    expect(passwordResultOf({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(PasswordResult.WrongLogin);
  });

  it('falls back to a plain failure', () => {
    expect(passwordResultOf({ message: 'boom' })).toBe(PasswordResult.Failed);
  });
});

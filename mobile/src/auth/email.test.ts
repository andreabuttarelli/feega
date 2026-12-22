import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), signUp: vi.fn(), resetPasswordForEmail: vi.fn(), signInWithOtp: vi.fn(), updateUser: vi.fn() }));
const BACK = 'feega-mobile://auth/callback';

vi.mock('./supabase', () => ({ supabase: { auth } }));
vi.mock('./redirect-here', () => ({ redirectHere: () => BACK }));

import { EmailMode, EmailStep, canSubmit, setNewPassword, submitEmail } from './email';

const login = { email: ' Ada@Example.com ', password: 'secret-1' };
const clean = { email: 'ada@example.com', password: 'secret-1' };

beforeEach(() => {
  Object.values(auth).forEach((call) => call.mockReset().mockResolvedValue({ data: {}, error: null }));
});

describe('submitEmail', () => {
  it('signs in with the tidied address', async () => {
    expect(await submitEmail(EmailMode.SignIn, login)).toEqual({ step: EmailStep.Done });
    expect(auth.signInWithPassword).toHaveBeenCalledWith(clean);
  });

  it('says in plain words why it refused', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } });

    expect(await submitEmail(EmailMode.SignIn, login)).toEqual({ step: EmailStep.Refused, note: 'Wrong email or password.' });
  });

  it('sends a new account to the inbox and back to this app', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });

    expect(await submitEmail(EmailMode.Create, login)).toEqual({ step: EmailStep.CheckInbox });
    expect(auth.signUp).toHaveBeenCalledWith({ ...clean, options: { emailRedirectTo: BACK } });
  });

  it('sends the reset and the sign in link to this app', async () => {
    await submitEmail(EmailMode.Forgot, login);
    await submitEmail(EmailMode.Link, login);

    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(clean.email, { redirectTo: BACK });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: clean.email, options: { emailRedirectTo: BACK } });
  });
});

describe('canSubmit', () => {
  it('asks for a password only where one is needed', () => {
    expect(canSubmit(EmailMode.SignIn, { email: 'a@b.c', password: '' })).toBe(false);
    expect(canSubmit(EmailMode.Forgot, { email: 'a@b.c', password: '' })).toBe(true);
  });
});

describe('setNewPassword', () => {
  it('is quiet on success and explains a weak password', async () => {
    expect(await setNewPassword('long enough')).toBeNull();
    auth.updateUser.mockResolvedValue({ error: { code: 'weak_password' } });
    expect(await setNewPassword('x')).toBe('Choose a longer password.');
  });
});

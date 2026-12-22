import { beforeEach, describe, expect, it, vi } from 'vitest';

const createUser = vi.fn();
const generateLink = vi.fn();
const deleteUser = vi.fn(async (_id: string) => ({ error: null }));
const updateUserById = vi.fn(async (_id: string, _attrs: object) => ({ error: null }));
const signInWithPassword = vi.fn();
const sendEmail = vi.fn(async (_mail: object) => undefined);

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$lib/server/supabase-admin', () => ({
  createAdminClient: () => ({ auth: { admin: { createUser, generateLink, deleteUser, updateUserById } } })
}));
vi.mock('$lib/server/email', async (original) => ({ ...(await original<object>()), sendEmail: (mail: object) => sendEmail(mail) }));

const { actions } = await import('./+page.server');

function formEvent(fields: Record<string, string>) {
  const request = new Request('https://oh.feega.app/login', { method: 'POST', body: new URLSearchParams(fields) });

  return {
    request,
    url: new URL('https://oh.feega.app/login'),
    cookies: { get: () => undefined, delete: () => undefined },
    locals: { supabase: { auth: { signInWithPassword } }, safeGetSession: async () => ({ user: null }), db: async () => null }
  } as never;
}

const run = (name: 'signup' | 'login' | 'resend', fields: Record<string, string>) => (actions[name] as (event: never) => Promise<unknown>)(formEvent(fields));

type Failure = { status: number; data: Record<string, unknown> };

beforeEach(() => {
  vi.clearAllMocks();
  createUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
  generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'hash1' }, user: { id: 'u1', app_metadata: {} } }, error: null });
});

describe('sign-up proves the address first', () => {
  const fields = { email: 'ada@gmail.com', password: 'secret1' };

  it('creates the user unconfirmed and never signs in', async () => {
    const result = await run('signup', fields);

    expect(createUser).toHaveBeenCalledWith(expect.not.objectContaining({ email_confirm: true }));
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(result).toEqual({ confirmSent: true, email: 'ada@gmail.com' });
  });

  it('mails the confirmation link to the address', async () => {
    await run('signup', fields);

    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@gmail.com', text: expect.stringContaining('type=signup') }));
  });

  it('keeps the editor sign-in in the link', async () => {
    await run('signup', { ...fields, cli_port: '1234', cli_state: 'abc' });

    const mail = sendEmail.mock.calls[0][0] as { text: string };
    expect(decodeURIComponent(mail.text)).toContain('cli_port=1234');
  });

  it('answers the same for an address that already has an account', async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { message: 'A user with this email address has already been registered' } });

    const result = await run('signup', fields);

    expect(result).toEqual({ confirmSent: true, email: 'ada@gmail.com' });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining('type=recovery') }));
  });

  it('says the mail did not go out when the mail service is down, and frees the address', async () => {
    sendEmail.mockRejectedValueOnce(new Error('resend down'));

    const result = (await run('signup', fields)) as Failure;

    expect(result.data.errorCode).toBe('mailFailed');
    expect(deleteUser).toHaveBeenCalledWith('u1');
  });
});

describe('sign-in on an unconfirmed address', () => {
  it('asks to confirm the email first', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'Email not confirmed' } });

    const result = (await run('login', { email: 'ada@gmail.com', password: 'secret1' })) as Failure;

    expect(result.data.errorCode).toBe('emailNotConfirmed');
  });

  it('keeps the generic message for a wrong password', async () => {
    signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });

    const result = (await run('login', { email: 'ada@gmail.com', password: 'nope' })) as Failure;

    expect(result.data.errorCode).toBe('invalidCredentials');
  });
});

describe('an old account signing in with a password', () => {
  const fields = { email: 'ada@gmail.com', password: 'secret1' };
  const unproven = { id: 'u1', confirmation_sent_at: null, app_metadata: {}, identities: [{ provider: 'email' }] };

  async function signIn(user: object) {
    signInWithPassword.mockResolvedValue({ data: { user }, error: null });
    try {
      await run('login', fields);
    } catch (thrown) {
      return thrown as { status: number };
    }
    throw new Error('no redirect');
  }

  it('is let in and sent a confirm mail', async () => {
    const out = await signIn(unproven);

    expect(out.status).toBe(303);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@gmail.com', text: expect.stringContaining('type=recovery') }));
  });

  it('is let in when the mail service is down', async () => {
    sendEmail.mockRejectedValueOnce(new Error('resend down'));

    const out = await signIn(unproven);

    expect(out.status).toBe(303);
  });

  it('gets no mail once the address is proven', async () => {
    await signIn({ ...unproven, app_metadata: { email_proven_at: 1 } });

    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe('resend the confirmation link', () => {
  it('mails a link', async () => {
    const result = await run('resend', { email: 'ada@gmail.com' });

    expect(result).toEqual({ confirmSent: true, email: 'ada@gmail.com' });
    expect(sendEmail).toHaveBeenCalledOnce();
  });

  it('asks to wait when a link went out a moment ago', async () => {
    generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'h' }, user: { id: 'u1', app_metadata: { confirm_mail_at: Date.now() - 1000 } } }, error: null });

    const result = (await run('resend', { email: 'ada@gmail.com' })) as Failure;

    expect(result.data.errorCode).toBe('resendWait');
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

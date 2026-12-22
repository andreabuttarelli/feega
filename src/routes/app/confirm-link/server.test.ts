import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateLink = vi.fn();
const updateUserById = vi.fn(async (_id: string, _attrs: object) => ({ error: null }));
const sendEmail = vi.fn(async (_mail: object) => undefined);

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$lib/server/supabase-admin', () => ({
  createAdminClient: () => ({ auth: { admin: { generateLink, updateUserById } } })
}));
vi.mock('$lib/server/email', async (original) => ({ ...(await original<object>()), sendEmail: (mail: object) => sendEmail(mail) }));

const { POST } = await import('./+server');

const unproven = { id: 'u1', email: 'ada@gmail.com', confirmation_sent_at: null, app_metadata: {}, identities: [{ provider: 'email' }] };

const call = (user: object | null) =>
  (POST as (event: never) => Promise<Response>)({
    url: new URL('https://oh.feega.app/app/confirm-link'),
    request: new Request('https://oh.feega.app/app/confirm-link', { method: 'POST' }),
    locals: { safeGetSession: async () => ({ user }) }
  } as never);

beforeEach(() => {
  vi.clearAllMocks();
  generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'hash1' }, user: { id: 'u1', app_metadata: {} } }, error: null });
});

describe('send the link again', () => {
  it('refuses a visitor who is not signed in', async () => {
    const response = await call(null);

    expect(response.status).toBe(401);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('mails a link to the signed-in address', async () => {
    const response = await call(unproven);

    expect(await response.json()).toEqual({ result: 'sent' });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@gmail.com' }));
  });

  it('asks to wait when a link went out a moment ago', async () => {
    generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'h' }, user: { id: 'u1', app_metadata: { confirm_mail_at: Date.now() - 1000 } } }, error: null });

    const response = await call(unproven);

    expect(await response.json()).toEqual({ result: 'wait' });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('says so when the mail did not go', async () => {
    sendEmail.mockRejectedValueOnce(new Error('down'));

    const response = await call(unproven);

    expect(await response.json()).toEqual({ result: 'failed' });
  });

  it('sends nothing to an address already proven', async () => {
    const response = await call({ ...unproven, app_metadata: { email_proven_at: 1 } });

    expect(await response.json()).toEqual({ result: 'proven' });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

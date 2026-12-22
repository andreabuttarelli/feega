import { describe, expect, it, vi } from 'vitest';
import { confirmNextPath, resendConfirm, ResendResult, startSignup, SignupResult, type ResendDeps, type SignupDeps } from './signup';

const BASE = 'https://oh.feega.app';
const INPUT = { email: 'ada@gmail.com', password: 'secret1', next: '/login?cli_port=1234&cli_state=abc' };

function deps(over: Partial<SignupDeps> = {}) {
  const sent: { kind: string; to: string; url: string }[] = [];
  const made: SignupDeps = {
    admin: {
      createUser: vi.fn().mockResolvedValue({ userId: 'u1', exists: false, error: null }),
      generateLink: vi.fn().mockResolvedValue({ hashedToken: 'hash1', error: null }),
      deleteUser: vi.fn().mockResolvedValue(undefined)
    },
    mail: {
      confirm: async (to, url) => void sent.push({ kind: 'confirm', to, url }),
      existing: async (to, url) => void sent.push({ kind: 'existing', to, url })
    },
    base: BASE,
    ...over
  };
  return { made, sent };
}

describe('startSignup', () => {
  it('creates the user unconfirmed and mails a confirmation link', async () => {
    const { made, sent } = deps();

    const result = await startSignup(made, INPUT);

    expect(result).toBe(SignupResult.CheckEmail);
    expect(made.admin.createUser).toHaveBeenCalledWith({ email: INPUT.email, password: INPUT.password });
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('confirm');
    expect(sent[0].url).toContain('/auth/confirm?token_hash=hash1&type=signup');
    expect(sent[0].url).toContain(`next=${encodeURIComponent(INPUT.next)}`);
  });

  it('answers the same for an address that already has an account, and mails a recovery link instead', async () => {
    const { made, sent } = deps({
      admin: {
        createUser: vi.fn().mockResolvedValue({ userId: null, exists: true, error: null }),
        generateLink: vi.fn().mockResolvedValue({ hashedToken: 'rec1', error: null }),
        deleteUser: vi.fn()
      }
    });

    const result = await startSignup(made, INPUT);

    expect(result).toBe(SignupResult.CheckEmail);
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('existing');
    expect(sent[0].url).toContain('type=recovery');
    expect(made.admin.generateLink).toHaveBeenCalledWith({ type: 'recovery', email: INPUT.email });
  });

  it('never mails a signup link for an address that already has an account', async () => {
    const { made } = deps({
      admin: { createUser: vi.fn().mockResolvedValue({ userId: null, exists: true, error: null }), generateLink: vi.fn().mockResolvedValue({ hashedToken: 'rec1', error: null }), deleteUser: vi.fn() }
    });

    await startSignup(made, INPUT);

    expect(made.admin.generateLink).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'signup' }));
  });

  it('says the mail failed and removes the new user so a retry works', async () => {
    const { made } = deps({
      mail: { confirm: async () => Promise.reject(new Error('resend down')), existing: async () => undefined }
    });

    const result = await startSignup(made, INPUT);

    expect(result).toBe(SignupResult.MailFailed);
    expect(made.admin.deleteUser).toHaveBeenCalledWith('u1');
  });

  it('says the mail failed for an existing address too, so the answer does not reveal it', async () => {
    const { made } = deps({
      admin: { createUser: vi.fn().mockResolvedValue({ userId: null, exists: true, error: null }), generateLink: vi.fn().mockResolvedValue({ hashedToken: 'rec1', error: null }), deleteUser: vi.fn() },
      mail: { confirm: async () => undefined, existing: async () => Promise.reject(new Error('resend down')) }
    });

    expect(await startSignup(made, INPUT)).toBe(SignupResult.MailFailed);
  });

  it('refuses with the provider message for another error', async () => {
    const { made } = deps({
      admin: { createUser: vi.fn().mockResolvedValue({ userId: null, exists: false, error: 'Password too weak' }), generateLink: vi.fn(), deleteUser: vi.fn() }
    });

    expect(await startSignup(made, INPUT)).toEqual({ refused: 'Password too weak' });
  });
});

describe('resendConfirm', () => {
  const NOW = 1_700_000_000_000;
  const MINUTE = 60_000;

  function resendDeps(lastSentAt: number | null, found = true) {
    const marked: number[] = [];
    const sent: string[] = [];
    const deps: ResendDeps = {
      admin: {
        recoveryLink: vi.fn().mockResolvedValue(found ? { hashedToken: 'rec1', userId: 'u1', lastSentAt } : null),
        markSent: async (_id, at) => void marked.push(at)
      },
      mail: { existing: async (_to, url) => void sent.push(url) },
      base: BASE,
      now: () => NOW
    };
    return { deps, marked, sent };
  }

  it('mails a link and records when', async () => {
    const { deps, marked, sent } = resendDeps(null);

    expect(await resendConfirm(deps, 'ada@gmail.com')).toBe(ResendResult.Sent);
    expect(sent[0]).toContain('type=recovery');
    expect(marked).toEqual([NOW]);
  });

  it('refuses a second mail within a minute', async () => {
    const { deps, sent } = resendDeps(NOW - 30_000);

    expect(await resendConfirm(deps, 'ada@gmail.com')).toBe(ResendResult.Wait);
    expect(sent).toHaveLength(0);
  });

  it('mails again after a minute', async () => {
    const { deps } = resendDeps(NOW - 2 * MINUTE);

    expect(await resendConfirm(deps, 'ada@gmail.com')).toBe(ResendResult.Sent);
  });

  it('answers as if sent for an address with no account', async () => {
    const { deps, sent } = resendDeps(null, false);

    expect(await resendConfirm(deps, 'nobody@gmail.com')).toBe(ResendResult.Sent);
    expect(sent).toHaveLength(0);
  });

  it('says the mail failed when the mail service is down', async () => {
    const { deps } = resendDeps(null);
    deps.mail.existing = async () => Promise.reject(new Error('resend down'));

    expect(await resendConfirm(deps, 'ada@gmail.com')).toBe(ResendResult.MailFailed);
  });
});

describe('confirmNextPath', () => {
  it('keeps the editor sign-in, the invite and the return path', () => {
    const data = new URLSearchParams({ cli_port: '1234', cli_state: 'abc', invite_token: 'tok', next: '/app/studios' });

    const path = confirmNextPath(data);

    expect(path.startsWith('/login?')).toBe(true);
    const query = new URLSearchParams(path.split('?')[1]);
    expect(query.get('cli_port')).toBe('1234');
    expect(query.get('cli_state')).toBe('abc');
    expect(query.get('invite_token')).toBe('tok');
    expect(query.get('next')).toBe('/app/studios');
  });

  it('drops a return path that leaves the app', () => {
    expect(confirmNextPath(new URLSearchParams({ next: 'https://evil.example' }))).toBe('/login');
  });

  it('is the plain login page with nothing to keep', () => {
    expect(confirmNextPath(new URLSearchParams())).toBe('/login');
  });
});

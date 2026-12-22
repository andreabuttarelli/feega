import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';

const adminEmails = vi.hoisted(() => ({ value: 'boss@feega.app' as string | undefined }));

vi.mock('$env/dynamic/private', () => ({
  env: {
    get ADMIN_EMAILS() {
      return adminEmails.value;
    }
  }
}));

const { load } = await import('./+layout.server');

const run = (user: { email: string; email_confirmed_at?: string } | null) => (load as any)({ locals: { safeGetSession: async () => ({ session: user ? {} : null, user }) } });

beforeEach(() => {
  adminEmails.value = 'boss@feega.app';
});

describe('crm layout', () => {
  it('lets an admin through', async () => {
    await expect(run({ email: 'Boss@Feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' })).resolves.toBeDefined();
  });

  it('answers 404 to a signed-in user who is not an admin', async () => {
    expect(isHttpError(await run({ email: 'x@y.com' }).catch((e: unknown) => e), 404)).toBe(true);
  });

  it('answers 404 to everyone when no allowlist is set', async () => {
    adminEmails.value = undefined;

    expect(isHttpError(await run({ email: 'boss@feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' }).catch((e: unknown) => e), 404)).toBe(true);
  });

  it('sends a signed-out visitor to login', async () => {
    const error = await run(null).catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect((error as { location: string }).location).toBe('/login');
  });
});

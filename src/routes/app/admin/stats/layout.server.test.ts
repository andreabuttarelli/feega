import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';

const adminEmails = vi.hoisted(() => ({ value: 'boss@feega.app, second@feega.app' as string | undefined }));

vi.mock('$env/dynamic/private', () => ({
  env: {
    get ADMIN_EMAILS() {
      return adminEmails.value;
    }
  }
}));

const { load } = await import('./+layout.server');

const NOW = new Date();
const run = (user: { email: string; email_confirmed_at?: string } | null, query = '') =>
  (load as any)({ url: new URL(`http://localhost/app/admin/stats/usage?${query}`), locals: { safeGetSession: async () => ({ session: user ? {} : null, user }) } });

beforeEach(() => {
  adminEmails.value = 'boss@feega.app, second@feega.app';
});

describe('admin stats layout', () => {
  it('lets an admin through, matching the email case-insensitively, with the range from the URL', async () => {
    const data = await run({ email: 'Second@Feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' }, 'range=7d');

    expect(data.range.preset).toBe('7d');
    expect(data.range.to).toBe(NOW.toISOString().slice(0, 10));
  });

  it('answers 404 to a signed-in user who is not an admin', async () => {
    const error = await run({ email: 'someone@else.com' }).catch((e: unknown) => e);

    expect(isHttpError(error, 404)).toBe(true);
  });

  it('answers 404 to everyone when no allowlist is set', async () => {
    adminEmails.value = undefined;

    const error = await run({ email: 'boss@feega.app', email_confirmed_at: '2026-01-01T00:00:00Z' }).catch((e: unknown) => e);

    expect(isHttpError(error, 404)).toBe(true);
  });

  it('sends a signed-out visitor to login', async () => {
    const error = await run(null).catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect((error as { location: string }).location).toBe('/login');
  });
});

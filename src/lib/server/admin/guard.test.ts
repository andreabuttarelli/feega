import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { ADMIN_EMAILS: 'boss@feega.app' } }));

const { requireAdmin } = await import('./guard');

const session = (user: object | null) => async () => ({ user });

describe('requireAdmin', () => {
  it('lets a listed address whose owner confirmed it in', async () => {
    const user = { email: 'boss@feega.app', email_confirmed_at: '2026-12-01T10:00:00Z' };

    await expect(requireAdmin(session(user))).resolves.toBe(user);
  });

  it('keeps out a listed address nobody has proven', async () => {
    await expect(requireAdmin(session({ email: 'boss@feega.app', email_confirmed_at: null }))).rejects.toMatchObject({ status: 404 });
  });

  it('keeps out an address that is not listed', async () => {
    await expect(requireAdmin(session({ email: 'ada@gmail.com', email_confirmed_at: '2026-12-01T10:00:00Z' }))).rejects.toMatchObject({ status: 404 });
  });
});

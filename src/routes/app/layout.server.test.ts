import { describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ toStudio: false, entered: [] as string[] }));
vi.mock('$lib/server/tenancy/entry', () => ({ ENTRY_DEPS: {}, enterApp: async (_db: unknown, _deps: unknown, user: { id: string }) => mocks.entered.push(user.id) }));
vi.mock('$lib/server/org-access', () => ({ sendsToStudio: async () => mocks.toStudio }));
vi.mock('$lib/server/auth/old-account', () => ({ emailUnproven: () => false }));

const { load } = await import('./+layout.server');

const run = async (path: string) => {
  try {
    return await (load as any)({
      url: new URL(`https://oh.feega.app${path}`),
      untrack: (read: () => unknown) => read(),
      cookies: { get: () => undefined },
      locals: { safeGetSession: async () => ({ user: { id: 'u1' } }), db: async () => ({}) }
    });
  } catch (error) {
    return isRedirect(error) ? error.location : Promise.reject(error);
  }
};

describe('opening a dashboard page', () => {
  it.each(['/app', '/app/projects', '/app/links', '/app/settings/billing'])('asks nothing before %s', async (path) => {
    mocks.toStudio = false;

    expect(await run(path)).toEqual({ emailUnproven: false });
  });

  it('still creates the profile and first workspace of a new account', async () => {
    mocks.entered = [];

    await run('/app');

    expect(mocks.entered).toEqual(['u1']);
  });

  it('still sends a client to Studio', async () => {
    mocks.toStudio = true;

    expect(await run('/app')).toBe('/studio');
  });
});

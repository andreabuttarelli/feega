import { describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('$lib/server/cloud/visitor-db', async (original) => ({ ...(await original<object>()), visitorDb: () => service.current }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { load } from './+page.server';

const SID = 'abcdefghij';
const session = (visibility: string) => ({ id: SID, org_id: 'o', project_id: 'p', host_user_id: 'h', project_name: 'x', visitor_role: 'editor', visibility, status: 'live', started_at: '2026-11-21T09:00:00Z', closed_at: null, expires_at: '2099-01-01T00:00:00Z', snapshot_path: null });

function signedOut(returnPath: string | undefined) {
  const url = new URL('https://oh.feega.app/login');
  return (load as never as (event: unknown) => Promise<{ guestHref: string | null }>)({
    url,
    request: new Request(url),
    cookies: { get: (name: string) => (name === 'feega_return' ? returnPath : undefined), delete: () => undefined },
    locals: { safeGetSession: async () => ({ session: null, user: null }), db: async () => null }
  });
}

describe('login page for a visitor of a shared link', () => {
  it('offers Not now for a link session and keeps the return path for sign-in', async () => {
    service.current = fakeDb({ share_sessions: [session('link')] });

    expect((await signedOut(`/s/${SID}?next=%2Fabout`)).guestHref).toBe(`/s/${SID}?next=%2Fabout&guest=1`);
  });

  it('does not offer it for collaborators only', async () => {
    service.current = fakeDb({ share_sessions: [session('org')] });

    expect((await signedOut(`/s/${SID}`)).guestHref).toBeNull();
  });

  it('does not offer it to a plain sign-in', async () => {
    service.current = fakeDb({ share_sessions: [session('link')] });

    expect((await signedOut(undefined)).guestHref).toBeNull();
  });
});

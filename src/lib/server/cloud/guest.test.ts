import { describe, expect, it } from 'vitest';
import { fakeDb } from './testing/fake-db';
import { guestHrefOf } from './guest';

const SID = 'abcdefghij';
const session = (visibility: string) => ({ id: SID, org_id: 'org-1', project_id: 'p1', host_user_id: 'h', project_name: 'x', visitor_role: 'editor', visibility, status: 'live', started_at: '2026-11-21T09:00:00Z', closed_at: null, expires_at: '2099-01-01T00:00:00Z', snapshot_path: null });

describe('the Not now link of the sign-in page', () => {
  it('leads into a link session as a guest, keeping where the visitor was going', async () => {
    const db = fakeDb({ share_sessions: [session('link')] });

    expect(await guestHrefOf(db, `/s/${SID}?next=%2Fabout`)).toBe(`/s/${SID}?next=%2Fabout&guest=1`);
    expect(await guestHrefOf(db, `/s/${SID}`)).toBe(`/s/${SID}?guest=1`);
  });

  it('is not offered for a collaborators-only session', async () => {
    expect(await guestHrefOf(fakeDb({ share_sessions: [session('org')] }), `/s/${SID}`)).toBeNull();
  });

  it('is not offered when the visitor was not going to a session', async () => {
    const db = fakeDb({ share_sessions: [session('link')] });

    expect(await guestHrefOf(db, null)).toBeNull();
    expect(await guestHrefOf(db, '/app')).toBeNull();
    expect(await guestHrefOf(db, '/s/unknown1234')).toBeNull();
  });
});

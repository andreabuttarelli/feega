import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { ACTIVE_MAX, Refusal, TITLE_MAX, createShare, hashOf, newToken, publicShare, revokeShare } from './page-shares';

const ORG = 'org-1';
const input = { orgId: ORG, userId: 'ada', title: 'Q4 report', html: '<p>hi</p>' };

describe('page share tokens', () => {
  it('are long, random and url safe', () => {
    const [a, b] = [newToken(), newToken()];

    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it('are stored only as a hash', async () => {
    const db = fakeDb();

    const made = await createShare(db, input);
    if ('refused' in made) {
      throw new Error('refused');
    }

    expect(db.tables.page_shares[0].token_hash).toBe(hashOf(made.token));
    expect(JSON.stringify(db.tables.page_shares)).not.toContain(made.token);
  });
});

describe('creating a share', () => {
  it('keeps the page for the org and the owner', async () => {
    const db = fakeDb();

    await createShare(db, input);

    expect(db.tables.page_shares[0]).toMatchObject({ org_id: ORG, owner_user_id: 'ada', title: 'Q4 report', html: '<p>hi</p>' });
  });

  it.each([
    ['an empty title', { title: ' ' }, Refusal.Title],
    ['a title that is too long', { title: 'x'.repeat(TITLE_MAX + 1) }, Refusal.Title],
    ['an empty page', { html: '' }, Refusal.Html],
    ['a page that is too large', { html: 'x'.repeat(1_100_000) }, Refusal.TooLarge]
  ])('refuses %s', async (_name, over, refused) => {
    const db = fakeDb();

    expect(await createShare(db, { ...input, ...over })).toEqual({ refused });
    expect(db.tables.page_shares ?? []).toEqual([]);
  });

  it('stops at the limit of links one person keeps open', async () => {
    const db = fakeDb({ page_shares: Array.from({ length: ACTIVE_MAX }, (_, i) => ({ id: `s${i}`, owner_user_id: 'ada', revoked_at: null })) });

    expect(await createShare(db, input)).toEqual({ refused: Refusal.TooMany });
  });

  it('does not count revoked links against the limit', async () => {
    const db = fakeDb({ page_shares: Array.from({ length: ACTIVE_MAX }, (_, i) => ({ id: `s${i}`, owner_user_id: 'ada', revoked_at: '2026-12-01T00:00:00Z' })) });

    expect(await createShare(db, input)).toHaveProperty('token');
  });
});

describe('opening a share', () => {
  it('gives the title and the page for the token', async () => {
    const db = fakeDb();
    const made = (await createShare(db, input)) as { token: string };

    expect(await publicShare(db, made.token)).toEqual({ title: 'Q4 report', html: '<p>hi</p>' });
  });

  it('gives nothing for a token nobody made', async () => {
    expect(await publicShare(fakeDb(), newToken())).toBeNull();
  });

  it('gives nothing once the owner revoked it', async () => {
    const db = fakeDb();
    const made = (await createShare(db, input)) as { token: string; id: string };

    expect(await revokeShare(db, made.id, 'ada')).toBe(true);

    expect(await publicShare(db, made.token)).toBeNull();
  });
});

describe('revoking a share', () => {
  it('is for its owner only', async () => {
    const db = fakeDb();
    const made = (await createShare(db, input)) as { id: string };

    expect(await revokeShare(db, made.id, 'bo')).toBe(false);
    expect(db.tables.page_shares[0].revoked_at ?? null).toBeNull();
  });

  it('says false for a link that does not exist', async () => {
    expect(await revokeShare(fakeDb(), 'nope', 'ada')).toBe(false);
  });
});

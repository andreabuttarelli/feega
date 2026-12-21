import { describe, expect, it } from 'vitest';
import { issueLinkToken, LINK_TOKEN_TTL_MS, redeemLinkToken } from './link-token';
import { memoryTokens } from './memory-tokens';

const WHO = { orgId: 'org-1', userId: 'user-1' };
const NOW = new Date('2026-12-20T10:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe('link token', () => {
  it('redeems to the user and org that asked for it', async () => {
    const store = memoryTokens();
    const token = await issueLinkToken(store, WHO, NOW);

    expect(await redeemLinkToken(store, token, later(1000))).toEqual(WHO);
  });

  it('works once', async () => {
    const store = memoryTokens();
    const token = await issueLinkToken(store, WHO, NOW);

    await redeemLinkToken(store, token, later(1000));

    expect(await redeemLinkToken(store, token, later(2000))).toBeNull();
  });

  it('expires after ten minutes', async () => {
    const store = memoryTokens();
    const token = await issueLinkToken(store, WHO, NOW);

    expect(await redeemLinkToken(store, token, later(LINK_TOKEN_TTL_MS + 1))).toBeNull();
  });

  it('an expired attempt does not leave the token usable', async () => {
    const store = memoryTokens();
    const token = await issueLinkToken(store, WHO, NOW);

    await redeemLinkToken(store, token, later(LINK_TOKEN_TTL_MS + 1));

    expect(await redeemLinkToken(store, token, later(1000))).toBeNull();
  });

  it('refuses a token it never issued', async () => {
    expect(await redeemLinkToken(memoryTokens(), 'made-up', NOW)).toBeNull();
  });

  it('keeps the raw token out of the store', async () => {
    const store = memoryTokens();
    const token = await issueLinkToken(store, WHO, NOW);

    expect([...store.rows.keys()]).not.toContain(token);
  });

  it('issues a token Telegram accepts in a start payload', async () => {
    const token = await issueLinkToken(memoryTokens(), WHO, NOW);

    expect(token).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});

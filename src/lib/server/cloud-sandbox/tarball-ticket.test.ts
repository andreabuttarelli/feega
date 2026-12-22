import { describe, expect, it } from 'vitest';
import { memoryTickets, TICKET_TTL_MS, TicketRefusal, issueTicket, redeemTicket } from './tarball-ticket';

const REPO = 'acme/site';
const SHA = 'a'.repeat(40);
const NOW = 1_000_000;

function setup() {
  const store = memoryTickets();
  const issue = () => issueTicket({ store, orgId: 'org-1', repo: REPO, sha: SHA, nowMs: NOW });

  return { store, issue };
}

const redeem = (store: ReturnType<typeof memoryTickets>, token: string | null, over: Partial<{ repo: string; sha: string; nowMs: number }> = {}) =>
  redeemTicket({ store, token, repo: REPO, sha: SHA, nowMs: NOW + 1, ...over });

describe('tarball ticket', () => {
  it('redeems once for the org it was issued to', async () => {
    const { store, issue } = setup();
    const token = await issue();

    expect(await redeem(store, token)).toEqual({ ok: true, orgId: 'org-1' });
  });

  it('refuses a second use', async () => {
    const { store, issue } = setup();
    const token = await issue();
    await redeem(store, token);

    expect(await redeem(store, token)).toEqual({ ok: false, refusal: TicketRefusal.Used });
  });

  it('refuses after ten minutes', async () => {
    const { store, issue } = setup();
    const token = await issue();

    expect(await redeem(store, token, { nowMs: NOW + TICKET_TTL_MS })).toEqual({ ok: false, refusal: TicketRefusal.Expired });
  });

  it('refuses another repo and spends the ticket', async () => {
    const { store, issue } = setup();
    const token = await issue();

    expect(await redeem(store, token, { repo: 'acme/other' })).toEqual({ ok: false, refusal: TicketRefusal.OtherRepo });
    expect(await redeem(store, token)).toEqual({ ok: false, refusal: TicketRefusal.Used });
  });

  it('refuses another sha and spends the ticket', async () => {
    const { store, issue } = setup();
    const token = await issue();

    expect(await redeem(store, token, { sha: 'b'.repeat(40) })).toEqual({ ok: false, refusal: TicketRefusal.OtherSha });
    expect(await redeem(store, token)).toEqual({ ok: false, refusal: TicketRefusal.Used });
  });

  it('refuses no ticket and an unknown one', async () => {
    const { store } = setup();

    expect(await redeem(store, null)).toEqual({ ok: false, refusal: TicketRefusal.Missing });
    expect(await redeem(store, 'nope')).toEqual({ ok: false, refusal: TicketRefusal.Unknown });
  });

  it('keeps only the hash', async () => {
    const { store, issue } = setup();
    const token = await issue();

    expect(JSON.stringify(store.rows())).not.toContain(token);
    expect(store.rows()).toHaveLength(1);
  });

  it('issues a different ticket every time', async () => {
    const { issue } = setup();

    expect(await issue()).not.toBe(await issue());
  });
});

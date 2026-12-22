import { describe, expect, it } from 'vitest';
import { noticeOf, sendCreditNotices, type NoticePort } from './credit-notices';

const NOW = Date.UTC(2026, 11, 23);

function port(sent = new Set<string>()) {
  const mails: { orgId: string; subject: string }[] = [];
  const claim: NoticePort = {
    teams: async () => [{ orgId: 'o1', left: 150, total: 1000, balance: 150 }],
    claim: async (kind, ref) => {
      const key = `${kind}:${ref}`;
      if (sent.has(key)) {
        return false;
      }
      sent.add(key);

      return true;
    },
    mailOwner: async (orgId, subject) => void mails.push({ orgId, subject })
  };

  return { claim, mails };
}

describe('credit notices to the owner', () => {
  it.each([
    [1000, 1000, 1000, null],
    [200, 1000, 200, 'credits_low_20'],
    [50, 1000, 50, 'credits_low_5'],
    [0, 1000, 0, 'credits_out']
  ])('%i left of %i with a balance of %i is %s', (left, total, balance, kind) => {
    expect(noticeOf({ left, total, balance })?.kind ?? null).toBe(kind);
  });

  it('mails the owner once a month for the same notice', async () => {
    const { claim, mails } = port();

    await sendCreditNotices(claim, NOW);
    await sendCreditNotices(claim, NOW);

    expect(mails).toHaveLength(1);
  });

  it('mails again the next month', async () => {
    const sent = new Set<string>();
    const { claim, mails } = port(sent);

    await sendCreditNotices(claim, NOW);
    await sendCreditNotices(claim, Date.UTC(2027, 0, 5));

    expect(mails).toHaveLength(2);
  });
});

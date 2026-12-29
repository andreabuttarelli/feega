import { warningOf, Warning } from '$lib/server/cloud-sandbox/machine-billing';

export type TeamCredits = { orgId: string; left: number; total: number; balance: number };

export type NoticePort = {
  teams: () => Promise<TeamCredits[]>;
  claim: (kind: string, ref: string, orgId: string) => Promise<boolean>;
  mailOwner: (orgId: string, subject: string, text: string) => Promise<void>;
};

type Notice = { kind: string; subject: string; text: string };

const OUT_KIND = 'credits_out';

const WARNING_NOTICE: Record<Warning, Notice> = {
  [Warning.Low20]: { kind: 'credits_low_20', subject: 'Your Feega credits are at 20 percent', text: 'Your team has used 80 percent of this month\'s credits. Change your monthly plan on the billing page to keep AI and cloud machines running.' },
  [Warning.Low5]: { kind: 'credits_low_5', subject: 'Your Feega credits are almost gone', text: 'Your team has 5 percent of this month\'s credits left. Change your monthly plan on the billing page before cloud machines stop.' }
};

const OUT_NOTICE: Notice = { kind: OUT_KIND, subject: 'Your Feega credits are out', text: 'Your team is out of credits. Running cloud machines stay on for a short grace period, then sleep once your work is safe. You can keep working on your own computer for free. Change your monthly plan on the billing page.' };

export function noticeOf({ left, total, balance }: Pick<TeamCredits, 'left' | 'total' | 'balance'>): Notice | null {
  if (total > 0 && balance <= 0) {
    return OUT_NOTICE;
  }

  const warning = warningOf(left, total);

  return warning ? WARNING_NOTICE[warning] : null;
}

const monthOf = (nowMs: number): string => new Date(nowMs).toISOString().slice(0, 7);

export async function sendCreditNotices(port: NoticePort, nowMs: number): Promise<number> {
  let sent = 0;

  for (const team of await port.teams()) {
    const notice = noticeOf(team);
    if (!notice || !(await port.claim(notice.kind, `${team.orgId}:${monthOf(nowMs)}`, team.orgId))) {
      continue;
    }

    await port.mailOwner(team.orgId, notice.subject, notice.text);
    sent += 1;
  }

  return sent;
}

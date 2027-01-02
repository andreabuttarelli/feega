import { describe, expect, it } from 'vitest';
import { ArrivalNotice, DecisionNotice, REMIND_SECONDS } from './decision-notice';

const phone = () => {
  const seen = { badge: 0, notice: null as { text: string; seconds: number } | null };
  const notice = new DecisionNotice({
    badge: (count) => void (seen.badge = count),
    show: (text, seconds) => void (seen.notice = { text, seconds }),
    clear: () => void (seen.notice = null)
  });

  return { seen, notice };
};

describe('the decisions notice', () => {
  it('waits for the person to leave, and goes when they come back', () => {
    const { seen, notice } = phone();
    notice.counted(2);
    expect(seen).toEqual({ badge: 2, notice: null });

    notice.leave();
    expect(seen.notice).toEqual({ text: 'You have 2 decisions', seconds: REMIND_SECONDS });

    notice.back();
    expect(seen.notice).toBeNull();
  });

  it('comes at once when a decision arrives while the person is away', () => {
    const { seen, notice } = phone();
    notice.leave();
    expect(seen.notice).toBeNull();

    notice.counted(1);
    expect(seen).toEqual({ badge: 1, notice: { text: 'You have 1 decision', seconds: 0 } });
  });

  it('goes when the last decision is taken somewhere else', () => {
    const { seen, notice } = phone();
    notice.counted(1);
    notice.leave();
    notice.counted(0);

    expect(seen).toEqual({ badge: 0, notice: null });
  });

  it('keeps the badge and 30 minute reminder without an immediate notice when push handles arrivals', () => {
    const { seen, notice } = phone();
    notice.setArrival(ArrivalNotice.Push);
    notice.leave();

    notice.counted(2);
    expect(seen).toEqual({ badge: 2, notice: { text: 'You have 2 decisions', seconds: REMIND_SECONDS } });

    notice.setArrival(ArrivalNotice.Local);
    notice.counted(3);
    expect(seen).toEqual({ badge: 3, notice: { text: 'You have 3 decisions', seconds: 0 } });
  });
});

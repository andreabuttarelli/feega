import { describe, expect, it } from 'vitest';
import type { Queued } from '../transport/types';
import { GRACE_MS, afterQueue, injected } from './pending';

const queued = (id: string, text: string): Queued => ({ id, text, atNextStep: true });

describe('messages sent while the agent works', () => {
  it('stops waiting for the host once it lists the message in its queue', () => {
    const pending = [{ local: 'l1', text: 'one', sentAt: 0 }, { local: 'l2', text: 'two', sentAt: 0 }];

    expect(afterQueue(pending, [queued('q1', 'one')])).toEqual([{ local: 'l2', text: 'two', sentAt: 0 }]);
  });

  it('matches a message once even when the text repeats', () => {
    const pending = [{ local: 'l1', text: 'same', sentAt: 0 }, { local: 'l2', text: 'same', sentAt: 0 }];

    expect(afterQueue(pending, [queued('q1', 'same')])).toHaveLength(1);
  });

  it('takes a message the host never queued as delivered after a short wait', () => {
    const pending = [{ local: 'l1', text: 'one', sentAt: 1000 }];

    expect(injected(pending, 1000 + GRACE_MS - 1)).toEqual({ delivered: [], waiting: pending });
    expect(injected(pending, 1000 + GRACE_MS)).toEqual({ delivered: pending, waiting: [] });
  });
});

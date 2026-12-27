import { describe, expect, it } from 'vitest';
import { WaitQueue, type Waiting } from '../src/queue';

const waiting = (streamId: number, userId = 'ada'): Waiting => ({ streamId, userId, pending: {} as Waiting['pending'], dispatch: () => undefined });

describe('WaitQueue', () => {
  it('serves in arrival order and forgets a request that left', () => {
    const queue = new WaitQueue(10, 10);
    [1, 2, 3].forEach((id) => queue.add(waiting(id)));

    expect(queue.remove(2)).toBe(true);
    expect(queue.remove(2)).toBe(false);
    expect([queue.take()?.streamId, queue.take()?.streamId, queue.take()]).toEqual([1, 3, undefined]);
  });

  it('refuses past the total and past one visitor share', () => {
    const queue = new WaitQueue(3, 2);
    queue.add(waiting(1, 'ada'));
    queue.add(waiting(2, 'ada'));

    expect(queue.refuses('ada')).toBe(true);
    expect(queue.refuses('bob')).toBe(false);
    queue.add(waiting(3, 'bob'));
    expect(queue.refuses('cy')).toBe(true);
  });
});

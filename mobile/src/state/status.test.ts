import { describe, expect, it } from 'vitest';
import { ChatStatus, LABEL, statusOf } from './status';

describe('statusOf', () => {
  it('is idle when nothing runs and nothing waits', () => {
    expect(statusOf({ running: false, waiting: false })).toBe(ChatStatus.Idle);
  });

  it('is working while the turn runs', () => {
    expect(statusOf({ running: true, waiting: false })).toBe(ChatStatus.Working);
  });

  it('needs you when a request waits, even if the turn runs', () => {
    expect(statusOf({ running: true, waiting: true })).toBe(ChatStatus.NeedsYou);
  });

  it('has a label for every status', () => {
    expect(Object.values(ChatStatus).every((status) => LABEL[status])).toBe(true);
  });
});

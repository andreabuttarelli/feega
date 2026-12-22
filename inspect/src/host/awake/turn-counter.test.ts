import { describe, expect, it } from 'vitest';
import { WAITING_GRACE_MS, turnCounter } from './turn-counter';

const chat = (id: string, over: { running?: boolean; waiting?: boolean } = {}) => ({ id, running: true, waiting: false, ...over });

describe('turnCounter', () => {
  it('counts the chats that are in a turn', () => {
    const count = turnCounter(() => 0);

    expect(count([chat('a'), chat('b'), chat('c', { running: false })])).toBe(2);
  });

  it('keeps counting a chat that waits for an answer for ten minutes', () => {
    let clock = 0;
    const count = turnCounter(() => clock);
    count([chat('a', { waiting: true })]);
    clock = WAITING_GRACE_MS - 1;

    expect(count([chat('a', { waiting: true })])).toBe(1);
  });

  it('stops counting a chat that waited more than ten minutes', () => {
    let clock = 0;
    const count = turnCounter(() => clock);
    count([chat('a', { waiting: true })]);
    clock = WAITING_GRACE_MS;

    expect(count([chat('a', { waiting: true })])).toBe(0);
  });

  it('counts again after the person answers', () => {
    let clock = 0;
    const count = turnCounter(() => clock);
    count([chat('a', { waiting: true })]);
    clock = WAITING_GRACE_MS * 2;
    count([chat('a', { waiting: true })]);

    expect(count([chat('a')])).toBe(1);
  });

  it('starts a new ten minutes at the next question', () => {
    let clock = 0;
    const count = turnCounter(() => clock);
    count([chat('a', { waiting: true })]);
    clock = WAITING_GRACE_MS * 2;
    count([chat('a')]);

    expect(count([chat('a', { waiting: true })])).toBe(1);
  });
});

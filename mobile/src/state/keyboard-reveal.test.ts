import { describe, expect, it } from 'vitest';
import { Reveal, revealOf } from './keyboard-reveal';

describe('revealOf', () => {
  it('closes the keyboard for a request that just arrived', () => {
    expect(revealOf({ waiting: 1, before: 0, keyboard: true })).toBe(Reveal.CloseKeyboardAndScroll);
  });

  it('scrolls to a waiting request when the keyboard opens', () => {
    expect(revealOf({ waiting: 1, before: 1, keyboard: true })).toBe(Reveal.Scroll);
  });

  it('does nothing without a waiting request', () => {
    expect(revealOf({ waiting: 0, before: 0, keyboard: true })).toBe(Reveal.None);
  });

  it('scrolls to a new request with the keyboard closed', () => {
    expect(revealOf({ waiting: 1, before: 0, keyboard: false })).toBe(Reveal.Scroll);
  });
});

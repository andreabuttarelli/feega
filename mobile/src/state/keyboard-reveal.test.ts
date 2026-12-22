import { describe, expect, it } from 'vitest';
import { Reveal, revealOf } from './keyboard-reveal';

describe('revealOf', () => {
  it('closes the keyboard for a request that just arrived', () => {
    expect(revealOf({ waiting: 1, keyboard: true })).toBe(Reveal.CloseKeyboardAndScroll);
  });

  it('closes the keyboard that opens over a waiting request, its buttons do not fit above it', () => {
    expect(revealOf({ waiting: 1, keyboard: true })).toBe(Reveal.CloseKeyboardAndScroll);
  });

  it('does nothing without a waiting request', () => {
    expect(revealOf({ waiting: 0, keyboard: true })).toBe(Reveal.None);
  });

  it('scrolls to a new request with the keyboard closed', () => {
    expect(revealOf({ waiting: 1, keyboard: false })).toBe(Reveal.Scroll);
  });
});

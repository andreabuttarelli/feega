import { describe, expect, it } from 'vitest';
import { AGENT_CHECKOUTS, AgentCheckout, DEFAULT_CHECKOUT, checkoutOf } from './checkout';

describe('checkoutOf', () => {
  it('reads both choices and falls back to the worktree for anything else', () => {
    expect(checkoutOf('main')).toBe(AgentCheckout.Main);
    expect(checkoutOf('worktree')).toBe(AgentCheckout.Worktree);
    expect(checkoutOf(undefined)).toBe(DEFAULT_CHECKOUT);
    expect(checkoutOf('elsewhere')).toBe(DEFAULT_CHECKOUT);
  });

  it('describes every choice', () => {
    expect(Object.keys(AGENT_CHECKOUTS).sort()).toEqual(Object.values(AgentCheckout).sort());
  });
});
